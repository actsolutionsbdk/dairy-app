import { fmtDate, rs } from './util.js';
import { translate as t, farmerName } from './i18n.jsx';
import odia400 from './assets/fonts/noto-sans-oriya-oriya-400-normal.woff2';
import odia700 from './assets/fonts/noto-sans-oriya-oriya-700-normal.woff2';

// The print window is a separate page, so it needs the Odia font too.
const fontFace = [[400, odia400], [700, odia700]].map(([w, f]) =>
  `@font-face{font-family:'Noto Sans Oriya';font-weight:${w};src:url('${new URL(f, location.href)}') format('woff2');unicode-range:U+0B00-0B7F,U+0964-0965,U+200B-200D}`).join('');
const shiftName = (s) => t(s === 'M' ? 'Morning' : 'Evening');
const milkName = (m) => t(m === 'cow' ? 'Cow' : 'Buffalo');

// Opens a small printable page (works with 58mm/80mm thermal printers and A4).
export function printHtml(title, body, { narrow = false } = {}) {
  const w = window.open('', '_blank', 'width=420,height=640');
  if (!w) return alert(t('Allow pop-ups to print'));
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>
  <style>${fontFace}
    body{font-family:system-ui,'Noto Sans Oriya',sans-serif;margin:12px;${narrow ? 'width:72mm;font-size:13px;' : 'font-size:13px;'}}
    h1{font-size:16px;margin:0 0 4px} h2{font-size:14px;margin:8px 0 4px}
    table{width:100%;border-collapse:collapse} td,th{padding:3px 4px;border-bottom:1px solid #ddd;text-align:left}
    .num{text-align:right} .muted{color:#555} .total td{font-weight:bold;border-top:2px solid #000}
    .page{page-break-after:always;margin-bottom:24px}
    @media print{button{display:none}}
  </style></head><body>${body}<button onclick="window.print()">${t('Print')}</button></body></html>`);
  w.document.close();
  // Wait for the font, but print anyway if it is slow.
  setTimeout(() => Promise.race([w.document.fonts?.ready, new Promise((ok) => setTimeout(ok, 2000))]).then(() => w.print()), 300);
}

export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function slipText(settings, c) {
  return [
    settings?.centre_name || t('Dairy Centre'),
    `${fmtDate(c.date)} ${shiftName(c.shift)}`,
    `${t('Farmer')}: ${c.farmer_code} ${farmerName(c)}`,
    `${t('Milk')} (${milkName(c.milk_type)}): ${c.qty} L`,
    `${t('Fat')} ${c.fat}  ${t('SNF')} ${c.snf}`,
    `${t('Rate')} ₹${c.rate}/L  ${t('Amount')} ${rs(c.amount)}`,
  ].join('\n');
}

export function printSlip(settings, c) {
  printHtml(t('Milk slip'), `<h1>${esc(settings?.centre_name || t('Dairy Centre'))}</h1>
    <div class="muted">${esc(settings?.centre_address || '')}</div>
    <table>
      <tr><td>${t('Date')}</td><td>${fmtDate(c.date)} ${shiftName(c.shift)}</td></tr>
      <tr><td>${t('Farmer')}</td><td>${esc(c.farmer_code)} · ${esc(farmerName(c))}</td></tr>
      <tr><td>${t('Milk')}</td><td>${milkName(c.milk_type)}</td></tr>
      <tr><td>${t('Litres')}</td><td>${c.qty}</td></tr>
      <tr><td>${t('Fat')} / ${t('SNF')}</td><td>${c.fat} / ${c.snf}</td></tr>
      <tr><td>${t('Rate')}</td><td>₹${c.rate}</td></tr>
      <tr class="total"><td>${t('Amount')}</td><td>${rs(c.amount)}</td></tr>
    </table>`, { narrow: true });
}

export function whatsappLink(phone, text) {
  const p = String(phone || '').replace(/\D/g, '');
  const full = p.length === 10 ? '91' + p : p;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

export function billText(settings, b) {
  return [
    settings?.centre_name || t('Dairy Centre'),
    `${t('Bill')} ${fmtDate(b.period_from)} - ${fmtDate(b.period_to)}`,
    `${b.farmer_code} ${farmerName(b)}`,
    `${t('Milk')} ${b.milk_qty} L: ${rs(b.milk_amount)}`,
    `${t('Feed')}: -${rs(b.feed_amount)}`,
    `${t('Advance')}: -${rs(b.advance_amount)}`,
    `${t('Net payable')}: ${rs(b.closing_balance)}`,
  ].join('\n');
}

export function billHtml(settings, b) {
  return `<div class="page"><h1>${esc(settings?.centre_name || t('Dairy Centre'))}</h1>
    <div class="muted">${esc(settings?.centre_address || '')} ${esc(settings?.centre_phone || '')}</div>
    <h2>${t('Milk bill')} ${fmtDate(b.period_from)} – ${fmtDate(b.period_to)}</h2>
    <div>${t('Farmer')}: <b>${esc(b.farmer_code)} · ${esc(farmerName(b))}</b> ${esc(b.village || '')}</div>
    <table>
      <tr><td>${t('Previous balance')}</td><td class="num">${rs(b.opening_balance)}</td></tr>
      <tr><td>${t('Milk')} ${b.milk_qty} L</td><td class="num">+ ${rs(b.milk_amount)}</td></tr>
      <tr><td>${t('Cattle feed')}</td><td class="num">− ${rs(b.feed_amount)}</td></tr>
      <tr><td>${t('Advance')}</td><td class="num">− ${rs(b.advance_amount)}</td></tr>
      <tr><td>${t('Paid in period')}</td><td class="num">− ${rs(b.paid_in_period)}</td></tr>
      <tr class="total"><td>${t('Net payable')}</td><td class="num">${rs(b.closing_balance)}</td></tr>
    </table>
    ${b.bank_account ? `<div class="muted">${t('Bank')}: ${esc(b.bank_account)} ${esc(b.ifsc || '')}</div>` : ''}
    ${b.upi ? `<div class="muted">UPI: ${esc(b.upi)}</div>` : ''}
    <p style="margin-top:30px">${t('Signature')}: ____________</p></div>`;
}
