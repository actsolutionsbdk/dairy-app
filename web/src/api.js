// API client. On the website the server is the same origin; in the Android app
// the server address is saved on the login screen.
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

export async function api(path, opts = {}) {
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
  if (!res.ok) throw new Error(data.error || `Server problem (error ${res.status}). Open ${apiUrl('/health')} to check.`);
  return data;
}

async function rawApi(path, { method = 'GET', body } = {}, style) {
  const s = getSession();
  let res;
  style = style ?? localStorage.getItem(STYLE_KEY);
  try {
    // PUT/DELETE are sent as POST + X-HTTP-Method: some IIS/PHP servers only allow GET and POST.
    const tunnel = method === 'PUT' || method === 'DELETE';
    res = await fetch(apiUrl(path, style), {
      method: tunnel ? 'POST' : method,
      headers: {
        'Content-Type': 'application/json',
        ...(tunnel ? { 'X-HTTP-Method': method } : {}),
        ...(s ? { Authorization: 'Bearer ' + s.token, 'X-Token': s.token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Cannot reach the server. Check internet / server address.');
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
