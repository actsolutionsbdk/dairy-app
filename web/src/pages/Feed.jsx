import { useState } from 'react';
import { post, put, del } from '../api.js';
import { useT } from '../i18n.jsx';
import { Card, Field, Input, Select, Msg, Modal, Table, FarmerSelect, useAction, useLoad, sum } from '../ui.jsx';
import { rs, num, fmtDate, today, addDays } from '../util.js';

function IssueForm({ farmers, items, onDone }) {
  const { t, who } = useT();
  const [f, setF] = useState({ date: today(), qty: 1 });
  const { msg, setMsg, busy, run } = useAction();
  const item = items?.find((i) => i.id === +f.item_id);
  const rate = f.rate !== undefined && f.rate !== '' ? +f.rate : item?.sale_price;
  const save = (e) => {
    e.preventDefault();
    run(async () => {
      await post('/feed/issues', f);
      const farmer = farmers.find((x) => x.id === f.farmer_id);
      setMsg({ ok: true, text: `✓ ${who(farmer)}: ${f.qty} ${item.unit} ${item.name} = ${rs(f.qty * rate)}` });
      setF({ date: f.date, qty: 1, item_id: f.item_id });
      onDone();
    });
  };
  return (
    <form onSubmit={save} className="form-grid">
      <Field label={t('Date')}><Input type="date" value={f.date} onChange={(v) => setF({ ...f, date: v })} /></Field>
      <Field label={t('Farmers')}><FarmerSelect farmers={farmers} value={f.farmer_id} onChange={(v) => setF({ ...f, farmer_id: v })} required /></Field>
      <Field label={t('Feed')}>
        <Select value={f.item_id} onChange={(v) => setF({ ...f, item_id: v, rate: undefined })} required
          options={[['', '—'], ...(items || []).filter((i) => i.active).map((i) => [i.id, `${i.name} (${num(i.stock)} ${i.unit})`])]} />
      </Field>
      <Field label={t('Quantity')}><Input value={f.qty} onChange={(v) => setF({ ...f, qty: v })} inputMode="decimal" required /></Field>
      <Field label={t('Rate')}><Input value={f.rate ?? item?.sale_price ?? ''} onChange={(v) => setF({ ...f, rate: v })} inputMode="decimal" /></Field>
      <Field label={t('Amount')}><b className="big-num">{item ? rs((+f.qty || 0) * (rate || 0)) : ''}</b></Field>
      <Field label={t('Note')} wide><Input value={f.note} onChange={(v) => setF({ ...f, note: v })} /></Field>
      <div className="wide"><Msg msg={msg} /><button className="primary" disabled={busy}>{t('Save')}</button></div>
    </form>
  );
}

function ItemForm({ item, onDone }) {
  const { t } = useT();
  const [f, setF] = useState(item || { unit: 'bag', active: true });
  const { msg, busy, run } = useAction();
  const save = (e) => { e.preventDefault(); run(async () => { f.id ? await put(`/feed/items/${f.id}`, f) : await post('/feed/items', f); onDone(); }); };
  return (
    <form onSubmit={save} className="form-grid">
      <Field label={t('Name')}><Input value={f.name} onChange={(v) => setF({ ...f, name: v })} required placeholder="Cattle feed 50 kg" /></Field>
      <Field label={t('Unit')}><Input value={f.unit} onChange={(v) => setF({ ...f, unit: v })} placeholder="bag / kg" /></Field>
      <Field label={t('Sale price')}><Input value={f.sale_price} onChange={(v) => setF({ ...f, sale_price: v })} inputMode="decimal" required /></Field>
      {f.id && <Field label={t('Active')}><Select value={String(f.active)} onChange={(v) => setF({ ...f, active: v === 'true' })} options={[['true', '✓'], ['false', '✕']]} /></Field>}
      <div className="wide"><Msg msg={msg} /><button className="primary" disabled={busy}>{t('Save')}</button></div>
    </form>
  );
}

function PurchaseForm({ items, onDone }) {
  const { t } = useT();
  const [f, setF] = useState({ date: today() });
  const { msg, busy, run } = useAction();
  const save = (e) => { e.preventDefault(); run(async () => { await post('/feed/purchases', f); onDone(); }); };
  return (
    <form onSubmit={save} className="form-grid">
      <Field label={t('Date')}><Input type="date" value={f.date} onChange={(v) => setF({ ...f, date: v })} /></Field>
      <Field label={t('Feed')}><Select value={f.item_id} onChange={(v) => setF({ ...f, item_id: v })} required options={[['', '—'], ...(items || []).map((i) => [i.id, i.name])]} /></Field>
      <Field label={t('Quantity')}><Input value={f.qty} onChange={(v) => setF({ ...f, qty: v })} inputMode="decimal" required /></Field>
      <Field label={`${t('Cost')} (${t('Total')})`}><Input value={f.cost} onChange={(v) => setF({ ...f, cost: v })} inputMode="decimal" /></Field>
      <Field label={t('Supplier')}><Input value={f.supplier} onChange={(v) => setF({ ...f, supplier: v })} /></Field>
      <div className="wide"><Msg msg={msg} /><button className="primary" disabled={busy}>{t('Save')}</button></div>
    </form>
  );
}

