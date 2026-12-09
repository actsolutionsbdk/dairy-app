import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { get, post, put } from '../api.js';
import { useT } from '../i18n.jsx';
import { Card, Field, Input, Select, Msg, Modal, Table, useAction, useLoad } from '../ui.jsx';
import { rs } from '../util.js';

export function FarmerForm({ farmer, isOwner, onDone }) {
  const { t } = useT();
  const [f, setF] = useState(farmer || { milk_type: 'cow', active: true });
  const { msg, busy, run } = useAction();
  const set = (k) => (v) => setF({ ...f, [k]: v });
  useEffect(() => {
    if (!farmer) get('/farmers/next-code').then((r) => setF((x) => ({ ...x, code: x.code ?? r.code })));
  }, [farmer]);
  const save = (e) => {
    e.preventDefault();
    run(async () => {
      const r = f.id ? await put(`/farmers/${f.id}`, f) : await post('/farmers', f);
      onDone(r);
    });
  };
  return (
    <form onSubmit={save} className="form-grid">
      <Field label={t('Code')}><Input value={f.code} onChange={set('code')} inputMode="numeric" required /></Field>
      <Field label={t('Name')}><Input value={f.name} onChange={set('name')} required /></Field>
      <Field label={t('Father name')}><Input value={f.father_name} onChange={set('father_name')} /></Field>
      <Field label={t('Village')}><Input value={f.village} onChange={set('village')} /></Field>
      <Field label={t('Phone')}><Input value={f.phone} onChange={set('phone')} inputMode="tel" /></Field>
      <Field label={t('Milk type')}><Select value={f.milk_type} onChange={set('milk_type')} options={[['cow', t('Cow')], ['buffalo', t('Buffalo')], ['both', t('Both')]]} /></Field>
      <Field label={t('Bank account')}><Input value={f.bank_account} onChange={set('bank_account')} /></Field>
      <Field label={t('IFSC')}><Input value={f.ifsc} onChange={set('ifsc')} /></Field>
      <Field label={t('UPI')}><Input value={f.upi} onChange={set('upi')} /></Field>
      {isOwner && <Field label={t('Opening balance')}><Input value={f.opening_balance} onChange={set('opening_balance')} inputMode="decimal" /></Field>}
      {f.id && <Field label={t('Active')}><Select value={String(f.active)} onChange={(v) => set('active')(v === 'true')} options={[['true', '✓'], ['false', '✕']]} /></Field>}
      <div className="wide"><Msg msg={msg} /><button className="primary" disabled={busy}>{t('Save')}</button></div>
    </form>
  );
}

export default function Farmers({ isOwner }) {
  const { t } = useT();
  const nav = useNavigate();
  const [search, setSearch] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [rows, reload] = useLoad(`/farmers?with_balance=1&active=${showAll ? 'all' : ''}&search=${encodeURIComponent(search)}`);
  const [adding, setAdding] = useState(false);
  return (
    <Card title={t('Farmers')} actions={<button className="primary" onClick={() => setAdding(true)}>+ {t('Add farmer')}</button>}>
      <div className="row">
        <Input value={search} onChange={setSearch} placeholder={t('Search')} />
        <label className="check"><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> show inactive</label>
      </div>
      <Table rows={rows} onRow={(r) => nav(`/farmers/${r.id}`)} cols={[
        { key: 'code', label: t('Code') },
        { key: 'name', label: t('Name'), render: (r) => <>{r.name}{!r.active && <span className="badge">inactive</span>}</> },
        { key: 'village', label: t('Village') },
        { key: 'phone', label: t('Phone') },
        { key: 'milk_type', label: t('Milk type'), render: (r) => t({ cow: 'Cow', buffalo: 'Buffalo', both: 'Both' }[r.milk_type]) },
        { key: 'balance', label: t('Balance'), num: true, render: (r) => <span className={r.balance < 0 ? 'danger' : ''}>{rs(r.balance)}</span> },
      ]} />
      {adding && (
        <Modal title={t('Add farmer')} onClose={() => setAdding(false)}>
          <FarmerForm isOwner={isOwner} onDone={() => { setAdding(false); reload(); }} />
        </Modal>
      )}
    </Card>
  );
}
