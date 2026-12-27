import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useT } from '../i18n.jsx';
import { Card, Field, Input, Modal, Table, useLoad } from '../ui.jsx';
import { rs, num, fmtDate, today, addDays } from '../util.js';
import { FarmerForm } from './Farmers.jsx';
import { PhotoEditor } from '../photo.jsx';
import { printHtml, whatsappLink, esc } from '../print.js';

export default function FarmerDetail({ isOwner }) {
  const { t, who } = useT();
  const { id } = useParams();
  const [from, setFrom] = useState(addDays(today(), -30));
  const [to, setTo] = useState(today());
  const [f, reloadF] = useLoad(`/farmers/${id}`);
  const [st] = useLoad(`/farmers/${id}/statement?from=${from}&to=${to}`, [f]);
  const [settings] = useLoad('/settings');
  const [editing, setEditing] = useState(false);
  if (!f) return <p className="muted">…</p>;

  const kindLabel = { milk: t('Milk'), feed: t('Feed'), advance: t('Advance'), payment: t('Payment') };
  // The server writes milk lines in English: "Morning cow 5 L, fat 4, SNF 8 @ 30".
  const details = (l) => (l.kind !== 'milk' ? t(l.details) : String(l.details)
    .replace(/^(Morning|Evening) (cow|buffalo) /, (m, s, k) => `${t(s)} ${t(k === 'cow' ? 'Cow' : 'Buffalo')} `)
    .replace(', fat ', `, ${t('Fat')} `).replace(', SNF ', `, ${t('SNF')} `));
  const print = () => printHtml(`${t('Statement')} ${who(f)}`, `<h1>${esc(settings?.centre_name)}</h1>
    <h2>${f.code} · ${esc(who(f))} — ${fmtDate(from)} – ${fmtDate(to)}</h2>
    <table><tr><th>${t('Date')}</th><th>${t('Details')}</th><th class="num">${t('Credit')}</th><th class="num">${t('Debit')}</th><th class="num">${t('Balance')}</th></tr>
    <tr><td></td><td>${t('Previous balance')}</td><td></td><td></td><td class="num">${rs(st.opening)}</td></tr>
    ${st.lines.map((l) => `<tr><td>${fmtDate(l.date)}</td><td>${kindLabel[l.kind] || ''}: ${esc(details(l))}</td><td class="num">${l.credit ? rs(l.credit) : ''}</td><td class="num">${l.debit ? rs(l.debit) : ''}</td><td class="num">${rs(l.balance)}</td></tr>`).join('')}
    <tr class="total"><td></td><td>${t('Closing balance')}</td><td></td><td></td><td class="num">${rs(st.closing)}</td></tr></table>`);

  return (
    <>
      <Card title={`${f.code} · ${who(f)}`} actions={<button onClick={() => setEditing(true)}>{t('Edit')}</button>}>
        <PhotoEditor farmer={f} onChange={reloadF} />
        <div className="tiles">
          <div className="tile"><span>{t('Balance')}</span><b className={f.balance < 0 ? 'danger' : ''}>{rs(f.balance)}</b></div>
          <div className="tile"><span>{t('Village')}</span><b>{f.village || '—'}</b></div>
          <div className="tile"><span>{t('Phone')}</span><b>{f.phone ? <a href={`tel:${f.phone}`}>{f.phone}</a> : '—'}</b></div>
          <div className="tile"><span>{t('Category')}</span><b>{f.category || '—'}</b></div>
        </div>
        <h3 className="form-section">🏦 {t('Bank details')}</h3>
        <dl className="details">
          <dt>{t('Account holder name')}</dt><dd>{f.account_holder || f.name}</dd>
          <dt>{t('Bank account')}</dt><dd>{f.bank_account || '—'}</dd>
          <dt>{t('Bank name')}</dt><dd>{f.bank_name || '—'}</dd>
          <dt>{t('Branch')}</dt><dd>{f.bank_branch || '—'}</dd>
          <dt>{t('IFSC')}</dt><dd>{f.ifsc || '—'}</dd>
          <dt>{t('UPI')}</dt><dd>{f.upi || '—'}</dd>
          {f.aadhaar && <><dt>{t('Aadhaar')}</dt><dd>{f.aadhaar}</dd></>}
        </dl>
        {!f.bank_account && !f.upi && <p className="muted">{t('No bank details yet.')} <button className="link" onClick={() => setEditing(true)}>{t('Edit')}</button></p>}
        <p className="muted"><Link to="/farmers">← {t('Farmers')}</Link></p>
      </Card>
      <Card title={t('Statement')} actions={st && <>
        <button onClick={print}>🖨 {t('Print')}</button>
        {f.phone && <a className="btn" target="_blank" rel="noreferrer" href={whatsappLink(f.phone, `${settings?.centre_name || ''}\n${f.code} ${who(f)}\n${fmtDate(from)} - ${fmtDate(to)}\n${t('Balance')}: ${rs(st.closing)}`)}>💬 WhatsApp</a>}
      </>}>
        <div className="row">
          <Field label={t('From')}><Input type="date" value={from} onChange={setFrom} /></Field>
          <Field label={t('To')}><Input type="date" value={to} onChange={setTo} /></Field>
        </div>
        {st && (
          <Table rows={[{ date: '', kind: '', details: t('Previous balance'), balance: st.opening }, ...st.lines]} cols={[
            { key: 'date', label: t('Date'), render: (r) => fmtDate(r.date) },
            { key: 'kind', label: '', render: (r) => kindLabel[r.kind] || '' },
            { key: 'details', label: t('Details'), render: details },
            { key: 'credit', label: t('Credit'), num: true, render: (r) => (r.credit ? rs(r.credit) : '') },
            { key: 'debit', label: t('Debit'), num: true, render: (r) => (r.debit ? rs(r.debit) : '') },
            { key: 'balance', label: t('Balance'), num: true, render: (r) => rs(r.balance) },
          ]} foot={{ details: `${t('Milk')}: ${num(st.lines.filter((l) => l.kind === 'milk').reduce((a, l) => a + l.qty, 0))} L`, balance: rs(st.closing) }} />
        )}
      </Card>
      {editing && (
        <Modal title={t('Edit')} onClose={() => setEditing(false)}>
          <FarmerForm farmer={f} isOwner={isOwner} onDone={() => { setEditing(false); reloadF(); }} />
        </Modal>
      )}
    </>
  );
}
