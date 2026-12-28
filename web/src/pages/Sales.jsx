import { useState } from 'react';
import { post, put, del } from '../api.js';
import { useT } from '../i18n.jsx';
import { Card, Field, Input, Select, Msg, Modal, Table, useAction, useLoad, sum } from '../ui.jsx';
import { rs, num, fmtDate, today, addDays } from '../util.js';

function SaleForm({ sale, onDone }) {
  const { t } = useT();
  const [f, setF] = useState(sale || { date: today(), shift: 'M', milk_type: 'mixed', received: 0 });
  const { msg, busy, run } = useAction();
  const set = (k) => (v) => setF({ ...f, [k]: v });
  const save = (e) => { e.preventDefault(); run(async () => { const b = { ...f, amount: '' }; f.id ? await put(`/sales/${f.id}`, b) : await post('/sales', b); onDone(); }); };
  return (
    <form onSubmit={save} className="form-grid">
      <Field label={t('Date')}><Input type="date" value={f.date} onChange={set('date')} /></Field>
      <Field label={t('Shift')}><Select value={f.shift} onChange={set('shift')} options={[['M', t('Morning')], ['E', t('Evening')]]} /></Field>
      <Field label={t('Buyer')}><Input value={f.buyer} onChange={set('buyer')} required list="buyers" placeholder={t('Dairy plant / hotel / local')} /></Field>
      <Field label={t('Milk type')}><Select value={f.milk_type} onChange={set('milk_type')} options={[['mixed', t('Mixed')], ['cow', t('Cow')], ['buffalo', t('Buffalo')]]} /></Field>
      <Field label={t('Litres')}><Input value={f.qty} onChange={set('qty')} inputMode="decimal" required /></Field>
      <Field label={t('Fat')}><Input value={f.fat} onChange={set('fat')} inputMode="decimal" /></Field>
      <Field label={t('SNF')}><Input value={f.snf} onChange={set('snf')} inputMode="decimal" /></Field>
      <Field label={t('Rate')}><Input value={f.rate} onChange={set('rate')} inputMode="decimal" required /></Field>
      <Field label={t('Amount')}><b className="big-num">{rs((+f.qty || 0) * (+f.rate || 0))}</b></Field>
      <Field label={t('Received')}><Input value={f.received} onChange={set('received')} inputMode="decimal" /></Field>
      <Field label={t('Note')} wide><Input value={f.note} onChange={set('note')} /></Field>
      <div className="wide"><Msg msg={msg} /><button className="primary" disabled={busy}>{t('Save')}</button></div>
    </form>
  );
}

function ExpenseForm({ onDone }) {
  const { t } = useT();
  const [f, setF] = useState({ date: today(), category: '' });
  const { msg, busy, run } = useAction();
  const save = (e) => { e.preventDefault(); run(async () => { await post('/expenses', f); onDone(); }); };
  return (
    <form onSubmit={save} className="form-grid">
      <Field label={t('Date')}><Input type="date" value={f.date} onChange={(v) => setF({ ...f, date: v })} /></Field>
      <Field label={t('Category')}><Input value={f.category} onChange={(v) => setF({ ...f, category: v })} list="exp-cats" required /></Field>
      <datalist id="exp-cats">{['Salary', 'Electricity', 'Transport', 'Diesel', 'Repairs', 'Chemicals / testing', 'Rent', 'Other'].map((c) => <option key={c} value={t(c)} />)}</datalist>
      <Field label={t('Amount')}><Input value={f.amount} onChange={(v) => setF({ ...f, amount: v })} inputMode="decimal" required /></Field>
      <Field label={t('Note')}><Input value={f.note} onChange={(v) => setF({ ...f, note: v })} /></Field>
      <div className="wide"><Msg msg={msg} /><button className="primary" disabled={busy}>{t('Save')}</button></div>
    </form>
  );
}

export default function Sales() {
  const { t } = useT();
  const [from, setFrom] = useState(addDays(today(), -30));
  const [to, setTo] = useState(today());
  const [rows, reload] = useLoad(`/sales?from=${from}&to=${to}`);
  const [exp, reloadExp] = useLoad(`/expenses?from=${from}&to=${to}`);
  const [modal, setModal] = useState(null);
  const close = () => { setModal(null); reload(); reloadExp(); };
  return (
    <>
      <div className="row">
        <Field label={t('From')}><Input type="date" value={from} onChange={setFrom} /></Field>
        <Field label={t('To')}><Input type="date" value={to} onChange={setTo} /></Field>
      </div>
      <datalist id="buyers">{[...new Set((rows || []).map((r) => r.buyer))].map((b) => <option key={b} value={b} />)}</datalist>
      <Card title={t('Sales')} actions={<button className="primary" onClick={() => setModal({ type: 'sale' })}>+ {t('Add')}</button>}>
        <Table rows={rows} onRow={(r) => setModal({ type: 'sale', sale: r })} cols={[
          { key: 'date', label: t('Date'), render: (r) => `${fmtDate(r.date)} ${r.shift ? t(r.shift === 'M' ? 'Morning' : 'Evening') : ''}` },
          { key: 'buyer', label: t('Buyer') },
          { key: 'qty', label: t('Litres'), num: true, render: (r) => num(r.qty) },
          { key: 'fat', label: t('Fat'), num: true },
          { key: 'snf', label: t('SNF'), num: true },
          { key: 'rate', label: t('Rate'), num: true },
          { key: 'amount', label: t('Amount'), num: true, render: (r) => rs(r.amount) },
          { key: 'received', label: t('Received'), num: true, render: (r) => <span className={r.received < r.amount ? 'danger' : ''}>{rs(r.received)}</span> },
          { key: 'x', label: '', render: (r) => <button className="link danger" onClick={(e) => { e.stopPropagation(); confirm(t('Delete') + '?') && del(`/sales/${r.id}`).then(reload); }}>✕</button> },
        ]} foot={{ buyer: t('Total'), qty: num(sum(rows, 'qty')), amount: rs(sum(rows, 'amount')), received: rs(sum(rows, 'received')) }} />
      </Card>
      <Card title={t('Expenses')} actions={<button className="primary" onClick={() => setModal({ type: 'expense' })}>+ {t('Add')}</button>}>
        <Table rows={exp} cols={[
          { key: 'date', label: t('Date'), render: (r) => fmtDate(r.date) },
          { key: 'category', label: t('Category') },
          { key: 'note', label: t('Note') },
          { key: 'amount', label: t('Amount'), num: true, render: (r) => rs(r.amount) },
          { key: 'x', label: '', render: (r) => <button className="link danger" onClick={() => confirm(t('Delete') + '?') && del(`/expenses/${r.id}`).then(reloadExp)}>✕</button> },
        ]} foot={{ category: t('Total'), amount: rs(sum(exp, 'amount')) }} />
      </Card>
      {modal?.type === 'sale' && <Modal title={t('Sales')} onClose={() => setModal(null)}><SaleForm sale={modal.sale} onDone={close} /></Modal>}
      {modal?.type === 'expense' && <Modal title={t('Expenses')} onClose={() => setModal(null)}><ExpenseForm onDone={close} /></Modal>}
    </>
  );
}
