import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { downloadUrl } from '../api.js';
import { useT, nameMatches } from '../i18n.jsx';
import { Card, Field, Input, Table, useLoad, sum } from '../ui.jsx';
import { rs, num, today, addDays, fmtDate, weekday, shortDate } from '../util.js';
import { printHtml, esc } from '../print.js';
import { downloadPdf } from '../pdf.js';

const tableHtml = (cols, rows) => `<table><tr>${cols.map((c) => `<th class="${c.num ? 'num' : ''}">${esc(c.head ?? c.label)}</th>`).join('')}</tr>
  ${rows.map((r) => `<tr>${cols.map((c) => `<td class="${c.num ? 'num' : ''}">${esc(c.text ? c.text(r) : r[c.key])}</td>`).join('')}</tr>`).join('')}</table>`;

const pad = (n) => String(n).padStart(2, '0');
const lastDayOf = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };

// The 10-day period (1-10, 11-20, 21-end) that contains a date.
function tenDay(date) {
  const ym = date.slice(0, 7);
  const d = +date.slice(8);
  const part = d <= 10 ? 1 : d <= 20 ? 2 : 3;
  return { part, from: `${ym}-${pad(part * 10 - 9)}`, to: `${ym}-${part === 3 ? lastDayOf(ym) : pad(part * 10)}` };
}
const monthOf = (date) => ({ from: date.slice(0, 7) + '-01', to: date.slice(0, 7) + '-' + lastDayOf(date.slice(0, 7)) });

const TABS = [
  ['period', '🗓️', '10-day farmer report', 'Milk amount per day for each farmer'],
  ['farmers', '👨‍🌾', 'Farmer-wise', 'Totals for each farmer in any period'],
  ['daily', '🥛', 'Daily sheet', 'All milk entries of one day'],
  ['summary', '💹', 'Profit & loss', 'Income, costs and profit', 'owner'],
];

export default function Reports({ isOwner }) {
  const { t } = useT();
  const [params] = useSearchParams(); // e.g. ?kind=daily&date=2026-12-18 from the dashboard chart
  const [kind, setKindState] = useState(() => params.get('kind') || localStorage.getItem('dairy.report') || 'period');
  const setKind = (k) => { setKindState(k); localStorage.setItem('dairy.report', k); };
  const [settings] = useLoad('/settings');
  const tabs = TABS.filter((x) => !x[4] || isOwner);
  const current = tabs.find((x) => x[0] === kind) ? kind : 'period';

  return (
    <>
      <div className="report-tabs">
        {tabs.map(([k, icon, label, desc]) => (
          <button key={k} className={current === k ? 'on' : ''} onClick={() => setKind(k)}>
            <span className="ri">{icon}</span>
            <span><b>{t(label)}</b><small>{t(desc)}</small></span>
          </button>
        ))}
      </div>
      {current === 'period' && <PeriodReport settings={settings} />}
      {current === 'farmers' && <FarmerReport settings={settings} />}
      {current === 'daily' && <DailyReport settings={settings} startDate={params.get('date')} />}
      {current === 'summary' && <SummaryReport settings={settings} />}
    </>
  );
}

// ---------- small shared pieces ----------
function Stepper({ label, onPrev, onNext, nextDisabled }) {
  const { t } = useT();
  return (
    <div className="stepper">
      <button onClick={onPrev} aria-label={t('Previous')}>◀</button>
      <b>{label}</b>
      <button onClick={onNext} disabled={nextDisabled} aria-label={t('Next')}>▶</button>
    </div>
  );
}

