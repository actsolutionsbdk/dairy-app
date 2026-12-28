// Offline support: keeps the last server answers on the device, queues milk entries made without
// internet, and sends them to the server when the connection comes back.
const CACHE = 'dairy.cache.';
// Unsent entries are kept per farm, so they are only ever sent to the farm they were made for.
const farmSuffix = () => { try { const c = JSON.parse(localStorage.getItem('dairy.session'))?.farm?.code; return c && c !== 'main' ? '.' + c : ''; } catch { return ''; } };
const queueKey = () => 'dairy.queue' + farmSuffix();
const failedKey = () => 'dairy.failed' + farmSuffix();

const read = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
const write = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch {
    // Storage full: drop old report caches and try once more.
    Object.keys(localStorage).filter((x) => x.startsWith(CACHE + '/reports')).forEach((x) => localStorage.removeItem(x));
    try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* give up quietly */ }
  }
};

// ---------- status (online / pending count) ----------
const state = { online: navigator.onLine !== false, syncing: false };
const subs = new Set();
export const getStatus = () => ({ ...state, pending: getQueue().length, failed: read(failedKey(), []) });
export function subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }
const emit = () => { const s = getStatus(); subs.forEach((f) => f(s)); };
export function markOnline(v) { if (state.online !== v) { state.online = v; emit(); if (v) setTimeout(syncNow, 300); } }

// ---------- cache of GET answers ----------
export const cacheGet = (path) => read(CACHE + path, undefined);
export const cacheSet = (path, data) => { if (!path.startsWith('/me') && !path.includes('format=')) write(CACHE + path, data); };
export function clearCache() {
  Object.keys(localStorage).filter((x) => x.startsWith(CACHE)).forEach((x) => localStorage.removeItem(x));
}

// ---------- queue ----------
export const getQueue = () => read(queueKey(), []);
const setQueue = (q) => { write(queueKey(), q); emit(); };
export const isLocalId = (id) => String(id).startsWith('local-');
export function dismissFailed() { write(failedKey(), []); emit(); }

const params = (path) => Object.fromEntries(new URLSearchParams(path.split('?')[1] || ''));
const round2 = (n) => Math.round(n * 100) / 100;

// Same rate rules as the server (formula or fat x SNF table), using rate charts saved on the device.
export function localRate(milkType, date, fat, snf) {
  const charts = (cacheGet('/rate-charts') || [])
    .filter((c) => c.milk_type === milkType && String(c.effective_from).slice(0, 10) <= date)
    .sort((a, b) => (String(b.effective_from) > String(a.effective_from) ? 1 : String(b.effective_from) < String(a.effective_from) ? -1 : b.id - a.id));
  const chart = charts[0];
  if (!chart) return null;
  if (chart.min_fat != null && fat < chart.min_fat) return 0;
  if (chart.min_snf != null && snf < chart.min_snf) return 0;
  if (chart.method === 'formula') return round2((+chart.base_rate || 0) + fat * (+chart.fat_rate || 0) + snf * (+chart.snf_rate || 0));
  const entries = cacheGet(`/rate-charts/${chart.id}`)?.entries;
  if (!entries) return null;
  let best = null;
  for (const e of entries) if (e.fat <= fat + 1e-9 && e.snf <= snf + 1e-9 && (!best || e.fat > best.fat || (e.fat === best.fat && e.snf > best.snf))) best = e;
  return best ? +best.rate : 0;
}

// Answers for GET requests that can be worked out on the device.
export function offlineGet(path) {
  if (path.startsWith('/rate?')) {
    const p = params(path);
    const rate = localRate(p.milk_type, p.date || new Date().toISOString().slice(0, 10), +p.fat, +p.snf);
    return rate == null ? undefined : { rate, chart: null, offline: true };
  }
  return undefined;
}

const farmerById = (id) => (cacheGet('/farmers') || []).find((f) => f.id === +id);

function buildEntry(body, old = {}) {
  const b = { ...old, ...body };
  const qty = +b.qty, fat = +b.fat, snf = +b.snf;
  if (!(qty > 0)) throw new Error('Quantity must be more than 0');
  if (!(fat >= 0 && fat <= 15 && snf >= 0 && snf <= 15)) throw new Error('Fat/SNF look wrong');
  const rate = localRate(b.milk_type, b.date, fat, snf);
  if (rate == null) throw new Error('No internet, and the rate chart is not saved on this phone yet. Open the app once with internet.');
  const f = farmerById(b.farmer_id);
  return { ...b, qty, fat, snf, rate, amount: round2(qty * rate), farmer_code: f?.code, farmer_name: f?.name, name_or: f?.name_or, phone: f?.phone, _pending: true };
}

