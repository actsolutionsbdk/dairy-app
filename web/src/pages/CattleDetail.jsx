import { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { post, del } from '../api.js';
import { useT } from '../i18n.jsx';
import { Card, Field, Input, Select, Msg, Modal, Table, useAction, useLoad } from '../ui.jsx';
import { rs, fmtDate, today } from '../util.js';
import { CattleForm, KINDS } from './Cattle.jsx';

export default function CattleDetail() {
  const { t } = useT();
  const { id } = useParams();
  const nav = useNavigate();
  const [a, reload] = useLoad(`/cattle/${id}`);
  const [all] = useLoad('/cattle');
  const [editing, setEditing] = useState(false);
  const [ev, setEv] = useState({ date: today(), kind: 'vaccination' });
  const { msg, busy, run } = useAction();
  if (!a) return <p className="muted">…</p>;
  const kindName = Object.fromEntries(KINDS);
  const addEvent = (e) => {
    e.preventDefault();
    run(async () => { await post(`/cattle/${id}/events`, ev); setEv({ date: today(), kind: ev.kind }); reload(); }, t('Saved'));
  };
  const remove = () => confirm(t('Delete') + ` ${a.tag}?`) && del(`/cattle/${id}`).then(() => nav('/cattle'));
  const mother = all?.find((x) => x.id === a.mother_id);
  const calves = all?.filter((x) => x.mother_id === a.id) || [];

  return (
    <>
      <Card title={`${a.tag} ${a.name || ''}`} actions={<><button onClick={() => setEditing(true)}>{t('Edit')}</button><button className="danger" onClick={remove}>{t('Delete')}</button></>}>
        <div className="tiles">
          <div className="tile"><span>{t('Status')}</span><b>{a.status}</b></div>
          <div className="tile"><span>{t('Breed')}</span><b>{t(a.species === 'cow' ? 'Cow' : 'Buffalo')} {a.breed || ''}</b></div>
          <div className="tile"><span>Born</span><b>{fmtDate(a.dob) || '—'}</b></div>
          <div className="tile"><span>Mother / calves</span><b>{mother ? <Link to={`/cattle/${mother.id}`}>{mother.tag}</Link> : '—'} / {calves.map((c) => <Link key={c.id} to={`/cattle/${c.id}`}>{c.tag} </Link>)}</b></div>
        </div>
        {a.notes && <p>{a.notes}</p>}
        <p className="muted"><Link to="/cattle">← {t('My cattle')}</Link></p>
      </Card>
      <Card title={t('Add event')}>
        <form className="form-grid" onSubmit={addEvent}>
          <Field label={t('Date')}><Input type="date" value={ev.date} onChange={(v) => setEv({ ...ev, date: v })} /></Field>
          <Field label={t('Details')}><Select value={ev.kind} onChange={(v) => setEv({ ...ev, kind: v })} options={KINDS.map(([k, l]) => [k, t(l)])} /></Field>
          {ev.kind === 'yield' && <Field label={t('Litres')}><Input value={ev.qty} onChange={(v) => setEv({ ...ev, qty: v })} inputMode="decimal" /></Field>}
          <Field label={t('Note')}><Input value={ev.details} onChange={(v) => setEv({ ...ev, details: v })} placeholder={ev.kind === 'vaccination' ? 'FMD / HS / BQ' : ev.kind === 'pregnancy_check' ? 'positive / negative' : ''} /></Field>
          <Field label={t('Cost')}><Input value={ev.cost} onChange={(v) => setEv({ ...ev, cost: v })} inputMode="decimal" /></Field>
          <Field label={t('Next due')}><Input type="date" value={ev.next_due} onChange={(v) => setEv({ ...ev, next_due: v })} /></Field>
          <div className="wide"><Msg msg={msg} /><button className="primary" disabled={busy}>{t('Save')}</button>
            <span className="muted"> If “Next due” is blank: insemination +21 days, deworming +90, vaccination +180.</span></div>
        </form>
      </Card>
      <Card title="History">
        <Table rows={a.events} cols={[
          { key: 'date', label: t('Date'), render: (r) => fmtDate(r.date) },
          { key: 'kind', label: '', render: (r) => t(kindName[r.kind]) },
          { key: 'qty', label: t('Litres'), num: true },
          { key: 'details', label: t('Details') },
          { key: 'cost', label: t('Cost'), num: true, render: (r) => (r.cost ? rs(r.cost) : '') },
          { key: 'next_due', label: t('Next due'), render: (r) => fmtDate(r.next_due) },
          { key: 'x', label: '', render: (r) => <button className="link danger" onClick={() => confirm(t('Delete') + '?') && del(`/cattle-events/${r.id}`).then(reload)}>✕</button> },
        ]} />
      </Card>
      {editing && <Modal title={t('Edit')} onClose={() => setEditing(false)}><CattleForm animal={a} all={all} onDone={() => { setEditing(false); reload(); }} /></Modal>}
    </>
  );
}
