import { useState } from 'react';
import { downloadUrl } from '../api.js';
import { useT } from '../i18n.jsx';
import { Card, Field, Input, Select, Table, useLoad, sum } from '../ui.jsx';
import { rs, num, today, addDays, fmtDate } from '../util.js';
import { printHtml, esc } from '../print.js';

const tableHtml = (cols, rows) => `<table><tr>${cols.map((c) => `<th class="${c.num ? 'num' : ''}">${c.label}</th>`).join('')}</tr>
  ${rows.map((r) => `<tr>${cols.map((c) => `<td class="${c.num ? 'num' : ''}">${esc(c.text ? c.text(r) : r[c.key])}</td>`).join('')}</tr>`).join('')}</table>`;

export default function Reports({ isOwner }) {
  const { t } = useT();
  const [kind, setKind] = useState('period');
  const [date, setDate] = useState(today());
  const [shift, setShift] = useState('');
  const [from, setFrom] = useState(addDays(today(), -9));
  const [to, setTo] = useState(today());
  const [settings] = useLoad('/settings');
  const path = kind === 'daily' ? `/reports/daily?date=${date}${shift ? '&shift=' + shift : ''}` : kind === 'farmers' ? `/reports/farmers?from=${from}&to=${to}` : `/reports/summary?from=${from}&to=${to}`;
  const [data] = useLoad(kind === 'period' ? null : path);

  const dailyCols = [
    { key: 'code', label: t('Code') }, { key: 'name', label: t('Name') },
    { key: 'shift', label: t('Shift') }, { key: 'milk_type', label: t('Milk type') },
    { key: 'qty', label: t('Litres'), num: true }, { key: 'fat', label: t('Fat'), num: true }, { key: 'snf', label: t('SNF'), num: true },
    { key: 'rate', label: t('Rate'), num: true }, { key: 'amount', label: t('Amount'), num: true, render: (r) => rs(r.amount), text: (r) => rs(r.amount) },
  ];
  const farmerCols = [
    { key: 'code', label: t('Code') }, { key: 'name', label: t('Name') }, { key: 'days', label: t('days'), num: true },
    { key: 'qty', label: t('Litres'), num: true, render: (r) => num(r.qty), text: (r) => num(r.qty) },
    { key: 'avg_fat', label: t('Avg fat'), num: true }, { key: 'avg_snf', label: t('Avg SNF'), num: true },
    { key: 'milk_amount', label: t('Milk'), num: true, render: (r) => rs(r.milk_amount), text: (r) => rs(r.milk_amount) },
    { key: 'feed_amount', label: t('Feed'), num: true, render: (r) => rs(r.feed_amount), text: (r) => rs(r.feed_amount) },
    { key: 'advance_amount', label: t('Advance'), num: true, render: (r) => rs(r.advance_amount), text: (r) => rs(r.advance_amount) },
    { key: 'paid', label: t('Paid'), num: true, render: (r) => rs(r.paid), text: (r) => rs(r.paid) },
  ];
  const cols = kind === 'daily' ? dailyCols : farmerCols;
  const title = kind === 'daily' ? `${t('Daily sheet')} ${date}` : `${t('Farmer-wise')} ${from} – ${to}`;

  return (
    <Card title={t('Reports')}>
      <div className="row">
        <Field label=""><Select value={kind} onChange={setKind} options={[['period', t('10-day farmer report')], ['farmers', t('Farmer-wise')], ['daily', t('Daily sheet')], ...(isOwner ? [['summary', t('Profit & loss')]] : [])]} /></Field>
        {kind === 'period' ? null : kind === 'daily' ? (
          <>
            <Field label={t('Date')}><Input type="date" value={date} onChange={setDate} /></Field>
            <Field label={t('Shift')}><Select value={shift} onChange={setShift} options={[['', t('Both')], ['M', t('Morning')], ['E', t('Evening')]]} /></Field>
          </>
        ) : (
          <>
            <Field label={t('From')}><Input type="date" value={from} onChange={setFrom} /></Field>
            <Field label={t('To')}><Input type="date" value={to} onChange={setTo} /></Field>
          </>
        )}
      </div>
      {kind === 'period' && <PeriodReport settings={settings} />}
      {kind !== 'summary' && kind !== 'period' && Array.isArray(data) && (
        <>
          <div className="row">
            <a className="btn" href={downloadUrl(path + '&format=csv')}>⬇ {t('Download Excel (CSV)')}</a>
            <button onClick={() => printHtml(title, `<h1>${esc(settings?.centre_name)}</h1><h2>${title}</h2>${tableHtml(cols, data)}
              <p><b>${t('Total')}: ${num(sum(data, 'qty'))} L · ${rs(sum(data, kind === 'daily' ? 'amount' : 'milk_amount'))}</b></p>`)}>🖨 {t('Print')}</button>
          </div>
          <Table rows={data} cols={cols} foot={{ name: t('Total'), qty: num(sum(data, 'qty')), amount: rs(sum(data, 'amount')), milk_amount: rs(sum(data, 'milk_amount')), feed_amount: rs(sum(data, 'feed_amount')), advance_amount: rs(sum(data, 'advance_amount')), paid: rs(sum(data, 'paid')) }} />
        </>
      )}
      {kind === 'summary' && data && !Array.isArray(data) && data.collected && (
        <>
          <div className="tiles">
            <div className="tile"><span>{t('Milk collected')}</span><b>{num(data.collected.qty)} L</b></div>
            <div className="tile"><span>{t('Milk sold')}</span><b>{num(data.sold.qty)} L</b></div>
            <div className="tile"><span>{t('Milk not sold')}</span><b className={Math.abs(data.milk_gap_qty) > 0.02 * data.collected.qty ? 'danger' : ''}>{num(data.milk_gap_qty)} L</b></div>
            <div className="tile"><span>{t('Profit')}</span><b className={data.profit < 0 ? 'danger' : 'good'}>{rs(data.profit)}</b></div>
          </div>
          <Table rows={[
            { k: t('Milk sold'), v: data.sold.amount }, { k: t('Feed sales'), v: data.feed_sales },
            { k: t('Paid to farmers (milk)'), v: -data.collected.amount }, { k: t('Feed purchases'), v: -data.feed_purchases },
            { k: t('Expenses'), v: -data.expenses }, { k: t('Cattle costs'), v: -data.cattle_costs },
          ]} cols={[{ key: 'k', label: '' }, { key: 'v', label: t('Amount'), num: true, render: (r) => <span className={r.v < 0 ? 'danger' : ''}>{rs(r.v)}</span> }]}
            foot={{ k: t('Profit'), v: rs(data.profit) }} />
          <p className="muted">Milk money still to receive from buyers: {rs(data.sold.amount - data.sold.received)}</p>
        </>
      )}
    </Card>
  );
}

