import { useEffect, useState } from 'react';
import { post, del } from '../api.js';
import { useT } from '../i18n.jsx';
import { Card, Field, Input, Select, Msg, Modal, Table, FarmerSelect, useAction, useLoad, sum } from '../ui.jsx';
import { rs, num, fmtDate, today, addDays, cyclePeriod } from '../util.js';
import { printHtml, billHtml, whatsappLink } from '../print.js';

const MODES = [['cash', 'Cash'], ['bank', 'Bank'], ['upi', 'UPI'], ['cheque', 'Cheque']];

function MoneyForm({ kind, farmers, bill, onDone }) {
  const { t } = useT();
  const [f, setF] = useState(bill
    ? { farmer_id: bill.farmer_id, amount: Math.max(0, bill.closing_balance - bill.paid_against), date: today(), mode: 'cash', bill_id: bill.id }
    : { date: today(), mode: 'cash' });
  const { msg, busy, run } = useAction();
  const save = (e) => { e.preventDefault(); run(async () => { await post(kind === 'advance' ? '/advances' : '/payments', f); onDone(); }); };
  return (
    <form onSubmit={save} className="form-grid">
      <Field label={t('Date')}><Input type="date" value={f.date} onChange={(v) => setF({ ...f, date: v })} /></Field>
      <Field label={t('Farmers')}><FarmerSelect farmers={farmers} value={f.farmer_id} onChange={(v) => setF({ ...f, farmer_id: v })} required disabled={!!bill} /></Field>
      <Field label={t('Amount')}><Input value={f.amount} onChange={(v) => setF({ ...f, amount: v })} inputMode="decimal" required /></Field>
      {kind === 'payment' ? (
        <>
          <Field label={t('Mode')}><Select value={f.mode} onChange={(v) => setF({ ...f, mode: v })} options={MODES} /></Field>
          <Field label={t('Reference')}><Input value={f.reference} onChange={(v) => setF({ ...f, reference: v })} placeholder="UTR / cheque no." /></Field>
        </>
      ) : (
        <Field label={t('Note')}><Input value={f.note} onChange={(v) => setF({ ...f, note: v })} /></Field>
      )}
      <div className="wide"><Msg msg={msg} /><button className="primary" disabled={busy}>{t('Save')}</button></div>
    </form>
  );
}

