import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { getDatasetSubjectCodes, type StudentRecord } from '../../types/student';
import type { SubjectStats } from '../analytics/subjectStats';
import { formatPercent } from '../analytics/stats';

function renderStudentReportPage(
  doc: jsPDF,
  student: StudentRecord,
  overallRank?: number,
  groupRank?: number,
  groupSubjectStats?: SubjectStats[],
) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  // Disclaimer banner
  doc.setFillColor(254, 243, 199);
  doc.rect(14, 10, pageW - 28, 8, 'F');
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(146, 64, 14);
  doc.text('Unofficial - generated from uploaded data', pageW / 2, 15.5, { align: 'center' });
  doc.setTextColor(0);

  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(student.name, 14, 28);

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Seat No: ${student.seatNo}   |   SP ID: ${student.spId}   |   Group: ${student.group}   |   Gender: ${student.gender}`,
    14,
    35,
  );
  doc.text(
    `Batch: ${student.batch}   |   Result: ${student.result}   |   SGPA: ${student.sgpaRaw || '—'}   |   Total: ${student.examTotal.raw || '—'}/550 (${formatPercent(student.percentage)})`,
    14,
    41,
  );
  doc.text(
    `Overall Rank: ${overallRank ? `#${overallRank}` : '—'}   |   Group Rank: ${groupRank ? `#${groupRank}` : '—'}   |   Grace Marks: ${student.graceMarks || 'None'}`,
    14,
    47,
  );

  autoTable(doc, {
    startY: 53,
    head: [['Code', 'Subject', 'Ext', 'Int', 'Total', 'Max', '%', 'Grp Avg', 'Grade', 'GP', 'Status']],
    body: getDatasetSubjectCodes([student]).map((c) => {
      const sub = student.subjects[c];
      const grp = groupSubjectStats?.find((x) => x.code === c);
      return [
        c,
        sub.name,
        sub.ext.raw || '—',
        sub.int.raw || '—',
        sub.total.raw || '—',
        sub.maxMarks,
        formatPercent(sub.percentage, 1),
        grp?.avgPercentage !== null && grp?.avgPercentage !== undefined
          ? formatPercent(grp.avgPercentage, 1)
          : '—',
        sub.grade || '—',
        sub.gp.raw || '—',
        sub.status || '—',
      ];
    }),
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [30, 58, 138] },
  });

  const afterTableY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120;

  // Semester history
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Semester History', 14, afterTableY + 12);

  autoTable(doc, {
    startY: afterTableY + 16,
    head: [student.semesters.map((s) => `Sem ${s.semester}`)],
    body: [
      student.semesters.map((s) => s.sgpaRaw || '—'),
      student.semesters.map((s) => `Seat: ${s.seatNo || '—'}`),
    ],
    styles: { fontSize: 8.5, halign: 'center' },
    headStyles: { fillColor: [71, 85, 105] },
  });

  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text(`Generated: ${new Date().toLocaleDateString()}`, 14, pageH - 8);
  doc.text('Student Result Analyzer — Unofficial Copy', pageW - 14, pageH - 8, { align: 'right' });
  doc.setTextColor(0);
}

export function exportSingleReportCardPdf(
  student: StudentRecord,
  opts: {
    overallRank?: number;
    groupRank?: number;
    groupSubjectStats?: SubjectStats[];
  },
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  renderStudentReportPage(doc, student, opts.overallRank, opts.groupRank, opts.groupSubjectStats);
  doc.save(`Report-Card-${student.seatNo}.pdf`);
}

export async function exportBulkReportCardsPdf(
  students: StudentRecord[],
  opts: {
    overallRankMap: Map<string, number>;
    groupRankMaps: Record<string, Map<string, number>>;
    subjectStatsByGroup: Record<string, SubjectStats[]>;
    onProgress?: (pct: number, current: number, total: number) => void;
  },
) {
  if (students.length === 0) return;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  for (let i = 0; i < students.length; i++) {
    if (i > 0) doc.addPage();
    const s = students[i];
    renderStudentReportPage(
      doc,
      s,
      opts.overallRankMap.get(s.seatNo),
      opts.groupRankMaps[s.group]?.get(s.seatNo),
      opts.subjectStatsByGroup[s.group],
    );

    // Yield to event loop periodically so the progress bar animates smoothly
    if (i % 5 === 0 || i === students.length - 1) {
      opts.onProgress?.(((i + 1) / students.length) * 100, i + 1, students.length);
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  doc.save(`Bulk-Report-Cards-${students.length}.pdf`);
}
