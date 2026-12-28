import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { post, put } from '../api.js';
import { useT } from '../i18n.jsx';
import { Card, Field, Input, Select, Msg, Modal, Table, useAction, useLoad } from '../ui.jsx';
import { num, fmtDate, today } from '../util.js';

export const STATUSES = ['milking', 'dry', 'pregnant', 'heifer', 'calf', 'bull', 'sold', 'dead'];
export const KINDS = [
  ['yield', 'Yield'], ['vaccination', 'Vaccination'], ['insemination', 'Insemination'], ['pregnancy_check', 'Pregnancy check'],
  ['calving', 'Calving'], ['treatment', 'Treatment'], ['deworming', 'Deworming'], ['dry_off', 'Dry off'], ['other', 'Other'],
];
export const KIND_NAME = Object.fromEntries(KINDS);

export function CattleForm({ animal, all, onDone }) {
  const { t } = useT();
  const [f, setF] = useState(animal || { species: 'cow', sex: 'F', status: 'milking' });
  const { msg, busy, run } = useAction();
  const set = (k) => (v) => setF({ ...f, [k]: v });
  const save = (e) => { e.preventDefault(); run(async () => { f.id ? await put(`/cattle/${f.id}`, f) : await post('/cattle', f); onDone(); }); };
  return (
    <form onSubmit={save} className="form-grid">
      <Field label={t('Tag')}><Input value={f.tag} onChange={set('tag')} required /></Field>
      <Field label={t('Name')}><Input value={f.name} onChange={set('name')} /></Field>
      <Field label={t('Milk type')}><Select value={f.species} onChange={set('species')} options={[['cow', t('Cow')], ['buffalo', t('Buffalo')]]} /></Field>
      <Field label={t('Breed')}><Input value={f.breed} onChange={set('breed')} placeholder="HF / Jersey / Gir / Murrah" /></Field>
      <Field label={t('Sex')}><Select value={f.sex} onChange={set('sex')} options={[['F', t('Female')], ['M', t('Male')]]} /></Field>
      <Field label={t('Date of birth')}><Input type="date" value={f.dob} onChange={set('dob')} /></Field>
      <Field label={t('Status')}><Select value={f.status} onChange={set('status')} options={STATUSES.map((s) => [s, t(s)])} /></Field>
      <Field label={t('Mother')}><Select value={f.mother_id} onChange={set('mother_id')} options={[['', '—'], ...(all || []).filter((a) => a.id !== f.id && a.sex === 'F').map((a) => [a.id, `${a.tag} ${a.name || ''}`])]} /></Field>
      <Field label={t('Purchase date')}><Input type="date" value={f.purchase_date} onChange={set('purchase_date')} /></Field>
      <Field label={t('Purchase price')}><Input value={f.purchase_price} onChange={set('purchase_price')} inputMode="decimal" /></Field>
      <Field label={t('Note')} wide><Input value={f.notes} onChange={set('notes')} /></Field>
      <div className="wide"><Msg msg={msg} /><button className="primary" disabled={busy}>{t('Save')}</button></div>
    </form>
  );
}

function YieldForm({ animals, onDone }) {
  const { t } = useT();
  const [date, setDate] = useState(today());
  const [shift, setShift] = useState('M');
  const [vals, setVals] = useState({});
  const { msg, busy, run } = useAction();
  const milking = (animals || []).filter((a) => a.status === 'milking');
  const save = () => run(async () => {
    const r = await post('/cattle-yields', { date, yields: milking.map((a) => ({ cattle_id: a.id, qty: vals[a.id], shift })) });
    setVals({});
    onDone();
    return r;
  }, t('Saved'));
  return (
    <>
      <div className="row">
        <Field label={t('Date')}><Input type="date" value={date} onChange={setDate} /></Field>
        <Field label={t('Shift')}><Select value={shift} onChange={setShift} options={[['M', t('Morning')], ['E', t('Evening')]]} /></Field>
      </div>
      <div className="yield-grid">
        {milking.map((a) => (
          <Field key={a.id} label={`${a.tag} ${a.name || ''}`}>
            <Input value={vals[a.id]} onChange={(v) => setVals({ ...vals, [a.id]: v })} inputMode="decimal" placeholder="L" />
          </Field>
        ))}
      </div>
      {!milking.length && <p className="muted">{t('No animals with status “milking”.')}</p>}
      <Msg msg={msg} />
      <button className="primary" onClick={save} disabled={busy || !milking.length}>{t('Save')}</button>
    </>
  );
}

export default function Cattle() {
  const { t } = useT();
  const nav = useNavigate();
  const [rows, reload] = useLoad('/cattle');
  const [rem] = useLoad('/cattle/reminders?days=14', [rows]);
  const [modal, setModal] = useState(null);
  return (
    <>
      <Card title={t('Cattle reminders')}>
        <Table rows={rem} cols={[
          { key: 'next_due', label: t('Next due'), render: (r) => <span className={r.next_due < today() ? 'danger' : ''}>{fmtDate(r.next_due)}</span> },
          { key: 'tag', label: t('Tag'), render: (r) => <Link to={`/cattle/${r.cattle_id}`}>{r.tag} {r.cattle_name || ''}</Link> },
          { key: 'kind', label: t('Details'), render: (r) => `${t(KIND_NAME[r.kind])} (${t('last')} ${fmtDate(r.date)})` },
        ]} />
      </Card>
      <Card title={t('My cattle')} actions={<>
        <button onClick={() => setModal('yield')}>🥛 {t('Daily yield')}</button>
        <button className="primary" onClick={() => setModal('add')}>+ {t('Add animal')}</button>
      </>}>
        <Table rows={rows} onRow={(r) => nav(`/cattle/${r.id}`)} cols={[
          { key: 'tag', label: t('Tag') },
          { key: 'name', label: t('Name') },
          { key: 'species', label: t('Milk type'), render: (r) => `${t(r.species === 'cow' ? 'Cow' : 'Buffalo')} ${r.breed || ''}` },
          { key: 'status', label: t('Status'), render: (r) => <span className={'badge s-' + r.status}>{t(r.status)}</span> },
          { key: 'avg_yield_7d', label: t('Avg L/milking (7d)'), num: true, render: (r) => num(r.avg_yield_7d, 1) },
          { key: 'last_calving', label: t('Calving'), render: (r) => fmtDate(r.last_calving) },
          { key: 'last_insemination', label: t('Insemination'), render: (r) => fmtDate(r.last_insemination) },
        ]} />
      </Card>
      {modal === 'add' && <Modal title={t('Add animal')} onClose={() => setModal(null)}><CattleForm all={rows} onDone={() => { setModal(null); reload(); }} /></Modal>}
      {modal === 'yield' && <Modal title={t('Daily yield')} onClose={() => setModal(null)}><YieldForm animals={rows} onDone={reload} /></Modal>}
    </>
  );
}
