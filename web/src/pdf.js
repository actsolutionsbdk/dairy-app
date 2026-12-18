// Builds a real PDF file of a report table and downloads it. Loaded only when used.
// The built-in PDF fonts have no ₹ sign or Hindi letters, so text is written in English with "Rs".
const clean = (v) => String(v ?? '').replace(/₹/g, 'Rs ').replace(/−/g, '-').replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '').trim();

export async function downloadPdf({ file, centre, title, subtitle, cols, rows, foot, landscape, summary }) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  doc.setFillColor(31, 111, 74); doc.rect(0, 0, W, 22, 'F');
  doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
  doc.text(clean(centre) || 'Dairy Centre', 10, 10);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  doc.text(clean(title), 10, 17);
  doc.setFontSize(8); doc.text('Printed ' + new Date().toLocaleString('en-IN'), W - 10, 17, { align: 'right' });
  let y = 28;
  doc.setTextColor(60);
  if (subtitle) { doc.setFontSize(9); doc.text(clean(subtitle), 10, y); y += 5; }
  if (summary?.length) {
    doc.setFontSize(9);
    doc.text(summary.map(([k, v]) => `${clean(k)}: ${clean(v)}`).join('    |    '), 10, y); y += 5;
  }
  const many = cols.length > 12;
  autoTable(doc, {
    startY: y + 1,
    head: [cols.map((c) => clean(c.head ?? c.label))],
    body: rows.map((r) => cols.map((c) => clean(c.text ? c.text(r) : r[c.key]))),
    foot: foot ? [cols.map((c) => clean(foot[c.key]))] : undefined,
    theme: 'grid',
    styles: { fontSize: many ? 7 : 8.5, cellPadding: many ? 1.2 : 1.8, lineColor: [220, 226, 222], lineWidth: 0.1, textColor: 30 },
    headStyles: { fillColor: [227, 241, 233], textColor: [31, 111, 74], fontStyle: 'bold' },
    footStyles: { fillColor: [238, 246, 241], textColor: 20, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 252, 251] },
    columnStyles: Object.fromEntries(cols.map((c, i) => [i, c.num ? { halign: 'right' } : {}])),
    didParseCell: (d) => { if (cols[d.column.index]?.num) d.cell.styles.halign = 'right'; },
    margin: { left: 8, right: 8 },
    didDrawPage: () => {
      const h = doc.internal.pageSize.getHeight();
      doc.setFontSize(8); doc.setTextColor(130);
      doc.text(`Page ${doc.internal.getNumberOfPages()}`, W - 10, h - 6, { align: 'right' });
    },
  });
  doc.save(file.replace(/[^\w.-]+/g, '_') + '.pdf');
}
