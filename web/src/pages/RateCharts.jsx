import { useState } from 'react';
import { get, post, put, del } from '../api.js';
import { useT } from '../i18n.jsx';
import { Card, Field, Input, Select, Msg, Modal, Table, useAction, useLoad } from '../ui.jsx';
import { fmtDate, today } from '../util.js';

const range = (a, b, step) => {
  const out = [];
  for (let x = +a; x <= +b + 1e-9; x = Math.round((x + +step) * 10) / 10) out.push(Math.round(x * 10) / 10);
  return out;
};

function MatrixEditor({ entries, setEntries }) {
  const { t } = useT();
  const fats = [...new Set(entries.map((e) => e.fat))].sort((a, b) => a - b);
  const snfs = [...new Set(entries.map((e) => e.snf))].sort((a, b) => a - b);
  const [g, setG] = useState({ fatFrom: 3.0, fatTo: 6.0, fatStep: 0.1, snfFrom: 7.5, snfTo: 9.0, snfStep: 0.1 });
  const [paste, setPaste] = useState('');
  const key = (f, s) => `${f}|${s}`;
  const map = Object.fromEntries(entries.map((e) => [key(e.fat, e.snf), e.rate]));

  const generate = () => {
    const out = [];
    for (const f of range(g.fatFrom, g.fatTo, g.fatStep))
      for (const s of range(g.snfFrom, g.snfTo, g.snfStep)) out.push({ fat: f, snf: s, rate: map[key(f, s)] ?? '' });
    setEntries(out);
  };
  // Paste from Excel: first row = SNF values, first column = fat values.
  const applyPaste = () => {
    const lines = paste.trim().split(/\r?\n/).map((l) => l.split(/\t|,/).map((c) => c.trim()));
    const snfRow = lines[0].slice(1).map(Number);
    const out = [];
    for (const l of lines.slice(1)) {
      const fat = +l[0];
      l.slice(1).forEach((r, i) => { if (r !== '' && !isNaN(+r)) out.push({ fat, snf: snfRow[i], rate: +r }); });
    }
    setEntries(out);
    setPaste('');
  };
  const setCell = (f, s, v) => setEntries(entries.map((e) => (e.fat === f && e.snf === s ? { ...e, rate: v } : e)));

  return (
    <div className="wide">
      <div className="row">
        {[['fatFrom', 'Fat', 'From'], ['fatTo', 'Fat', 'To'], ['fatStep', 'Fat', 'Step'], ['snfFrom', 'SNF', 'From'], ['snfTo', 'SNF', 'To'], ['snfStep', 'SNF', 'Step']].map(([k, what, end]) => (
          <Field key={k} label={`${t(what)}: ${t(end)}`}>
            <Input value={g[k]} onChange={(v) => setG({ ...g, [k]: v })} inputMode="decimal" style={{ width: 70 }} />
          </Field>
        ))}
        <button type="button" onClick={generate}>{t('Make table')}</button>
      </div>
      <details>
        <summary>{t('Paste from Excel')}</summary>
        <textarea rows={5} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'Fat\\SNF\t8.0\t8.1\t8.2\n3.5\t30\t30.5\t31'} />
        <button type="button" onClick={applyPaste}>{t('Use pasted table')}</button>
      </details>
      {fats.length > 0 && (
        <div className="table-wrap matrix">
          <table>
            <thead><tr><th>{t('Fat')} \ {t('SNF')}</th>{snfs.map((s) => <th key={s}>{s.toFixed(1)}</th>)}</tr></thead>
            <tbody>
              {fats.map((f) => (
                <tr key={f}><th>{f.toFixed(1)}</th>
                  {snfs.map((s) => (
                    <td key={s}><input value={map[key(f, s)] ?? ''} onChange={(e) => setCell(f, s, e.target.value)} inputMode="decimal" /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ChartForm({ chart, onDone }) {
  const { t } = useT();
  const [c, setC] = useState(chart || { name: '', milk_type: 'cow', method: 'formula', effective_from: today(), base_rate: 0, entries: [] });
  const { msg, busy, run } = useAction();
  const set = (k) => (v) => setC({ ...c, [k]: v });
  const save = (e) => {
    e.preventDefault();
    run(async () => {
      const body = { ...c, entries: c.method === 'matrix' ? c.entries : [] };
      c.id ? await put(`/rate-charts/${c.id}`, body) : await post('/rate-charts', body);
      onDone();
    });
  };
  return (
    <form onSubmit={save} className="form-grid">
      <Field label={t('Name')}><Input value={c.name} onChange={set('name')} required placeholder="Cow – Dec 2026" /></Field>
      <Field label={t('Milk type')}><Select value={c.milk_type} onChange={set('milk_type')} options={[['cow', t('Cow')], ['buffalo', t('Buffalo')]]} /></Field>
      <Field label={t('Effective from')}><Input type="date" value={c.effective_from} onChange={set('effective_from')} required /></Field>
      <Field label={t('Method')}><Select value={c.method} onChange={set('method')} options={[['formula', t('Formula')], ['matrix', t('Fat × SNF table')]]} /></Field>
      {c.method === 'formula' ? (
        <>
          <Field label={t('₹ per 1 fat point')}><Input value={c.fat_rate} onChange={set('fat_rate')} inputMode="decimal" required /></Field>
          <Field label={t('₹ per 1 SNF point')}><Input value={c.snf_rate} onChange={set('snf_rate')} inputMode="decimal" /></Field>
          <Field label={t('Fixed ₹ added')}><Input value={c.base_rate} onChange={set('base_rate')} inputMode="decimal" /></Field>
          <p className="muted wide">{t('Rate per litre = fat × ₹{f} + SNF × ₹{s} + ₹{b}. Example fat 4.5, SNF 8.5', { f: c.fat_rate || 0, s: c.snf_rate || 0, b: c.base_rate || 0 })} → ₹{(4.5 * (+c.fat_rate || 0) + 8.5 * (+c.snf_rate || 0) + (+c.base_rate || 0)).toFixed(2)}</p>
        </>
      ) : (
        <MatrixEditor entries={c.entries || []} setEntries={set('entries')} />
      )}
      <Field label={t('Minimum fat')}><Input value={c.min_fat} onChange={set('min_fat')} inputMode="decimal" /></Field>
      <Field label={t('Minimum SNF')}><Input value={c.min_snf} onChange={set('min_snf')} inputMode="decimal" /></Field>
      <div className="wide"><Msg msg={msg} /><button className="primary" disabled={busy}>{t('Save')}</button></div>
    </form>
  );
}

function Calculator() {
  const { t } = useT();
  const [v, setV] = useState({ milk_type: 'cow', fat: '', snf: '' });
  const [r, setR] = useState(null);
  const calc = () => get(`/rate?milk_type=${v.milk_type}&fat=${v.fat}&snf=${v.snf}`).then(setR).catch((e) => setR({ error: e.message }));
  return (
    <div className="row">
      <Select value={v.milk_type} onChange={(x) => setV({ ...v, milk_type: x })} options={[['cow', t('Cow')], ['buffalo', t('Buffalo')]]} />
      <Input placeholder={t('Fat')} value={v.fat} onChange={(x) => setV({ ...v, fat: x })} inputMode="decimal" style={{ width: 80 }} />
      <Input placeholder={t('SNF')} value={v.snf} onChange={(x) => setV({ ...v, snf: x })} inputMode="decimal" style={{ width: 80 }} />
      <button onClick={calc}>{t('Rate')}?</button>
      {r && <b>{t(r.error) || (r.rate == null ? t('No chart') : `₹${r.rate} / L (${r.chart?.name})`)}</b>}
    </div>
  );
}

export default function RateCharts({ isOwner }) {
  const { t } = useT();
  const [rows, reload] = useLoad('/rate-charts');
  const [editing, setEditing] = useState(null);
  const open = async (r) => isOwner && setEditing(await get(`/rate-charts/${r.id}`));
  return (
    <>
      <Card title={t('Rate chart')} actions={isOwner && <button className="primary" onClick={() => setEditing({})}>+ {t('Add rate chart')}</button>}>
        <p className="muted">{t('The newest chart whose date has started is used for each milk type.')}</p>
        <Table rows={rows} onRow={open} cols={[
          { key: 'name', label: t('Name') },
          { key: 'milk_type', label: t('Milk type'), render: (r) => t(r.milk_type === 'cow' ? 'Cow' : 'Buffalo') },
          { key: 'effective_from', label: t('Effective from'), render: (r) => fmtDate(r.effective_from) },
          { key: 'method', label: t('Method'), render: (r) => (r.method === 'formula' ? `${t('Fat')}×${r.fat_rate} + ${t('SNF')}×${r.snf_rate || 0} + ${r.base_rate || 0}` : t('{n} rates', { n: r.entry_count })) },
          isOwner && { key: 'x', label: '', render: (r) => <button className="link danger" onClick={(e) => { e.stopPropagation(); if (confirm(t('Delete') + '?')) del(`/rate-charts/${r.id}`).then(reload); }}>{t('Delete')}</button> },
        ].filter(Boolean)} />
      </Card>
      <Card title={t('Rate check')}><Calculator /></Card>
      {editing && (
        <Modal title={t('Rate chart')} onClose={() => setEditing(null)}>
          <ChartForm chart={editing.id ? editing : null} onDone={() => { setEditing(null); reload(); }} />
        </Modal>
      )}
    </>
  );
}
