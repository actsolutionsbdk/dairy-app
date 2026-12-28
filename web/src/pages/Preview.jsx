import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { get, getSession } from '../api.js';
import { useT, OdiaOnly } from '../i18n.jsx';
import { odiaDigits, odiaText } from '../odiaName.js';
import { MilkCan, canLabel, sum } from '../ui.jsx';
import { FarmerPhoto } from '../photo.jsx';
import SyncBadge from '../SyncBadge.jsx';
import { FullscreenButton } from '../fullscreen.jsx';
import { today, currentShift, rs as rupees, num as number } from '../util.js';

const POLL_MS = 3000;
const LOOK_BACK_MS = 20000; // an older entry that was tapped stays this long, then the newest shows again

// Entries waiting on this device ("local-<time>-<n>") are newer than anything already on the server.
const order = (r) => (String(r.id).startsWith('local-') ? 1e15 + +String(r.id).split('-')[1] : +r.id);
// This page is always in Odia, so numbers use Odia digits too.
const num = (n) => odiaDigits(number(n));
const rs = (n) => odiaDigits(rupees(n));
const centreName = (t) => (getSession()?.farm?.name ? odiaText(getSession().farm.name) : t('Dairy Centre'));
const time = (r, t) => {
  const d = new Date(String(r.created_at || '').replace(' ', 'T').replace(/Z?$/, 'Z')); // the server stores UTC
  if (isNaN(d)) return '';
  const h = d.getHours();
  return `${t(h < 12 ? 'Morning' : h < 16 ? 'Daytime' : 'Evening')} ${odiaDigits(`${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`)}`;
};

// Full-screen page for a display at the counter: the farmer whose milk was just entered, with the can filling.
export default function Preview(props) {
  return <OdiaOnly><PreviewPage {...props} /></OdiaOnly>;
}

function PreviewPage({ onExpired }) {
  const { t, who } = useT();
  const [data, setData] = useState(null); // { rows (today, newest first), cans, farmers }
  const [error, setError] = useState('');
  const [tapped, setTapped] = useState(null);
  const farmers = useRef({ newest: null, list: [] });

  useEffect(() => {
    let timer, stopped = false;
    const load = async () => {
      try {
        const rows = [...await get(`/collections?date=${today()}`)].sort((a, b) => order(b) - order(a));
        const cans = await get('/cans');
        const newest = rows[0]?.id;
        if (newest !== farmers.current.newest) farmers.current = { newest, list: await get('/farmers?active=all') };
        if (stopped) return;
        setData({ rows, cans, farmers: farmers.current.list });
        setError('');
      } catch (e) {
        if (stopped) return;
        if (e.status === 401) { onExpired(); return; }
        setError(e.message);
      }
      timer = setTimeout(load, POLL_MS);
    };
    load();
    return () => { stopped = true; clearTimeout(timer); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const newestId = data?.rows[0]?.id;
  useEffect(() => setTapped(null), [newestId]);
  useEffect(() => {
    if (tapped == null) return undefined;
    const h = setTimeout(() => setTapped(null), LOOK_BACK_MS);
    return () => clearTimeout(h);
  }, [tapped]);

  const entry = data && (data.rows.find((r) => r.id === tapped) || data.rows[0]);
  const shift = entry?.shift || currentShift();
  const inShift = (data?.rows || []).filter((r) => r.shift === shift);
  const litres = inShift.reduce((a, r) => a + +r.qty, 0);

  return (
    <div className="preview-page" lang="or">
      <header>
        <Link to="/" className="pv-back" aria-label={t('Home')}>←</Link>
        <strong>🥛 {centreName(t)}</strong>
        <span className="pv-shift">{shift === 'M' ? '🌅 ' + t('Morning') : '🌇 ' + t('Evening')}</span>
        <span className="spacer" />
        <SyncBadge />
        <FullscreenButton />
      </header>
      {error && <div className="msg err">{t(error)}</div>}
      {data && !entry && <div className="pv-wait"><MilkCan size={170} /><p>{t('Waiting for the first milk entry of today')}</p></div>}
      {entry && (
        <main>
          <Entry key={entry.id} entry={entry} rows={data.rows}
            farmer={data.farmers.find((f) => f.id === entry.farmer_id)} can={data.cans.find((c) => c.id === entry.can_id)} />
          <aside>
            <div className="pv-total"><span>{t('Farmers')} <b>{num(new Set(inShift.map((r) => r.farmer_id)).size)}</b></span><span>{t('Milk')} <b>{num(litres)} {t('L')}</b></span></div>
            <ul>
              {inShift.slice(0, 8).map((r) => (
                <li key={r.id}>
                  <button className={r.id === entry.id ? 'on' : ''} onClick={() => setTapped(r.id)}>
                    <b>{odiaDigits(r.farmer_code)}</b><span>{who(r)}</span><em>{num(r.qty)} {t('L')}</em>
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        </main>
      )}
    </div>
  );
}

function Entry({ entry, rows, farmer, can }) {
  const { t, who } = useT();
  // How full the can was before this farmer's milk went in, and after.
  const before = rows.filter((r) => r.can_id === entry.can_id && r.shift === entry.shift && order(r) < order(entry))
    .reduce((a, r) => a + +r.qty, 0);
  const after = before + +entry.qty;
  // In the evening, a farmer who also gave milk in the morning sees both, with the day's total.
  const farmerRows = rows.filter((r) => r.farmer_id === entry.farmer_id)
    .sort((a, b) => (a.shift === b.shift ? order(a) - order(b) : a.shift === 'M' ? -1 : 1));
  const hasMorning = entry.shift === 'E' && farmerRows.some((r) => r.shift === 'M');
  const [poured, setPoured] = useState(false);
  useEffect(() => { const h = setTimeout(() => setPoured(true), 500); return () => clearTimeout(h); }, []);
  const size = useCanSize();
  const canName = can && odiaText(canLabel(can.name, t));

  return (
    <>
      <section className="pv-farmer">
        <div className="pv-who">
          <FarmerPhoto farmer={farmer} size={size * 0.55} />
          <div>
            <span className="pv-code">{t('Code')} {odiaDigits(entry.farmer_code)}</span>
            <h1>{who(entry)}</h1>
            <p>{[odiaText(farmer?.village), time(entry, t)].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
        <div className="pv-big">
          <div><span>{t('Litres')}</span><b>{num(entry.qty)}</b></div>
          <div className="amt"><span>{t('Amount')}</span><b>{rs(entry.amount)}</b></div>
        </div>
        {hasMorning ? <DayTable rows={farmerRows} /> : (
          <dl>
            <div><dt>{t('Fat')}</dt><dd>{num(entry.fat)}%</dd></div>
            <div><dt>{t('SNF')}</dt><dd>{num(entry.snf)}%</dd></div>
            <div><dt>{t('Rate')}</dt><dd>₹{num(entry.rate)}</dd></div>
          </dl>
        )}
      </section>
      <section className="pv-can">
        {can ? (
          <>
            <MilkCan pct={(poured ? after : before) / can.capacity * 100} size={size} full={poured && after >= can.capacity - 0.001} name={odiaText(can.name)} farm={centreName(t)} />
            <b>{canName}</b>
            <span>{num(after)} / {num(can.capacity)} {t('L')}</span>
            {after >= can.capacity - 0.001 && <span className="pv-full">{canName} {t('is full')}</span>}
          </>
        ) : <><MilkCan size={size} /><span>{t('No can chosen')}</span></>}
      </section>
    </>
  );
}

function DayTable({ rows }) {
  const { t } = useT();
  return (
    <table className="pv-day">
      <thead><tr><th>{t('Today')}</th><th>{t('Litres')}</th><th>{t('Fat')}</th><th>{t('SNF')}</th><th>{t('Rate')}</th><th>{t('Amount')}</th></tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}><th>{r.shift === 'M' ? '🌅 ' + t('Morning') : '🌇 ' + t('Evening')}</th>
            <td>{num(r.qty)}</td><td>{num(r.fat)}</td><td>{num(r.snf)}</td><td>{num(r.rate)}</td><td>{rs(r.amount)}</td></tr>
        ))}
      </tbody>
      <tfoot><tr><th>{t('Total')}</th><td>{num(sum(rows, 'qty'))}</td><td colSpan="3" /><td>{rs(sum(rows, 'amount'))}</td></tr></tfoot>
    </table>
  );
}

// The can picture takes a pixel size, so it follows the screen: small on phones, large on a TV.
function useCanSize() {
  const calc = () => Math.round(Math.max(110, Math.min(innerWidth * 0.2, innerHeight * 0.36, 420)));
  const [size, setSize] = useState(calc);
  useEffect(() => {
    const f = () => setSize(calc());
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return size;
}
