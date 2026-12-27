export const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const addDays = (s, n) => {
  const d = new Date(s + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const currentShift = () => (new Date().getHours() < 14 ? 'M' : 'E');
export const rs = (n) => {
  if (n == null || n === '') return '';
  const v = Math.round(Number(n) * 100) / 100;
  const s = '₹' + Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return v < 0 ? '−' + s : s;
};
export const num = (n, d = 2) => (n == null || n === '' ? '' : Number(n).toLocaleString('en-IN', { maximumFractionDigits: d }));
export const fmtDate = (s) => {
  if (!s) return '';
  const [y, m, d] = s.slice(0, 10).split('-');
  return `${d}-${m}-${y}`;
};

// Short day and month names, translated with t (browsers often have no Odia names of their own).
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const weekday = (s, t) => t(DAYS[new Date(s + 'T00:00:00Z').getUTCDay()]);
export const shortDate = (s, t) => `${+s.slice(8, 10)} ${t(MONTHS[+s.slice(5, 7) - 1])}`;

// Current payment cycle (e.g. 1-10, 11-20, 21-end for 10 days; 1-15, 16-end for 15 days).
export function cyclePeriod(date, days) {
  const [y, m, d] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const pad = (n) => String(n).padStart(2, '0');
  const mk = (day) => `${y}-${pad(m)}-${pad(day)}`;
  if (days >= 28) return { from: mk(1), to: mk(last) };
  if (days === 7) {
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dow = (dt.getUTCDay() + 6) % 7; // Monday start
    const from = addDays(date, -dow);
    return { from, to: addDays(from, 6) };
  }
  const cycles = Math.max(1, Math.round(last / days));
  const idx = Math.min(Math.floor((d - 1) / days), cycles - 1);
  const start = idx * days + 1;
  const end = idx === cycles - 1 ? last : start + days - 1;
  return { from: mk(start), to: mk(end) };
}