// A write that failed because there is no internet. Only milk entries can wait for sync.
export function enqueue(method, path, body) {
  const q = getQueue();
  if (method === 'POST' && path === '/collections') {
    const entry = buildEntry(body);
    const cached = cacheGet(`/collections?date=${entry.date}&shift=${entry.shift}`) || [];
    const dup = [...cached, ...q.filter((x) => x.path === '/collections').map((x) => x.body)]
      .some((r) => +r.farmer_id === +entry.farmer_id && r.date === entry.date && r.shift === entry.shift && r.milk_type === entry.milk_type);
    if (dup) throw new Error('Milk for this farmer, shift and milk type is already entered. Edit that entry instead.');
    const id = 'local-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
    setQueue([...q, { id, method, path, body, at: new Date().toISOString() }]);
    return { ...entry, id };
  }
  const m = path.match(/^\/collections\/(\d+)$/);
  if (m && (method === 'PUT' || method === 'DELETE')) {
    setQueue([...q, { id: 'local-' + Date.now(), method, path, body, at: new Date().toISOString() }]);
    if (method === 'DELETE') return { ok: true, _pending: true };
    return { ...buildEntry(body || {}, findCachedEntry(+m[1])), id: +m[1] };
  }
  throw new Error('No internet. This can only be saved when the internet is back. Milk entries can be saved offline.');
}

function findCachedEntry(id) {
  for (const k of Object.keys(localStorage)) {
    if (!k.startsWith(CACHE + '/collections?')) continue;
    const r = (read(k, []) || []).find((x) => x.id === id);
    if (r) return r;
  }
  return {};
}

// Edits and deletes of entries that are still waiting on the phone.
export function editLocal(method, path, body) {
  const id = path.split('/').pop();
  const q = getQueue();
  const item = q.find((x) => x.id === id);
  if (!item) throw new Error('This entry was already sent to the server. Refresh the page.');
  if (method === 'DELETE') { setQueue(q.filter((x) => x.id !== id)); return { ok: true }; }
  const entry = buildEntry(body, item.body);
  item.body = { ...item.body, ...body, rate: undefined };
  setQueue(q);
  return { ...entry, id };
}

// Adds waiting entries to milk entry lists, so they show up straight away.
export function mergePending(path, data) {
  if (!path.startsWith('/collections?') || !Array.isArray(data)) return data;
  const p = params(path);
  const q = getQueue();
  if (!q.length) return data;
  let rows = data.map((r) => {
    const ops = q.filter((x) => x.path === `/collections/${r.id}`);
    if (ops.some((x) => x.method === 'DELETE')) return null;
    const put = ops.filter((x) => x.method === 'PUT').pop();
    if (!put) return r;
    try { return { ...buildEntry(put.body, r), id: r.id }; } catch { return r; }
  }).filter(Boolean);
  for (const x of q) {
    if (x.method !== 'POST' || x.path !== '/collections') continue;
    const b = x.body;
    if ((p.date && b.date !== p.date) || (p.shift && b.shift !== p.shift) || (p.farmer_id && +b.farmer_id !== +p.farmer_id)) continue;
    try { rows = [{ ...buildEntry(b), id: x.id }, ...rows]; } catch { /* skip */ }
  }
  return rows;
}

// ---------- sync ----------
let sender = null; // set by api.js: (method, path, body) => Promise<data>, throws {offline:true} without internet
export const setSender = (fn) => { sender = fn; };

export async function syncNow() {
  if (state.syncing || !sender) return;
  let q = getQueue();
  if (!q.length) return;
  state.syncing = true; emit();
  let sent = 0;
  try {
    while (q.length) {
      const item = q[0];
      try {
        await sender(item.method, item.path, item.body);
        sent++;
      } catch (e) {
        if (e.offline) { markOnline(false); break; }
        const f = farmerById(item.body?.farmer_id);
        write(failedKey(), [...read(failedKey(), []), { ...item, error: e.message, who: f ? `${f.code} ${f.name}` : '' }]);
      }
      q = getQueue().filter((x) => x.id !== item.id);
      setQueue(q);
    }
  } finally {
    state.syncing = false; emit();
    if (sent) window.dispatchEvent(new Event('dairy-synced'));
  }
}

let started = false;
export function startAutoSync() {
  if (started) return;
  started = true;
  window.addEventListener('online', () => markOnline(true));
  window.addEventListener('offline', () => markOnline(false));
  setInterval(() => { if (getQueue().length) syncNow(); }, 30000);
  setTimeout(syncNow, 1000);
}
