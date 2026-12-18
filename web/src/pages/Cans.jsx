import { useState } from 'react';
import { post, put, del } from '../api.js';
import { useT } from '../i18n.jsx';
import { Card, Field, Input, Select, Msg, Modal, useAction, useLoad, MilkCan } from '../ui.jsx';
import { today, currentShift, num } from '../util.js';

// Milk cans of the centre: name/number, size in litres, and how full each one is in a shift.
export default function Cans({ isOwner }) {
  const { t } = useT();
  const [date, setDate] = useState(today());
  const [shift, setShift] = useState(currentShift());
  const [cans, reload] = useLoad(`/cans?date=${date}&shift=${shift}`);
  const [editing, setEditing] = useState(null); // {} for a new can
  const active = (cans || []).filter((c) => c.active);
  const capacity = active.reduce((a, c) => a + c.capacity, 0);
  const filled = (cans || []).reduce((a, c) => a + c.filled, 0);

  return (
    <>
      <Card title={t('Milk cans')} actions={isOwner && <button className="primary" onClick={() => setEditing({})}>+ {t('Add can')}</button>}>
        <div className="row">
          <Field label={t('Date')}><Input type="date" value={date} onChange={setDate} /></Field>
          <Field label={t('Shift')}>
            <div className="seg">
              {[['M', t('Morning')], ['E', t('Evening')]].map(([k, l]) => (
                <button key={k} className={shift === k ? 'on' : ''} onClick={() => setShift(k)}>{l}</button>
              ))}
            </div>
          </Field>
        </div>
        <div className="tiles">
          <div className="tile"><span>{t('Cans')}</span><b>{active.length}</b></div>
          <div className="tile"><span>{t('Total size')}</span><b>{num(capacity)} L</b></div>
          <div className="tile"><span>{t('Milk in cans')}</span><b>{num(filled)} L</b></div>
          <div className="tile"><span>{t('Space left')}</span><b>{num(Math.max(0, capacity - filled))} L</b></div>
        </div>
        {cans && !cans.length && <p className="muted">{t('No cans yet.')} {isOwner ? t('Press "Add can" to add your first can.') : ''}</p>}
        <div className="cans">
          {(cans || []).map((c) => {
            const pct = Math.min(100, (c.filled / c.capacity) * 100);
            return (
              <div key={c.id} className={'can' + (c.active ? '' : ' off')}>
                <MilkCan pct={pct} size={92} full={c.filled >= c.capacity} label={Math.round(pct) + '%'} name={c.name} />
                <div className="info">
                  <b>{c.name}</b>
                  <span>{t('Size')}: {num(c.capacity)} L</span>
                  <span className="muted">{num(c.filled)} L {t('filled')} · {num(Math.max(0, c.capacity - c.filled))} L {t('left')}</span>
                  {c.filled > c.capacity && <span className="danger">{t('Over the size by')} {num(c.filled - c.capacity)} L</span>}
                  {!c.active && <span className="badge">{t('Not in use')}</span>}
                  {c.note && <span className="muted">{c.note}</span>}
                  {isOwner && <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setEditing(c)}>{t('Edit')}</button>}
                </div>
              </div>
            );
          })}
        </div>
        <p className="muted">{t('Choose the can in Milk entry to see how full each can is.')}</p>
      </Card>
      {editing && (
        <Modal title={editing.id ? `${t('Edit')} ${editing.name}` : t('Add can')} onClose={() => setEditing(null)}>
          <CanForm can={editing} onDone={() => { setEditing(null); reload(); }} />
        </Modal>
      )}
    </>
  );
}

function CanForm({ can, onDone }) {
  const { t } = useT();
  const [f, setF] = useState({ name: can.name || '', capacity: can.capacity ?? 40, active: can.id ? can.active : true, note: can.note || '' });
  const { msg, busy, run } = useAction();
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const save = () => run(async () => {
    if (can.id) await put(`/cans/${can.id}`, f); else await post('/cans', f);
    onDone();
  });
  const remove = () => {
    if (confirm(`${t('Delete')} ${can.name}?`)) run(async () => { await del(`/cans/${can.id}`); onDone(); });
  };
  return (
    <>
      <div className="row">
        <Field label={t('Can name / number')}><Input value={f.name} onChange={set('name')} placeholder="C1" autoFocus /></Field>
        <Field label={t('Size (litres)')}><Input value={f.capacity} onChange={set('capacity')} inputMode="decimal" /></Field>
        <Field label={t('Status')}>
          <Select value={f.active ? '1' : '0'} onChange={(v) => set('active')(v === '1')} options={[['1', t('In use')], ['0', t('Not in use')]]} />
        </Field>
        <Field label={t('Note')} wide><Input value={f.note} onChange={set('note')} /></Field>
      </div>
      <Msg msg={msg} />
      <div className="row">
        <button className="primary" onClick={save} disabled={busy}>{t('Save')}</button>
        {can.id && <button className="link danger" onClick={remove} disabled={busy}>{t('Delete')}</button>}
      </div>
    </>
  );
}
