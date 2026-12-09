import { fmtDate, rs } from './util.js';

// Opens a small printable page (works with 58mm/80mm thermal printers and A4).
export function printHtml(title, body, { narrow = false } = {}) {
  const w = window.open('', '_blank', 'width=420,height=640');
  if (!w) return alert('Allow pop-ups to print');
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>
  <style>
    body{font-family:system-ui,sans-serif;margin:12px;${narrow ? 'width:72mm;font-size:13px;' : 'font-size:13px;'}}
    h1{font-size:16px;margin:0 0 4px} h2{font-size:14px;margin:8px 0 4px}
    table{width:100%;border-collapse:collapse} td,th{padding:3px 4px;border-bottom:1px solid #ddd;text-align:left}
    .num{text-align:right} .muted{color:#555} .total td{font-weight:bold;border-top:2px solid #000}
    .page{page-break-after:always;margin-bottom:24px}
    @media print{button{display:none}}
  </style></head><body>${body}<button onclick="window.print()">Print</button></body></html>`);
  w.document.close();
  setTimeout(() => w.print(), 300);
}

export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function slipText(settings, c) {
  return [
    settings?.centre_name || 'Dairy Centre',
    `${fmtDate(c.date)} ${c.shift === 'M' ? 'Morning' : 'Evening'}`,
    `Farmer: ${c.farmer_code} ${c.farmer_name}`,
    `${c.milk_type === 'cow' ? 'Cow' : 'Buffalo'} milk: ${c.qty} L`,
    `Fat ${c.fat}  SNF ${c.snf}`,
    `Rate ₹${c.rate}/L  Amount ${rs(c.amount)}`,
  ].join('\n');
}

export function printSlip(settings, c) {
  printHtml('Milk slip', `<h1>${esc(settings?.centre_name || 'Dairy Centre')}</h1>
    <div class="muted">${esc(settings?.centre_address || '')}</div>
    <table>
      <tr><td>Date</td><td>${fmtDate(c.date)} ${c.shift === 'M' ? 'Morning' : 'Evening'}</td></tr>
      <tr><td>Farmer</td><td>${esc(c.farmer_code)} · ${esc(c.farmer_name)}</td></tr>
      <tr><td>Milk</td><td>${c.milk_type === 'cow' ? 'Cow' : 'Buffalo'}</td></tr>
      <tr><td>Litres</td><td>${c.qty}</td></tr>
      <tr><td>Fat / SNF</td><td>${c.fat} / ${c.snf}</td></tr>
      <tr><td>Rate</td><td>₹${c.rate}</td></tr>
      <tr class="total"><td>Amount</td><td>${rs(c.amount)}</td></tr>
    </table>`, { narrow: true });
}

export function whatsappLink(phone, text) {
  const p = String(phone || '').replace(/\D/g, '');
  const full = p.length === 10 ? '91' + p : p;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

export function billHtml(settings, b) {
  return `<div class="page"><h1>${esc(settings?.centre_name || 'Dairy Centre')}</h1>
    <div class="muted">${esc(settings?.centre_address || '')} ${esc(settings?.centre_phone || '')}</div>
    <h2>Milk bill ${fmtDate(b.period_from)} to ${fmtDate(b.period_to)}</h2>
    <div>Farmer: <b>${esc(b.farmer_code)} · ${esc(b.farmer_name)}</b> ${esc(b.village || '')}</div>
    <table>
      <tr><td>Previous balance</td><td class="num">${rs(b.opening_balance)}</td></tr>
      <tr><td>Milk ${b.milk_qty} L</td><td class="num">+ ${rs(b.milk_amount)}</td></tr>
      <tr><td>Cattle feed</td><td class="num">− ${rs(b.feed_amount)}</td></tr>
      <tr><td>Advance</td><td class="num">− ${rs(b.advance_amount)}</td></tr>
      <tr><td>Paid in period</td><td class="num">− ${rs(b.paid_in_period)}</td></tr>
      <tr class="total"><td>Net payable</td><td class="num">${rs(b.closing_balance)}</td></tr>
    </table>
    ${b.bank_account ? `<div class="muted">Bank: ${esc(b.bank_account)} ${esc(b.ifsc || '')}</div>` : ''}
    ${b.upi ? `<div class="muted">UPI: ${esc(b.upi)}</div>` : ''}
    <p style="margin-top:30px">Signature: ____________</p></div>`;
}