export default function Feed({ isOwner }) {
  const { t, who } = useT();
  const [farmers] = useLoad('/farmers');
  const [items, reloadItems] = useLoad('/feed/stock');
  const [from, setFrom] = useState(addDays(today(), -30));
  const [issues, reloadIssues] = useLoad(`/feed/issues?from=${from}`);
  const [purchases, reloadPurchases] = useLoad(isOwner ? '/feed/purchases' : null);
  const [modal, setModal] = useState(null);
  const refresh = () => { reloadItems(); reloadIssues(); if (isOwner) reloadPurchases(); };
  const close = () => { setModal(null); refresh(); };

  return (
    <>
      <Card title={t('Give feed to farmer')}>
        <IssueForm farmers={farmers} items={items} onDone={refresh} />
      </Card>
      <Card title={t('Feed stock')} actions={isOwner && <>
        <button onClick={() => setModal({ type: 'purchase' })}>+ {t('Feed purchase')}</button>
        <button className="primary" onClick={() => setModal({ type: 'item' })}>+ {t('Feed items')}</button>
      </>}>
        <Table rows={items} onRow={isOwner ? (r) => setModal({ type: 'item', item: r }) : undefined} cols={[
          { key: 'name', label: t('Name') },
          { key: 'sale_price', label: t('Sale price'), num: true, render: (r) => `${rs(r.sale_price)} / ${r.unit}` },
          { key: 'purchased', label: t('Feed purchases'), num: true, render: (r) => num(r.purchased) },
          { key: 'issued', label: t('Feed sales'), num: true, render: (r) => num(r.issued) },
          { key: 'stock', label: t('Stock'), num: true, render: (r) => <b className={r.stock <= 5 ? 'danger' : ''}>{num(r.stock)} {r.unit}</b> },
        ]} />
      </Card>
      <Card title={t('Feed sales')}>
        <div className="row"><Field label={t('From')}><Input type="date" value={from} onChange={setFrom} /></Field></div>
        <Table rows={issues} cols={[
          { key: 'date', label: t('Date'), render: (r) => fmtDate(r.date) },
          { key: 'farmer_name', label: t('Farmers'), render: (r) => `${r.farmer_code} · ${who(r)}` },
          { key: 'item_name', label: t('Feed') },
          { key: 'qty', label: t('Quantity'), num: true, render: (r) => `${num(r.qty)} ${r.unit}` },
          { key: 'rate', label: t('Rate'), num: true },
          { key: 'amount', label: t('Amount'), num: true, render: (r) => rs(r.amount) },
          isOwner && { key: 'x', label: '', render: (r) => <button className="link danger" onClick={() => confirm(t('Delete') + '?') && del(`/feed/issues/${r.id}`).then(refresh)}>{t('Delete')}</button> },
        ].filter(Boolean)} foot={{ amount: rs(sum(issues, 'amount')) }} />
      </Card>
      {isOwner && (
        <Card title={t('Feed purchases')}>
          <Table rows={purchases} cols={[
            { key: 'date', label: t('Date'), render: (r) => fmtDate(r.date) },
            { key: 'item_name', label: t('Feed') },
            { key: 'qty', label: t('Quantity'), num: true, render: (r) => `${num(r.qty)} ${r.unit}` },
            { key: 'cost', label: t('Cost'), num: true, render: (r) => rs(r.cost) },
            { key: 'supplier', label: t('Supplier') },
            { key: 'x', label: '', render: (r) => <button className="link danger" onClick={() => confirm(t('Delete') + '?') && del(`/feed/purchases/${r.id}`).then(refresh)}>{t('Delete')}</button> },
          ]} />
        </Card>
      )}
      {modal?.type === 'item' && <Modal title={t('Feed items')} onClose={() => setModal(null)}><ItemForm item={modal.item} onDone={close} /></Modal>}
      {modal?.type === 'purchase' && <Modal title={t('Feed purchase')} onClose={() => setModal(null)}><PurchaseForm items={items} onDone={close} /></Modal>}
    </>
  );
}
