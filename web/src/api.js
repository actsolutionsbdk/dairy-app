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

export async function api(path, { method = 'GET', body } = {}) {
  const s = getSession();
  let res;
  try {
    // PUT/DELETE are sent as POST + X-HTTP-Method: some IIS/PHP servers only allow GET and POST.
    const tunnel = method === 'PUT' || method === 'DELETE';
    res = await fetch(getServer() + '/api' + path, {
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
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/login') {
    setSession(null);
    window.location.hash = '#/login';
  }
  if (!res.ok) throw new Error(data.error || `Server problem (error ${res.status}). Open ${getServer() || location.origin}/api/health to check.`);
  return data;
}

export const get = (p) => api(p);
export const post = (p, body) => api(p, { method: 'POST', body });
export const put = (p, body) => api(p, { method: 'PUT', body });
export const del = (p) => api(p, { method: 'DELETE' });

export function downloadUrl(path) {
  const s = getSession();
  return `${getServer()}/api${path}${path.includes('?') ? '&' : '?'}token=${encodeURIComponent(s?.token || '')}`;
}