export default function Payments() {
  const { t } = useT();
  const [settings] = useLoad('/settings');
  const [farmers] = useLoad('/farmers');
  const [period, setPeriod] = useState(null);
  useEffect(() => {
    if (settings && !period) {
      const days = +settings.payment_cycle_days || 10;
      setPeriod(cyclePeriod(addDays(cyclePeriod(today(), days).from, -1), days)); // last finished cycle
    }
  }, [settings]); // eslint-disable-line react-hooks/exhaustive-deps
  const [bills, reloadBills] = useLoad(period ? `/bills?from=${period.from}&to=${period.to}` : null);
  const [periods, reloadPeriods] = useLoad('/bill-periods');
  const [payments, reloadPayments] = useLoad(`/payments?from=${addDays(today(), -60)}`);
  const [advances, reloadAdvances] = useLoad(`/advances?from=${addDays(today(), -60)}`);
  const [modal, setModal] = useState(null);
  const { msg, busy, run } = useAction();

  const refresh = () => { reloadBills(); reloadPeriods(); reloadPayments(); reloadAdvances(); };
  const close = () => { setModal(null); refresh(); };
  const makeBills = () => run(async () => { const r = await post('/bills/generate', period); refresh(); return r; }, t('Saved'));
  const payAll = () => {
    const mode = prompt('Mode: cash / bank / upi', 'bank');
    if (!mode) return;
    run(async () => { const r = await post('/bills/pay-all', { ...period, date: today(), mode }); refresh(); return r; }, t('Saved'));
  };
  const printAll = () => printHtml('Bills', (bills || []).filter((b) => b.milk_qty > 0 || b.closing_balance !== 0).map((b) => billHtml(settings, b)).join(''));
  const exportBank = () => {
    const rows = (bills || []).filter((b) => b.closing_balance > 0);
    const csv = ['Code,Name,Account,IFSC,UPI,Amount', ...rows.map((b) => [b.farmer_code, `"${b.farmer_name}"`, b.bank_account || '', b.ifsc || '', b.upi || '', b.closing_balance].join(','))].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
    a.download = `payments-${period.from}-to-${period.to}.csv`;
    a.click();
  };

  if (!period) return <p className="muted">…</p>;
  return (
    <>
      <Card title={`${t('Bills')} · ${t('Payment cycle')} ${settings?.payment_cycle_days} ${t('days')}`}>
        <div className="row">
          <Field label={t('From')}><Input type="date" value={period.from} onChange={(v) => setPeriod({ ...period, from: v })} /></Field>
          <Field label={t('To')}><Input type="date" value={period.to} onChange={(v) => setPeriod({ ...period, to: v })} /></Field>
          <button onClick={() => setPeriod(cyclePeriod(addDays(period.from, -1), +settings.payment_cycle_days || 10))}>◀</button>
          <button onClick={() => setPeriod(cyclePeriod(addDays(period.to, 1), +settings.payment_cycle_days || 10))}>▶</button>
          <button className="primary" onClick={makeBills} disabled={busy}>{t('Make bills')}</button>
        </div>
        <Msg msg={msg} />
        {bills?.length > 0 && (
          <div className="row">
            <button onClick={printAll}>🖨 {t('Print')} ({bills.length})</button>
            <button onClick={exportBank}>⬇ Bank / UPI list</button>
            <button onClick={payAll} disabled={busy}>💰 {t('Pay all')}</button>
          </div>
        )}
        <Table rows={bills} empty={`${t('No data')} — ${t('Make bills')}`} cols={[
          { key: 'farmer_code', label: t('Code') },
          { key: 'farmer_name', label: t('Name') },
          { key: 'milk_qty', label: t('Litres'), num: true, render: (r) => num(r.milk_qty) },
          { key: 'opening_balance', label: t('Previous balance'), num: true, render: (r) => rs(r.opening_balance) },
          { key: 'milk_amount', label: t('Milk'), num: true, render: (r) => rs(r.milk_amount) },
          { key: 'feed_amount', label: t('Feed'), num: true, render: (r) => rs(r.feed_amount) },
          { key: 'advance_amount', label: t('Advance'), num: true, render: (r) => rs(r.advance_amount) },
          { key: 'closing_balance', label: t('Net payable'), num: true, render: (r) => <b className={r.closing_balance < 0 ? 'danger' : ''}>{rs(r.closing_balance)}</b> },
          { key: 'paid_against', label: t('Paid'), num: true, render: (r) => (r.paid_against ? '✓ ' + rs(r.paid_against) : '') },
          { key: 'x', label: '', render: (r) => (
            <span className="actions">
              <button className="link" onClick={() => printHtml('Bill', billHtml(settings, r), { narrow: true })}>🖨</button>
              {r.phone && <a className="link" target="_blank" rel="noreferrer" href={whatsappLink(r.phone, `${settings?.centre_name}\nBill ${fmtDate(r.period_from)} - ${fmtDate(r.period_to)}\n${r.farmer_code} ${r.farmer_name}\nMilk ${r.milk_qty} L: ${rs(r.milk_amount)}\nFeed: -${rs(r.feed_amount)}\nAdvance: -${rs(r.advance_amount)}\nNet: ${rs(r.closing_balance)}`)}>💬</a>}
              {r.closing_balance > r.paid_against && <button className="link" onClick={() => setModal({ kind: 'payment', bill: r })}>{t('Payment')}</button>}
            </span>
          ) },
        ]} foot={{ farmer_name: t('Total'), milk_qty: num(sum(bills, 'milk_qty')), milk_amount: rs(sum(bills, 'milk_amount')), feed_amount: rs(sum(bills, 'feed_amount')), advance_amount: rs(sum(bills, 'advance_amount')), closing_balance: rs(sum(bills, 'closing_balance')) }} />
        {periods?.length > 0 && (
          <p className="muted">Earlier bills: {periods.map((p) => (
            <button key={p.period_from + p.period_to} className="link" onClick={() => setPeriod({ from: p.period_from, to: p.period_to })}>
              {fmtDate(p.period_from)}–{fmtDate(p.period_to)}
            </button>
          ))}</p>
        )}
      </Card>
      <div className="grid2">
        <Card title={t('Payments')} actions={<button className="primary" onClick={() => setModal({ kind: 'payment' })}>+ {t('Payment')}</button>}>
          <Table rows={payments} cols={[
            { key: 'date', label: t('Date'), render: (r) => fmtDate(r.date) },
            { key: 'farmer_name', label: t('Name'), render: (r) => `${r.farmer_code} · ${r.farmer_name}` },
            { key: 'mode', label: t('Mode') },
            { key: 'amount', label: t('Amount'), num: true, render: (r) => rs(r.amount) },
            { key: 'x', label: '', render: (r) => <button className="link danger" onClick={() => confirm(t('Delete') + '?') && del(`/payments/${r.id}`).then(refresh)}>✕</button> },
          ]} />
        </Card>
        <Card title={t('Advances')} actions={<button className="primary" onClick={() => setModal({ kind: 'advance' })}>+ {t('Advance')}</button>}>
          <Table rows={advances} cols={[
            { key: 'date', label: t('Date'), render: (r) => fmtDate(r.date) },
            { key: 'farmer_name', label: t('Name'), render: (r) => `${r.farmer_code} · ${r.farmer_name}` },
            { key: 'note', label: t('Note') },
            { key: 'amount', label: t('Amount'), num: true, render: (r) => rs(r.amount) },
            { key: 'x', label: '', render: (r) => <button className="link danger" onClick={() => confirm(t('Delete') + '?') && del(`/advances/${r.id}`).then(refresh)}>✕</button> },
          ]} />
        </Card>
      </div>
      {modal && (
        <Modal title={t(modal.kind === 'advance' ? 'Advance' : 'Payment')} onClose={() => setModal(null)}>
          <MoneyForm kind={modal.kind} bill={modal.bill} farmers={farmers} onDone={close} />
        </Modal>
      )}
    </>
  );
}
