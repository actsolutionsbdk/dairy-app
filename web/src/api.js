// API client. On the website the server is the same origin; in the Android app
// the server address is saved on the login screen.
import * as off from './offline.js';

const KEY = 'dairy.session';

export const isNativeApp = () => !!window.Capacitor?.isNativePlatform?.();

export function getServer() {
  return localStorage.getItem('dairy.server') || '';
}
export function setServer(url) {
  localStorage.setItem('dairy.server', url.replace(/\/+$/, ''));
}

export function getSession() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}
export function setSession(s) {
  if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY);
}

// Servers without URL rewriting (e.g. IIS without the URL Rewrite module) can't route /api/...;
// then we call api/index.php?r=/path directly. Chosen automatically and remembered.
const STYLE_KEY = 'dairy.apiStyle';
function apiUrl(path, style = localStorage.getItem(STYLE_KEY)) {
  if (style !== 'php') return getServer() + '/api' + path;
  const [p, qs] = path.split('?');
  return `${getServer()}/api/index.php?r=${encodeURIComponent(p)}${qs ? '&' + qs : ''}`;
}

// Talks to the server. Without internet, GETs come from the copy saved on the device and
// milk entries are queued (see offline.js) and sent when the connection is back.
export async function api(path, opts = {}) {
  const method = opts.method || 'GET';
  if (path === '/login' || path.startsWith('/me')) return online(path, opts);
  if (method === 'GET') {
    try {
      const data = await online(path, opts);
      off.cacheSet(path, data);
      off.markOnline(true);
      return off.mergePending(path, data);
    } catch (e) {
      if (!e.offline) throw e;
      off.markOnline(false);
      const c = off.cacheGet(path) ?? off.offlineGet(path);
      if (c === undefined) throw e;
      return off.mergePending(path, c);
    }
  }
  if (off.isLocalId(path.split('/').pop())) return off.editLocal(method, path, opts.body);
  try {
    const data = await online(path, opts);
    off.markOnline(true);
    return data;
  } catch (e) {
    if (!e.offline) throw e;
    off.markOnline(false);
    return off.enqueue(method, path, opts.body);
  }
}

async function online(path, opts = {}) {
  let res = await rawApi(path, opts);
  if ((res.status === 404 || res.status === 405) && !res.json && localStorage.getItem(STYLE_KEY) !== 'php') {
    const retry = await rawApi(path, opts, 'php');
    if (retry.json) { localStorage.setItem(STYLE_KEY, 'php'); res = retry; }
  }
  const { data } = res;
  if (res.status === 401 && path !== '/login') {
    setSession(null);
    window.location.hash = '#/login';
  }
  if (!res.ok) {
    const e = new Error(data.error || `Server problem (error ${res.status}). Open ${apiUrl('/health')} to check.`);
    e.status = res.status;
    throw e;
  }
  return data;
}
off.setSender((method, path, body) => online(path, { method, body }));

// Saves farmers, settings, rate charts and cans on the device so milk entry works offline.
export async function warmCache() {
  for (const p of ['/settings', '/farmers', '/cans', '/rate-charts']) {
    try { off.cacheSet(p, await online(p)); } catch { return; }
  }
  for (const c of off.cacheGet('/rate-charts') || []) {
    if (c.method === 'matrix') try { off.cacheSet(`/rate-charts/${c.id}`, await online(`/rate-charts/${c.id}`)); } catch { /* later */ }
  }
}

async function rawApi(path, { method = 'GET', body } = {}, style) {
  const s = getSession();
  let res;
  style = style ?? localStorage.getItem(STYLE_KEY);
  // Weak mobile internet can hang for minutes; give up after 15 s and treat it as offline.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    // PUT/DELETE are sent as POST + X-HTTP-Method: some IIS/PHP servers only allow GET and POST.
    const tunnel = method === 'PUT' || method === 'DELETE';
    res = await fetch(apiUrl(path, style), {
      signal: ctrl.signal,
      method: tunnel ? 'POST' : method,
      headers: {
        'Content-Type': 'application/json',
        ...(tunnel ? { 'X-HTTP-Method': method } : {}),
        ...(s ? { Authorization: 'Bearer ' + s.token, 'X-Token': s.token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    const e = new Error('Cannot reach the server. Check internet / server address.');
    e.offline = true;
    throw e;
  } finally {
    clearTimeout(timer);
  }
  const text = await res.text();
  let data = {}, json = false;
  try { data = JSON.parse(text); json = true; } catch { /* not JSON */ }
  return { ok: res.ok, status: res.status, data, json };
}

export const get = (p) => api(p);
export const post = (p, body) => api(p, { method: 'POST', body });
export const put = (p, body) => api(p, { method: 'PUT', body });
export const del = (p) => api(p, { method: 'DELETE' });

export function downloadUrl(path) {
  const s = getSession();
  const url = apiUrl(path);
  return `${url}${url.includes('?') ? '&' : '?'}token=${encodeURIComponent(s?.token || '')}`;
}
