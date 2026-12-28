import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { get, post, put } from '../api.js';
import { useT } from '../i18n.jsx';
import { Card, Field, Input, Select, Msg, Modal, Table, useAction, useLoad } from '../ui.jsx';
import { rs } from '../util.js';
import { parseFarmers, CATEGORIES } from '../importFarmers.js';
import { FarmerPhoto } from '../photo.jsx';
import { odiaName } from '../odiaName.js';

export function FarmerForm({ farmer, isOwner, onDone }) {
  const { t } = useT();
  const [f, setF] = useState(farmer || { milk_type: 'cow', active: true });
  const { msg, busy, run } = useAction();
  const set = (k) => (v) => setF({ ...f, [k]: v });
  // The Odia name follows the English one until somebody corrects it by hand.
  const setName = (v) => setF({ ...f, name: v, name_or: !f.name_or || f.name_or === odiaName(f.name) ? odiaName(v) : f.name_or });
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
      <Field label={t('Name')}><Input value={f.name} onChange={setName} required /></Field>
      <Field label={t('Name in Odia')}><Input value={f.name_or} onChange={set('name_or')} lang="or" />
        {!f.name_or && f.name && <button type="button" className="link" onClick={() => set('name_or')(odiaName(f.name))}>✨ {odiaName(f.name)}</button>}</Field>
      <Field label={t('Father name')}><Input value={f.father_name} onChange={set('father_name')} /></Field>
      <Field label={t('Village')}><Input value={f.village} onChange={set('village')} /></Field>
      <Field label={t('Phone')}><Input value={f.phone} onChange={set('phone')} inputMode="tel" /></Field>
      <Field label={t('Milk type')}><Select value={f.milk_type} onChange={set('milk_type')} options={[['cow', t('Cow')], ['buffalo', t('Buffalo')], ['both', t('Both')]]} /></Field>
      <Field label={t('Category')}><Select value={f.category || ''} onChange={set('category')} options={[['', '—'], ...CATEGORIES.map((c) => [c, c])]} /></Field>
      <Field label={t('Aadhaar')}><Input value={f.aadhaar} onChange={set('aadhaar')} inputMode="numeric" /></Field>
      <Field label={t('Address')} wide><Input value={f.address} onChange={set('address')} /></Field>
      <h3 className="wide form-section">🏦 {t('Bank details')}</h3>
      <Field label={t('Account holder name')}><Input value={f.account_holder} onChange={set('account_holder')} placeholder={f.name || ''} /></Field>
      <Field label={t('Bank account')}><Input value={f.bank_account} onChange={set('bank_account')} inputMode="numeric" /></Field>
      <Field label={t('Bank name')}><Input value={f.bank_name} onChange={set('bank_name')} placeholder="SBI / OGB" /></Field>
      <Field label={t('Branch')}><Input value={f.bank_branch} onChange={set('bank_branch')} /></Field>
      <Field label={t('IFSC')}><Input value={f.ifsc} onChange={(v) => set('ifsc')(v.toUpperCase())} />
        {f.ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(f.ifsc) && <small className="danger">{t('IFSC should be 11 characters, 5th is zero')}</small>}</Field>
      <Field label={t('UPI')}><Input value={f.upi} onChange={set('upi')} /></Field>
      {isOwner && <Field label={t('Opening balance')}><Input value={f.opening_balance} onChange={set('opening_balance')} inputMode="decimal" /></Field>}
      {f.id && <Field label={t('Active')}><Select value={String(f.active)} onChange={(v) => set('active')(v === 'true')} options={[['true', '✓'], ['false', '✕']]} /></Field>}
      <div className="wide"><Msg msg={msg} /><button className="primary" disabled={busy}>{t('Save')}</button></div>
    </form>
  );
}

