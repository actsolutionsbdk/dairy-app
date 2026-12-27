import { useEffect, useState } from 'react';
import { isNativeApp } from './api.js';
import { useT } from './i18n.jsx';

const OFF = 'dairy.fullscreen'; // 'off' when the person switched full screen off with the button
const supported = () => !isNativeApp() && !!document.fullscreenEnabled;
const enter = () => document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});

// Browsers only allow full screen after a tap or key press, so the first one after opening the site turns it on.
// Leaving it with Esc is respected until the site is opened again.
export function autoFullscreen() {
  if (!supported() || localStorage.getItem(OFF) === 'off' || matchMedia('(display-mode: fullscreen)').matches) return;
  const events = ['click', 'keydown'];
  const stop = () => events.forEach((n) => window.removeEventListener(n, first, true));
  function first(e) {
    if (e.key === 'Escape') return;
    // Going full screen would close a list or date picker that is just opening, so wait for the next tap.
    if (e.target.closest?.('select, input[type=date], input[type=file], a[target], .fullscreen-btn')) return;
    enter();
  }
  events.forEach((n) => window.addEventListener(n, first, true));
  document.addEventListener('fullscreenchange', stop, { once: true });
}

export function FullscreenButton() {
  const { t } = useT();
  const [on, setOn] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const f = () => setOn(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
  if (!supported()) return null;
  const toggle = () => {
    if (on) { localStorage.setItem(OFF, 'off'); document.exitFullscreen(); } else { localStorage.removeItem(OFF); enter(); }
  };
  const label = t(on ? 'Exit full screen' : 'Full screen');
  return (
    <button className="fullscreen-btn" onClick={toggle} title={label} aria-label={label}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d={on ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'} />
      </svg>
    </button>
  );
}