function Chips({ value, options, onChange }) {
  return (
    <div className="chips">
      {options.map(([k, l]) => <button key={k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{l}</button>)}
    </div>
  );
}

function Search({ value, onChange }) {
  const { t } = useT();
  return (
    <label className="search">
      <span>🔍</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={t('Search farmer: code / name')} />
      {value && <button className="link" onClick={() => onChange('')}>✕</button>}
    </label>
  );
}

const matchFarmer = (q) => (r) => {
  if (!q) return true;
  const s = q.trim().toLowerCase();
  return String(r.code).startsWith(s) || nameMatches(r, s);
};

function Toolbar({ csv, onPrint, onPdf, children }) {
  const { t } = useT();
  return (
    <div className="report-toolbar">
      <div className="grow">{children}</div>
      {csv && <a className="btn" href={csv}>📥 {t('Excel')}</a>}
      {onPdf && <button className="btn pdf" onClick={onPdf}>📄 PDF</button>}
      {onPrint && <button className="primary" onClick={onPrint}>🖨 {t('Print')}</button>}
    </div>
  );
}

function Tiles({ items }) {
  return (
    <div className="tiles report-tiles">
      {items.map(([label, value, color, sub]) => (
        <div key={label} className={'tile ' + (color || '')}><span>{label}</span><b>{value}</b>{sub && <small>{sub}</small>}</div>
      ))}
    </div>
  );
}

function Empty({ text }) {
  return <div className="empty">📭 <p>{text}</p></div>;
}

// Range picker for farmer-wise and profit reports: quick choices plus custom dates.
function useRange() {
  const now = today();
  const [mode, setMode] = useState('ten');
  const [custom, setCustom] = useState({ from: addDays(now, -9), to: now });
  const prevTen = tenDay(addDays(tenDay(now).from, -1));
  const prevMonth = monthOf(addDays(monthOf(now).from, -1));
  const range = mode === 'ten' ? tenDay(now) : mode === 'lastten' ? prevTen : mode === 'month' ? monthOf(now)
    : mode === 'lastmonth' ? prevMonth : custom;
  return { mode, setMode, range, custom, setCustom };
}

function RangePicker({ r }) {
  const { t } = useT();
  return (
    <>
      <Chips value={r.mode} onChange={r.setMode} options={[
        ['ten', t('This 10 days')], ['lastten', t('Last 10 days')], ['month', t('This month')], ['lastmonth', t('Last month')], ['custom', t('Choose dates')],
      ]} />
      {r.mode === 'custom' ? (
        <div className="row">
          <Field label={t('From')}><Input type="date" value={r.custom.from} onChange={(v) => r.setCustom({ ...r.custom, from: v })} /></Field>
          <Field label={t('To')}><Input type="date" value={r.custom.to} onChange={(v) => r.setCustom({ ...r.custom, to: v })} /></Field>
        </div>
      ) : <p className="range-label">📅 {fmtDate(r.range.from)} → {fmtDate(r.range.to)}</p>}
    </>
  );
}

// ---------- 10-day register ----------
function PeriodReport({ settings }) {
  const { t, who } = useT();
  const now = today();
  const [anchor, setAnchor] = useState(now);
  const [show, setShow] = useState('amount');
  const [q, setQ] = useState('');
  const { from, to } = tenDay(anchor);
  const path = `/reports/period?from=${from}&to=${to}`;
  const [data, , error] = useLoad(path);
  const all = data?.rows?.filter((r) => r.qty || r.feed_amount || r.advance_amount);
  const rows = all?.filter(matchFarmer(q));
  const dates = data && data.from === from ? data.dates : [];
  const isCurrent = from === tenDay(now).from;
  const cell = (r, d) => { const v = r.days[d]; return v ? (show === 'amount' ? num(v.amount, 0) : num(v.qty)) : ''; };
  const dayTotal = (d) => sum((rows || []).map((r) => r.days[d] || {}), show === 'amount' ? 'amount' : 'qty');
  const mkCols = (t, who) => [
    { key: 'code', label: t('Code') },
    { key: 'name', label: t('Name'), render: (r) => <span className="who">{who(r)}{r.village && <small>{r.village}</small>}</span>, text: who },
    ...dates.map((d) => ({
      key: d, head: `${d.slice(8)} ${weekday(d, t)}`, label: <span className="dayhead">{d.slice(8)}<small>{weekday(d, t)}</small></span>, num: true,
      render: (r) => cell(r, d) || <span className="nil">–</span>, text: (r) => cell(r, d),
    })),
    { key: 'qty', label: t('Litres'), num: true, render: (r) => <b>{num(r.qty)}</b>, text: (r) => num(r.qty) },
    { key: 'avg_fat', label: t('Fat'), num: true }, { key: 'avg_snf', label: t('SNF'), num: true },
    { key: 'milk_amount', label: t('Milk'), num: true, render: (r) => rs(r.milk_amount), text: (r) => rs(r.milk_amount) },
    { key: 'net', label: t('Net amount'), num: true, render: (r) => <span className={'net' + (r.net < 0 ? ' neg' : '')}>{rs(r.net)}</span>, text: (r) => rs(r.net) },
  ];
  const cols = mkCols(t, who);
  const pdfCols = mkCols((x) => x, (x) => x.name); // PDF fonts have no Odia letters
  const foot = {
    name: `${t('Total')} (${rows?.length || 0})`, qty: num(sum(rows, 'qty')), milk_amount: rs(sum(rows, 'milk_amount')), net: rs(sum(rows, 'net')),
    ...Object.fromEntries(dates.map((d) => [d, num(dayTotal(d), show === 'amount' ? 0 : 2)])),
  };
  const periodLabel = `${shortDate(from, t)} – ${shortDate(to, t)} ${from.slice(0, 4)}`;
  const title = `${t('10-day farmer report')} ${fmtDate(from)} – ${fmtDate(to)}`;
  const print = () => printHtml(title, `<style>@page{size:A4 landscape;margin:8mm} td,th{font-size:11px;padding:2px 3px}</style>
    <h1>${esc(settings?.centre_name)}</h1><h2>${esc(title)} (${t(show === 'amount' ? '₹ per day' : 'litres per day')})</h2>
    ${tableHtml(cols, rows || [])}
    <table><tr class="total"><td>${t('Total')}: ${num(sum(rows, 'qty'))} L</td><td class="num">${t('Milk')} ${rs(sum(rows, 'milk_amount'))}</td>
    <td class="num">${t('Net amount')} ${rs(sum(rows, 'net'))}</td></tr></table>`);

  return (
    <Card>
      <div className="period-head">
        <Stepper label={periodLabel} onPrev={() => setAnchor(addDays(from, -1))} onNext={() => setAnchor(addDays(to, 1))} nextDisabled={isCurrent} />
        {!isCurrent && <button className="link" onClick={() => setAnchor(now)}>{t('Back to current period')}</button>}
        <span className="grow" />
        <Chips value={show} onChange={setShow} options={[['amount', '₹ ' + t('Amount')], ['qty', '🥛 ' + t('Litres')]]} />
      </div>
      {error && <p className="danger">{t(error)}</p>}
      {all && (
        <>
          <Tiles items={[
            [t('Farmers'), all.filter((r) => r.qty).length, 'c-blue'],
            [t('Milk'), `${num(sum(all, 'qty'))} L`, 'c-teal', `${t('Avg per day')} ${num(sum(all, 'qty') / (dates.length || 1))} L`],
            [t('Milk amount'), rs(sum(all, 'milk_amount')), 'c-amber'],
            [t('Net amount'), rs(sum(all, 'net')), 'c-green'],
          ]} />
          <Toolbar csv={downloadUrl(path + '&format=csv')} onPrint={print} onPdf={() => downloadPdf({ file: `10-day-report-${from}-to-${to}`, centre: settings?.centre_name,
            title: `10-day farmer report ${fmtDate(from)} - ${fmtDate(to)} (${show === 'amount' ? 'Rs per day' : 'litres per day'})`, cols: pdfCols, rows, landscape: true,
            foot: { ...foot, name: `Total (${rows.length})` },
            summary: [['Farmers', all.filter((r) => r.qty).length], ['Milk', num(sum(all, 'qty')) + ' L'], ['Milk amount', rs(sum(all, 'milk_amount'))], ['Net amount', rs(sum(all, 'net'))]] })}><Search value={q} onChange={setQ} /></Toolbar>
          {rows.length ? (
            <div className="report-table period"><Table rows={rows} cols={cols} foot={foot} /></div>
          ) : <Empty text={q ? t('No farmer found') : t('No milk entered in these days')} />}
          <p className="muted note">ℹ️ {t('Net amount = milk − feed − advance in these days. Previous balance is not included; see Payments for the bill.')}</p>
        </>
      )}
    </Card>
  );
}

// ---------- farmer-wise totals ----------
function FarmerReport({ settings }) {
  const { t, who } = useT();
  const r = useRange();
  const [q, setQ] = useState('');
  const path = `/reports/farmers?from=${r.range.from}&to=${r.range.to}`;
  const [data] = useLoad(path);
  const all = Array.isArray(data) ? data : null;
  const rows = all?.filter(matchFarmer(q));
  const money = (k) => ({ key: k, num: true, render: (x) => (x[k] ? rs(x[k]) : <span className="nil">–</span>), text: (x) => (x[k] ? rs(x[k]) : '') });
  const mkCols = (t, who) => [
    { key: 'code', label: t('Code') },
    { key: 'name', label: t('Name'), render: (x) => <span className="who">{who(x)}{x.village && <small>{x.village}</small>}</span>, text: who },
    { key: 'days', label: t('days'), num: true },
    { key: 'qty', label: t('Litres'), num: true, render: (x) => <b>{num(x.qty)}</b>, text: (x) => num(x.qty) },
    { key: 'avg_fat', label: t('Avg fat'), num: true }, { key: 'avg_snf', label: t('Avg SNF'), num: true },
    { ...money('milk_amount'), label: t('Milk') }, { ...money('feed_amount'), label: t('Feed') },
    { ...money('advance_amount'), label: t('Advance') }, { ...money('paid'), label: t('Paid') },
  ];
  const cols = mkCols(t, who);
  const pdfCols = mkCols((x) => x, (x) => x.name); // PDF fonts have no Odia letters
  const title = `${t('Farmer-wise')} ${fmtDate(r.range.from)} – ${fmtDate(r.range.to)}`;
  return (
    <Card>
      <RangePicker r={r} />
      {all && (
        <>
          <Tiles items={[
            [t('Farmers supplied'), all.filter((x) => x.qty).length, 'c-blue'],
            [t('Milk'), `${num(sum(all, 'qty'))} L`, 'c-teal'],
            [t('Milk amount'), rs(sum(all, 'milk_amount')), 'c-amber'],
            [t('Paid'), rs(sum(all, 'paid')), 'c-green'],
          ]} />
          <Toolbar csv={downloadUrl(path + '&format=csv')} onPrint={() => printHtml(title, `<h1>${esc(settings?.centre_name)}</h1><h2>${title}</h2>${tableHtml(cols, rows)}
              <p><b>${t('Total')}: ${num(sum(rows, 'qty'))} L · ${rs(sum(rows, 'milk_amount'))}</b></p>`)}
            onPdf={() => downloadPdf({ file: `farmer-wise-${r.range.from}-to-${r.range.to}`, centre: settings?.centre_name, title: `Farmer-wise ${fmtDate(r.range.from)} - ${fmtDate(r.range.to)}`,
              cols: pdfCols, rows, foot: { name: `Total (${rows.length})`, qty: num(sum(rows, 'qty')), milk_amount: rs(sum(rows, 'milk_amount')), feed_amount: rs(sum(rows, 'feed_amount')), advance_amount: rs(sum(rows, 'advance_amount')), paid: rs(sum(rows, 'paid')) } })}>
            <Search value={q} onChange={setQ} />
          </Toolbar>
          {rows.length ? (
            <div className="report-table"><Table rows={rows} cols={cols} foot={{ name: `${t('Total')} (${rows.length})`, qty: num(sum(rows, 'qty')),
              milk_amount: rs(sum(rows, 'milk_amount')), feed_amount: rs(sum(rows, 'feed_amount')), advance_amount: rs(sum(rows, 'advance_amount')), paid: rs(sum(rows, 'paid')) }} /></div>
          ) : <Empty text={t('No farmer found')} />}
        </>
      )}
    </Card>
  );
}

// ---------- one day's entries ----------
function DailyReport({ settings, startDate }) {
  const { t, who } = useT();
  const now = today();
  const [date, setDate] = useState(/^\d{4}-\d{2}-\d{2}$/.test(startDate || '') ? startDate : now);
  const [shift, setShift] = useState('');
  const [q, setQ] = useState('');
  const path = `/reports/daily?date=${date}${shift ? '&shift=' + shift : ''}`;
  const [data] = useLoad(path);
  const all = Array.isArray(data) ? data : null;
  const rows = all?.filter(matchFarmer(q));
  const mkCols = (t, who) => [
    { key: 'code', label: t('Code') }, { key: 'name', label: t('Name'), render: who, text: who },
    { key: 'shift', label: t('Shift'), render: (x) => (x.shift === 'M' ? '🌅 ' + t('Morning') : '🌇 ' + t('Evening')), text: (x) => (x.shift === 'M' ? t('Morning') : t('Evening')) },
    { key: 'qty', label: t('Litres'), num: true, render: (x) => <b>{num(x.qty)}</b>, text: (x) => num(x.qty) },
    { key: 'fat', label: t('Fat'), num: true }, { key: 'snf', label: t('SNF'), num: true },
    { key: 'rate', label: t('Rate'), num: true },
    { key: 'amount', label: t('Amount'), num: true, render: (x) => rs(x.amount), text: (x) => rs(x.amount) },
  ];
  const cols = mkCols(t, who);
  const pdfCols = mkCols((x) => x, (x) => x.name); // PDF fonts have no Odia letters
  const byShift = (s) => (all || []).filter((x) => x.shift === s);
  const title = `${t('Daily sheet')} ${fmtDate(date)}`;
  return (
    <Card>
      <div className="period-head">
        <Stepper label={`${weekday(date, t)}, ${shortDate(date, t)} ${date.slice(0, 4)}`} onPrev={() => setDate(addDays(date, -1))}
          onNext={() => setDate(addDays(date, 1))} nextDisabled={date >= now} />
        <Input type="date" value={date} onChange={(v) => v && setDate(v)} max={now} />
        {date !== now && <button className="link" onClick={() => setDate(now)}>{t('Today')}</button>}
        <span className="grow" />
        <Chips value={shift} onChange={setShift} options={[['', t('Both')], ['M', '🌅 ' + t('Morning')], ['E', '🌇 ' + t('Evening')]]} />
      </div>
      {all && (
        <>
          <Tiles items={[
            [t('Entries'), all.length, 'c-blue'],
            ['🌅 ' + t('Morning'), `${num(sum(byShift('M'), 'qty'))} L`, 'c-teal', rs(sum(byShift('M'), 'amount'))],
            ['🌇 ' + t('Evening'), `${num(sum(byShift('E'), 'qty'))} L`, 'c-amber', rs(sum(byShift('E'), 'amount'))],
            [t('Total'), `${num(sum(all, 'qty'))} L`, 'c-green', rs(sum(all, 'amount'))],
          ]} />
          <Toolbar csv={downloadUrl(path + '&format=csv')} onPrint={() => printHtml(title, `<h1>${esc(settings?.centre_name)}</h1><h2>${title}</h2>${tableHtml(cols, rows)}
              <p><b>${t('Total')}: ${num(sum(rows, 'qty'))} L · ${rs(sum(rows, 'amount'))}</b></p>`)}
            onPdf={() => downloadPdf({ file: `daily-sheet-${date}${shift ? '-' + shift : ''}`, centre: settings?.centre_name, title: `Daily sheet ${fmtDate(date)}${shift ? (shift === 'M' ? ' - Morning' : ' - Evening') : ''}`,
              cols: pdfCols, rows, foot: { name: `Total (${rows.length})`, qty: num(sum(rows, 'qty')), amount: rs(sum(rows, 'amount')) } })}>
            <Search value={q} onChange={setQ} />
          </Toolbar>
          {rows.length ? (
            <div className="report-table"><Table rows={rows} cols={cols} foot={{ name: `${t('Total')} (${rows.length})`, qty: num(sum(rows, 'qty')), amount: rs(sum(rows, 'amount')) }} /></div>
          ) : <Empty text={q ? t('No farmer found') : t('No milk entered on this day')} />}
        </>
      )}
    </Card>
  );
}

// ---------- profit & loss ----------
function SummaryReport({ settings }) {
  const { t } = useT();
  const r = useRange();
  const [data] = useLoad(`/reports/summary?from=${r.range.from}&to=${r.range.to}`);
  const lines = data?.collected ? [
    ['🥛', t('Milk sold'), data.sold.amount], ['🌾', t('Feed sales'), data.feed_sales],
    ['👨‍🌾', t('Paid to farmers (milk)'), -data.collected.amount], ['📦', t('Feed purchases'), -data.feed_purchases],
    ['🧾', t('Expenses'), -data.expenses], ['🐄', t('Cattle costs'), -data.cattle_costs],
  ] : [];
  const biggest = Math.max(1, ...lines.map((l) => Math.abs(l[2])));
  return (
    <Card>
      <RangePicker r={r} />
      {data?.collected && (
        <>
          <Tiles items={[
            [t('Milk collected'), `${num(data.collected.qty)} L`, 'c-blue'],
            [t('Milk sold'), `${num(data.sold.qty)} L`, 'c-teal'],
            [t('Milk not sold'), `${num(data.milk_gap_qty)} L`, Math.abs(data.milk_gap_qty) > 0.02 * data.collected.qty ? 'c-red' : 'c-amber'],
            [t('Profit'), rs(data.profit), data.profit < 0 ? 'c-red' : 'c-green'],
          ]} />
          <div className="pl">
            {lines.map(([icon, label, v]) => (
              <div key={label} className="pl-row">
                <span className="pl-label">{icon} {label}</span>
                <span className="pl-bar"><i className={v < 0 ? 'neg' : 'pos'} style={{ width: (Math.abs(v) / biggest) * 100 + '%' }} /></span>
                <b className={v < 0 ? 'danger' : v > 0 ? 'good' : 'muted'}>{v < 0 ? '−' : v > 0 ? '+' : ''}{rs(Math.abs(v))}</b>
              </div>
            ))}
            <div className="pl-row total">
              <span className="pl-label">💰 {t('Profit')}</span><span />
              <b className={data.profit < 0 ? 'danger' : 'good'}>{rs(data.profit)}</b>
            </div>
          </div>
          <p className="muted note">ℹ️ {t('Milk money still to receive from buyers')}: <b>{rs(data.sold.amount - data.sold.received)}</b></p>
          <div className="report-toolbar"><span className="grow" />
            <button className="btn pdf" onClick={() => downloadPdf({ file: `profit-loss-${r.range.from}-to-${r.range.to}`, centre: settings?.centre_name,
              title: `Profit & loss ${fmtDate(r.range.from)} - ${fmtDate(r.range.to)}`,
              summary: [['Milk collected', num(data.collected.qty) + ' L'], ['Milk sold', num(data.sold.qty) + ' L'], ['Milk not sold', num(data.milk_gap_qty) + ' L']],
              cols: [{ key: 'k', label: 'Item' }, { key: 'v', label: 'Amount', num: true }],
              rows: [['Milk sold', data.sold.amount], ['Feed sales', data.feed_sales], ['Paid to farmers (milk)', -data.collected.amount],
                ['Feed purchases', -data.feed_purchases], ['Expenses', -data.expenses], ['Cattle costs', -data.cattle_costs]].map(([k, v]) => ({ k, v: (v < 0 ? '-' : '') + rs(Math.abs(v)) })),
              foot: { k: 'Profit', v: rs(data.profit) } })}>📄 PDF</button>
          </div>
        </>
      )}
    </Card>
  );
}
