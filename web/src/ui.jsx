import canImg from './assets/milk-can.jpg';
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { get, getSession } from './api.js';
import { useT } from './i18n.jsx';
import { plainDigits } from './odiaName.js';

// Load data from the API and reload on demand.
export function useLoad(path, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    if (!path) return;
    get(path).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);
  useEffect(load, [load]);
  useEffect(() => { window.addEventListener('dairy-synced', load); return () => window.removeEventListener('dairy-synced', load); }, [load]);
  return [data, load, error, setData];
}

export function Field({ label, children, wide, className = '' }) {
  return (
    <label className={'field' + (wide ? ' wide' : '') + (className ? ' ' + className : '')}>
      <span>{label}</span>
      {children}
    </label>
  );
}

export function Input({ value, onChange, ...p }) {
  return <input {...p} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
}

// A box that shows Odia digits when Odia is chosen. It takes 0-9 or ୦-୯ from the keyboard and always gives back 0-9.
export function DigitInput({ value, onChange, ...p }) {
  const { digits } = useT();
  const [typed, setTyped] = useState(null); // { el, caret, raw }: raw while a phone keyboard is still composing the text
  useLayoutEffect(() => {
    // Changing the digits moves the cursor to the end, so put it back where the person was typing.
    if (typed && typed.raw == null && document.activeElement === typed.el) typed.el.setSelectionRange(typed.caret, typed.caret);
  }, [typed]);
  return (
    <input {...p} value={typed?.raw ?? String(digits(value ?? ''))}
      onChange={(e) => {
        const el = e.target;
        setTyped({ el, caret: el.selectionStart, raw: e.nativeEvent.isComposing ? el.value : null });
        onChange(plainDigits(el.value));
      }}
      onCompositionEnd={(e) => setTyped({ el: e.target, caret: e.target.selectionStart, raw: null })} />
  );
}

export function Select({ value, onChange, options, ...p }) {
  return (
    <select {...p} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

export function Msg({ msg }) {
  const { t } = useT();
  if (!msg) return null;
  return <div className={'msg ' + (msg.ok ? 'ok' : 'err')}>{t(msg.text)}</div>;
}

// Runs an async action and shows success / error text.
export function useAction() {
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn, okText) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fn();
      if (okText) setMsg({ ok: true, text: okText });
      return r;
    } catch (e) {
      setMsg({ ok: false, text: e.message });
      return undefined;
    } finally {
      setBusy(false);
    }
  };
  return { msg, setMsg, busy, run };
}

export function Table({ cols, rows, empty, foot, onRow }) {
  const { t } = useT();
  if (!rows) return <p className="muted">…</p>;
  if (!rows.length) return <p className="muted">{empty || t('No data')}</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>{cols.map((c) => <th key={c.key || c.label} className={c.num ? 'num' : ''}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id ?? i} onClick={onRow ? () => onRow(r) : undefined} className={onRow ? 'click' : ''}>
              {cols.map((c) => (
                <td key={c.key || c.label} className={c.num ? 'num' : ''}>{c.render ? c.render(r) : r[c.key]}</td>
              ))}
            </tr>
          ))}
        </tbody>
        {foot && <tfoot><tr>{cols.map((c) => <td key={c.key || c.label} className={c.num ? 'num' : ''}>{foot[c.key] ?? ''}</td>)}</tr></tfoot>}
      </table>
    </div>
  );
}

export function Card({ title, children, actions }) {
  return (
    <section className="card">
      {(title || actions) && <div className="card-head"><h2>{title}</h2><div>{actions}</div></div>}
      {children}
    </section>
  );
}

export function Modal({ title, onClose, children }) {
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="card-head"><h2>{title}</h2><button className="link" onClick={onClose}>✕</button></div>
        {children}
      </div>
    </div>
  );
}

export function FarmerSelect({ value, onChange, farmers, ...p }) {
  const { who } = useT();
  return (
    <select {...p} value={value ?? ''} onChange={(e) => onChange(e.target.value ? +e.target.value : '')}>
      <option value="">—</option>
      {(farmers || []).map((f) => <option key={f.id} value={f.id}>{f.code} · {who(f)}</option>)}
    </select>
  );
}

export const sum = (rows, k) => Math.round((rows || []).reduce((a, r) => a + (+r[k] || 0), 0) * 100) / 100;

// "Can 1" already says what it is, but a can named "1" needs the word in front.
const CAN_WORD = /^(can|कैन|କ୍ୟାନ)\s*/i;
export const canLabel = (name, t) => (CAN_WORD.test(String(name)) ? name : `${t('Can')} ${name}`);

// A milk can picture that fills with milk as litres are added (pct 0–100).
export function MilkCan({ pct = 0, size = 60, full = false, label, name, farm }) {
  const p = Math.max(0, Math.min(100, pct || 0));
  // Painted name plate: farm name and can number, like the marking on a real can.
  const farmName = farm ?? (getSession()?.farm?.name || '');
  const num = String(name ?? '').replace(CAN_WORD, '');
  return (
    <div className={'milkcan' + (full ? ' full' : '')} style={{ width: size, height: Math.round(size * 416 / 240) }} title={label}>
      <img src={canImg} alt="" draggable="false" />
      <div className="milkcan-inside">
        <div className="milk" style={{ height: p * 0.73 + '%' }}><i /></div>
      </div>
      {name !== undefined && (
        <span className={'milkcan-plate' + (size < 80 ? ' tiny' : '')} style={{ fontSize: Math.max(5.5, size * 0.075) }}>
          {farmName && <small>{farmName}</small>}
          <b style={{ fontSize: Math.max(9, size * 0.2) }}>{num || name}</b>
        </span>
      )}
      {label !== undefined && <span className="milkcan-label">{label}</span>}
    </div>
  );
}
