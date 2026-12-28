import { useEffect, useState } from 'react';
import { getStatus, subscribe, syncNow, dismissFailed } from './offline.js';
import { useT } from './i18n.jsx';

// Small online/offline indicator in the top bar, with the number of entries waiting to be sent.
export default function SyncBadge() {
  const { t, digits } = useT();
  const [s, setS] = useState(getStatus());
  const [open, setOpen] = useState(false);
  useEffect(() => subscribe(setS), []);
  const cls = !s.online ? 'off' : s.pending ? 'wait' : 'on';
  const label = s.syncing ? t('Syncing…') : !s.online ? t('Offline') : s.pending ? `${digits(s.pending)} ${t('to sync')}` : t('Online');
  return (
    <span className="sync-wrap">
      <button className={'sync-badge ' + cls} onClick={() => setOpen(!open)} title={t('Sync status')}>
        <i />{label}{!s.online && s.pending > 0 && <b>{digits(s.pending)}</b>}
      </button>
      {open && (
        <div className="sync-pop" onClick={(e) => e.stopPropagation()}>
          <p><b>{s.online ? '🟢 ' + t('Connected to the server') : '🔴 ' + t('No internet')}</b></p>
          <p>{s.pending ? `⏳ ${digits(s.pending)} ${t('milk entries are saved on this device and will be sent automatically.')}` : '✓ ' + t('Everything is sent to the server.')}</p>
          {!s.online && <p className="muted">{t('You can keep entering milk. Rates are worked out on the device.')}</p>}
          {s.failed.length > 0 && (
            <div className="sync-failed">
              <b>⚠ {t('Could not be saved on the server')}:</b>
              <ul>{s.failed.map((f) => <li key={f.id}>{f.who} {f.body?.date} {f.body?.shift === 'M' ? t('Morning') : t('Evening')} {f.body?.qty} L — {t(f.error)}</li>)}</ul>
              <button onClick={dismissFailed}>{t('OK')}</button>
            </div>
          )}
          <div className="row">
            <button className="primary" onClick={() => syncNow()} disabled={!s.pending || s.syncing}>🔄 {t('Sync now')}</button>
            <button onClick={() => setOpen(false)}>{t('Close')}</button>
          </div>
        </div>
      )}
    </span>
  );
}
