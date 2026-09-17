import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

// CSV export — pure JS, no deps. Quotes cells containing separators.
export const exportCSV = (filename, headers, rows) => {
  const escapeCSV = (val) => {
    const s = String(val ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.map(escapeCSV).join(',')];
  for (const row of rows) lines.push(row.map(escapeCSV).join(','));
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

// PDF export via jsPDF + autotable. Optionally accepts a summary line set
// (e.g. totals) drawn above the table.
export const exportPDF = (filename, title, columns, rows, subtitle = '') => {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt' });
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(title, 40, 40);
  if (subtitle) {
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(110);
    doc.text(subtitle, 40, 56);
  }
  autoTable(doc, {
    startY: subtitle ? 68 : 52,
    head: [columns],
    body: rows,
    styles: { fontSize: 9, cellPadding: 5 },
    headStyles: { fillColor: [14, 116, 144], textColor: 255 },
    alternateRowStyles: { fillColor: [240, 244, 248] },
  });
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(140);
    doc.text(`Generated ${new Date().toLocaleString('en-IN')} · Page ${i} of ${pageCount}`, 40, doc.internal.pageSize.getHeight() - 20);
  }
  doc.save(`${filename}.pdf`);
};