// 10-day register: every farmer with milk amount for each day, totals, feed/advance and net amount.
function PeriodReport({ settings }) {
  const { t } = useT();
  const now = today();
  const [month, setMonth] = useState(now.slice(0, 7));
  const [part, setPart] = useState(+now.slice(8) <= 10 ? 1 : +now.slice(8) <= 20 ? 2 : 3);
  const [show, setShow] = useState('amount');
  const [y, m] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const from = `${month}-${String(part * 10 - 9).padStart(2, '0')}`;
  const to = `${month}-${part === 3 ? lastDay : String(part * 10).padStart(2, '0')}`;
  const path = `/reports/period?from=${from}&to=${to}`;
  const [data] = useLoad(month ? path : null);
  const rows = data?.rows?.filter((r) => r.qty || r.feed_amount || r.advance_amount);
  const dates = data?.dates || [];
  const cell = (r, d) => { const v = r.days[d]; return v ? (show === 'amount' ? num(v.amount) : num(v.qty)) : ''; };
  const dayTotal = (d) => sum((rows || []).map((r) => r.days[d] || {}), show === 'amount' ? 'amount' : 'qty');
  const cols = [
    { key: 'code', label: t('Code') }, { key: 'name', label: t('Name') },
    ...dates.map((d) => ({ key: d, label: d.slice(8), num: true, render: (r) => cell(r, d), text: (r) => cell(r, d) })),
    { key: 'qty', label: t('Litres'), num: true, render: (r) => num(r.qty), text: (r) => num(r.qty) },
    { key: 'avg_fat', label: t('Avg fat'), num: true }, { key: 'avg_snf', label: t('Avg SNF'), num: true },
    { key: 'milk_amount', label: t('Milk'), num: true, render: (r) => rs(r.milk_amount), text: (r) => rs(r.milk_amount) },
    { key: 'feed_amount', label: t('Feed'), num: true, render: (r) => (r.feed_amount ? rs(r.feed_amount) : ''), text: (r) => (r.feed_amount ? rs(r.feed_amount) : '') },
    { key: 'advance_amount', label: t('Advance'), num: true, render: (r) => (r.advance_amount ? rs(r.advance_amount) : ''), text: (r) => (r.advance_amount ? rs(r.advance_amount) : '') },
    { key: 'net', label: t('Net amount'), num: true, render: (r) => <b className={r.net < 0 ? 'danger' : ''}>{rs(r.net)}</b>, text: (r) => rs(r.net) },
  ];
  const foot = {
    name: t('Total'), qty: num(sum(rows, 'qty')), milk_amount: rs(sum(rows, 'milk_amount')), feed_amount: rs(sum(rows, 'feed_amount')),
    advance_amount: rs(sum(rows, 'advance_amount')), net: rs(sum(rows, 'net')),
    ...Object.fromEntries(dates.map((d) => [d, num(dayTotal(d))])),
  };
  const title = `${t('10-day farmer report')} ${fmtDate(from)} – ${fmtDate(to)}`;
  const print = () => printHtml(title, `<style>@page{size:A4 landscape;margin:8mm} td,th{font-size:11px;padding:2px 3px}</style>
    <h1>${esc(settings?.centre_name)}</h1><h2>${esc(title)} (${show === 'amount' ? '₹ per day' : 'litres per day'})</h2>
    ${tableHtml(cols, rows)}
    <table><tr class="total"><td>${t('Total')}: ${num(sum(rows, 'qty'))} L</td><td class="num">${t('Milk')} ${rs(sum(rows, 'milk_amount'))}</td>
    <td class="num">${t('Feed')} ${rs(sum(rows, 'feed_amount'))}</td><td class="num">${t('Advance')} ${rs(sum(rows, 'advance_amount'))}</td>
    <td class="num">${t('Net amount')} ${rs(sum(rows, 'net'))}</td></tr></table>`);
  return (
    <>
      <div className="row">
        <Field label={t('Month')}><Input type="month" value={month} onChange={setMonth} /></Field>
        <Field label={t('Days')}>
          <div className="seg">
            {[[1, '1–10'], [2, '11–20'], [3, `21–${lastDay || ''}`]].map(([k, l]) => (
              <button key={k} className={part === k ? 'on' : ''} onClick={() => setPart(k)}>{l}</button>
            ))}
          </div>
        </Field>
        <Field label={t('Show per day')}>
          <div className="seg">
            {[['amount', '₹ ' + t('Amount')], ['qty', t('Litres')]].map(([k, l]) => (
              <button key={k} className={show === k ? 'on' : ''} onClick={() => setShow(k)}>{l}</button>
            ))}
          </div>
        </Field>
      </div>
      {rows && (
        <>
          <div className="tiles">
            <div className="tile"><span>{t('Farmers')}</span><b>{rows.filter((r) => r.qty).length}</b></div>
            <div className="tile"><span>{t('Litres')}</span><b>{num(sum(rows, 'qty'))} L</b></div>
            <div className="tile"><span>{t('Milk')}</span><b>{rs(sum(rows, 'milk_amount'))}</b></div>
            <div className="tile"><span>{t('Net amount')}</span><b>{rs(sum(rows, 'net'))}</b></div>
          </div>
          <div className="row">
            <a className="btn" href={downloadUrl(path + '&format=csv')}>⬇ {t('Download Excel (CSV)')}</a>
            <button onClick={print}>🖨 {t('Print')}</button>
          </div>
          <div className="period-table"><Table rows={rows} cols={cols} foot={foot} /></div>
          <p className="muted">{t('Net amount = milk − feed − advance in these days. Previous balance is not included; see Payments for the bill.')}</p>
        </>
      )}
    </>
  );
}
