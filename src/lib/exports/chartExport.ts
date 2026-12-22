import jsPDF from 'jspdf';

export function downloadDataUrl(dataUrl: string, fileName: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export interface ChartPdfItem {
  title: string;
  insight: string;
  dataUrl: string;
}

/**
 * Export all rendered charts as a multi-page A4 landscape PDF with titles, insights,
 * active filter caption, date, and page numbers.
 */
export function exportAllChartsPdf(
  charts: ChartPdfItem[],
  filterSummary: string,
  fileName = 'Student-Result-Charts.pdf',
) {
  if (charts.length === 0) return;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const dateStr = new Date().toLocaleDateString();

  charts.forEach((item, idx) => {
    if (idx > 0) doc.addPage();
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text(item.title, 14, 15);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100);
    doc.text(`Filters: ${filterSummary}  |  Generated: ${dateStr}`, 14, 21);

    // High-res image fitted cleanly into content area
    const imgW = pageW - 28;
    const imgH = pageH - 52;
    doc.addImage(item.dataUrl, 'PNG', 14, 26, imgW, imgH, undefined, 'FAST');

    doc.setTextColor(30);
    doc.setFontSize(10);
    const wrapped = doc.splitTextToSize(`Insight: ${item.insight}`, pageW - 28);
    doc.text(wrapped, 14, pageH - 18);

    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text(`Page ${idx + 1} of ${charts.length}`, pageW - 14, pageH - 7, { align: 'right' });
    doc.text('Unofficial - generated from uploaded data', 14, pageH - 7);
    doc.setTextColor(0);
  });

  doc.save(fileName);
}