function ImportFarmers({ onDone }) {
  const { t } = useT();
  const [text, setText] = useState('');
  const [updateExisting, setUpdateExisting] = useState(false);
  const { msg, busy, run } = useAction();
  const parsed = text.trim() ? parseFarmers(text) : null;
  const doImport = () => run(async () => {
    const r = await post('/farmers/import', { farmers: parsed.farmers.filter((f) => f.code), update_existing: updateExisting });
    onDone(r);
  });
  return (
    <>
      <p className="muted">{t('Copy the farmer list from Excel or your old software (select all rows → Ctrl+C) and paste it below.')}{' '}
        {t("From your old software's export, only rows of type “Farmer” are added; employees and centres are skipped.")}{' '}
        {t('With Excel, the first row must have column names such as Code, Name, Village, Mobile, Bank, Account No, IFSC, Aadhaar.')}</p>
      <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Paste here (Ctrl+V)')} />
      {parsed && (
        <>
          {parsed.error && <div className="msg err">{t(parsed.error)}</div>}
          <p>{t('{n} farmers found', { n: parsed.farmers.length })}{parsed.skippedOther ? ', ' + t('{n} other rows skipped (employees / centre)', { n: parsed.skippedOther }) : ''}</p>
          {parsed.warnings.length > 0 && (
            <details open={parsed.warnings.length < 8}>
              <summary>{t('{n} things to check', { n: parsed.warnings.length })}</summary>
              <ul className="muted">{parsed.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
            </details>
          )}
          <Table rows={parsed.farmers.slice(0, 200)} cols={[
            { key: 'code', label: t('Code') }, { key: 'name', label: t('Name') }, { key: 'village', label: t('Village') },
            { key: 'phone', label: t('Phone') }, { key: 'bank_name', label: t('Bank name') }, { key: 'bank_account', label: t('Bank account') },
            { key: 'ifsc', label: t('IFSC') }, { key: 'category', label: t('Category') },
          ]} />
          <label className="check"><input type="checkbox" checked={updateExisting} onChange={(e) => setUpdateExisting(e.target.checked)} />
            {t('If a farmer code already exists, update its details (otherwise it is left as it is)')}</label>
          <Msg msg={msg} />
          <button className="primary" onClick={doImport} disabled={busy || !parsed.farmers.length}>{t('Import')} {parsed.farmers.length} {t('Farmers')}</button>
        </>
      )}
    </>
  );
}

// All farmers at once: check the suggested Odia spelling, correct it, and save.
function OdiaNames({ onDone }) {
  const { t } = useT();
  const [farmers] = useLoad('/farmers?active=all');
  const [typed, setTyped] = useState({});
  const { msg, busy, run } = useAction();
  const value = (f) => typed[f.id] ?? (f.name_or || odiaName(f.name));
  const changed = (farmers || []).filter((f) => value(f).trim() !== (f.name_or || ''));
  const save = () => run(async () => {
    const list = changed.filter((f) => value(f).trim()).map((f) => ({ code: f.code, name: f.name, name_or: value(f).trim() }));
    if (list.length) await post('/farmers/import', { farmers: list, update_existing: true });
    for (const f of changed) if (!value(f).trim()) await put(`/farmers/${f.id}`, { name_or: '' });
    onDone(changed.length);
  });
  return (
    <>
      <p className="muted">{t('The Odia spelling is filled in automatically and can be wrong. Check each name, correct it if needed, then press Save. The English name is kept.')}</p>
      {!farmers && <p className="muted">…</p>}
      <div className="odia-names">
        {(farmers || []).map((f) => (
          <label key={f.id}>
            <span><b>{f.code}</b> {f.name} {!f.name_or && <small className="badge">{t('not saved yet')}</small>}</span>
            <input lang="or" value={value(f)} onChange={(e) => setTyped({ ...typed, [f.id]: e.target.value })} maxLength={100} />
          </label>
        ))}
      </div>
      <Msg msg={msg} />
      <div className="odia-save"><button className="primary" onClick={save} disabled={busy || !changed.length}>{t('Save')} ({changed.length})</button></div>
    </>
  );
}

export default function Farmers({ isOwner }) {
  const { t, who } = useT();
  const [naming, setNaming] = useState(false);
  const nav = useNavigate();
  const [search, setSearch] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [rows, reload] = useLoad(`/farmers?with_balance=1&active=${showAll ? 'all' : ''}&search=${encodeURIComponent(search)}`);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState(null);
  return (
    <Card title={t('Farmers')} actions={<>
      {isOwner && <button onClick={() => setNaming(true)}>✍ {t('Names in Odia')}</button>}
      {isOwner && <button onClick={() => setImporting(true)}>⬆ {t('Import')}</button>}
      <button className="primary" onClick={() => setAdding(true)}>+ {t('Add farmer')}</button>
    </>}>
      <Msg msg={notice} />
      <div className="row">
        <Input value={search} onChange={setSearch} placeholder={t('Search')} />
        <label className="check"><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> {t('show inactive')}</label>
      </div>
      <Table rows={rows} onRow={(r) => nav(`/farmers/${r.id}`)} cols={[
        { key: 'photo', label: '', render: (r) => <FarmerPhoto farmer={r} size={34} /> },
        { key: 'code', label: t('Code') },
        { key: 'name', label: t('Name'), render: (r) => <>{who(r)}{!r.active && <span className="badge">{t('inactive')}</span>}</> },
        { key: 'village', label: t('Village') },
        { key: 'phone', label: t('Phone') },
        { key: 'category', label: t('Category') },
        { key: 'milk_type', label: t('Milk type'), render: (r) => t({ cow: 'Cow', buffalo: 'Buffalo', both: 'Both' }[r.milk_type]) },
        { key: 'balance', label: t('Balance'), num: true, render: (r) => <span className={r.balance < 0 ? 'danger' : ''}>{rs(r.balance)}</span> },
      ]} />
      {importing && (
        <Modal title={`${t('Import')} ${t('Farmers')}`} onClose={() => setImporting(false)}>
          <ImportFarmers onDone={(r) => { setImporting(false); setNotice({ ok: true, text: '✓ ' + t('Added {a}, updated {u}, skipped {s}', { a: r.added, u: r.updated, s: r.skipped }) }); reload(); }} />
        </Modal>
      )}
      {naming && (
        <Modal title={t('Names in Odia')} onClose={() => setNaming(false)}>
          <OdiaNames onDone={(n) => { setNaming(false); setNotice({ ok: true, text: `✓ ${t('Saved')} (${n})` }); reload(); }} />
        </Modal>
      )}
      {adding && (
        <Modal title={t('Add farmer')} onClose={() => setAdding(false)}>
          <FarmerForm isOwner={isOwner} onDone={() => { setAdding(false); reload(); }} />
        </Modal>
      )}
    </Card>
  );
}
