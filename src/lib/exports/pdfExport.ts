import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { getDatasetSubjectCodes, type StudentRecord, type SubjectCode } from '../../types/student';
import { formatActiveFilters, type GlobalFilters } from '../../types/filters';
import type { SubjectStats } from '../analytics/subjectStats';
import type { RankedStudent } from '../analytics/ranking';
import type { FailedSubjectSummary, FallingSgpaEntry, NearFailEntry } from '../analytics/risk';
import { computeOverviewStats, formatNumber, formatPercent, type OverviewStats } from '../analytics/stats';

function addPdfChrome(doc: jsPDF, title: string, filterText: string) {
  const pageCount = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const dateStr = new Date().toLocaleDateString();

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(110);
    doc.text(`${title}  |  Filters: ${filterText}`, 14, 8);
    doc.text(`Generated: ${dateStr}`, pageW - 14, 8, { align: 'right' });
    doc.text('Unofficial - generated from uploaded data', 14, pageH - 6);
    doc.text(`Page ${i} of ${pageCount}`, pageW - 14, pageH - 6, { align: 'right' });
    doc.setTextColor(0);
  }
}

function getStudentCellText(s: StudentRecord, colId: string, rankMap: Map<string, number>): string {
  switch (colId) {
    case 'rank': return rankMap.get(s.seatNo) ? String(rankMap.get(s.seatNo)) : '—';
    case 'seatNo': return s.seatNo;
    case 'spId': return s.spId;
    case 'name': return s.name;
    case 'gender': return s.gender;
    case 'group': return s.group;
    case 'batch': return s.batch;
    case 'examType': return s.examType;
    case 'result': return s.result;
    case 'sgpa': return s.sgpaRaw || '—';
    case 'ordinance': return s.ordinance;
    case 'extTotal': return s.externalTotal.raw || '—';
    case 'intTotal': return s.internalTotal.raw || '—';
    case 'examTotal': return s.examTotal.raw || '—';
    case 'percentage': return formatPercent(s.percentage);
    case 'failedSubjects': return s.failedSubjectsRaw;
    case 'graceMarks': return s.graceMarks;
    case 'pdfPage': return s.pdfPage;
    default: {
      const m = colId.match(/^(MJ1|MJ2|MJ3|MN1|MN2|SEC)_(extTh|extPr|ext|intTh|intPr|int|total|grade|gp|status)$/);
      if (m) {
        const sub = s.subjects[m[1] as SubjectCode];
        const k = m[2];
        if (k === 'grade') return sub.grade || '—';
        if (k === 'status') return sub.status || '—';
        const cell = (sub as unknown as Record<string, { raw: string } | null>)[k];
        return cell?.raw || '—';
      }
      const sm = colId.match(/^sem(\d+)_(seat|sgpa)$/);
      if (sm) {
        const entry = s.semesters.find((x) => x.semester === Number(sm[1]));
        return sm[2] === 'seat' ? entry?.seatNo || '—' : entry?.sgpaRaw || '—';
      }
      return '';
    }
  }
}

/**
 * Wide tables are split into chunks of <= 10 data columns, repeating Seat No & Student Name
 * on every chunk so no column is ever cut off in the PDF.
 */
export function exportStudentsPdf(
  students: StudentRecord[],
  opts: {
    filters: GlobalFilters;
    visibleColumnIds: string[];
    rankMap: Map<string, number>;
    extraFilterNote?: string;
    fileName?: string;
  },
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const filterText = [formatActiveFilters(opts.filters), opts.extraFilterNote]
    .filter(Boolean)
    .join(' | ');

  const extraCols = opts.visibleColumnIds.filter((id) => id !== 'seatNo' && id !== 'name');
  const CHUNK_SIZE = 10;
  const chunks: string[][] = [];
  if (extraCols.length === 0) {
    chunks.push([]);
  } else {
    for (let i = 0; i < extraCols.length; i += CHUNK_SIZE) {
      chunks.push(extraCols.slice(i, i + CHUNK_SIZE));
    }
  }

  chunks.forEach((chunk, ci) => {
    if (ci > 0) doc.addPage();
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(
      `Student Results${chunks.length > 1 ? ` (Columns Part ${ci + 1}/${chunks.length})` : ''}`,
      14,
      16,
    );

    const colIds = ['seatNo', 'name', ...chunk];
    const head = [colIds.map((id) => id.replace(/_/g, ' ').toUpperCase())];
    const body = students.map((s) => colIds.map((id) => getStudentCellText(s, id, opts.rankMap)));

    autoTable(doc, {
      startY: 20,
      head,
      body,
      theme: 'striped',
      styles: { fontSize: 7, cellPadding: 1.8 },
      headStyles: { fillColor: [30, 58, 138], textColor: 255, fontSize: 7 },
      margin: { top: 18, bottom: 12, left: 10, right: 10 },
    });
  });

  addPdfChrome(doc, 'Student Results Report', filterText);
  doc.save(opts.fileName ?? 'Student-Results.pdf');
}

export function exportSubjectAnalysisPdf(
  stats: SubjectStats[],
  group: string,
  filters: GlobalFilters,
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(`Subject Analysis — ${group}`, 14, 16);

  autoTable(doc, {
    startY: 22,
    head: [['Code', 'Subject Name', 'Max', 'Pass', 'Fail', 'Pass %', 'Avg Marks', 'Avg %', 'Highest', 'Lowest', 'Median']],
    body: stats.map((s) => [
      s.code, s.name, s.maxMarks, s.passCount, s.failCount,
      formatPercent(s.passPercentage), formatNumber(s.avgMarks, 1),
      formatPercent(s.avgPercentage, 1), s.highestMarks ?? '—', s.lowestMarks ?? '—',
      formatNumber(s.medianMarks, 1),
    ]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [30, 58, 138] },
    margin: { top: 18, bottom: 12 },
  });

  addPdfChrome(doc, `Subject Analysis (${group})`, formatActiveFilters(filters));
  doc.save(`Subject-Analysis-${group.replace(/\s+/g, '-')}.pdf`);
}

export function exportToppersPdf(
  sections: Array<{ title: string; rows: RankedStudent[]; isSubject?: boolean; maxMarks?: number }>,
  filters: GlobalFilters,
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  sections.forEach((sec, idx) => {
    if (idx > 0) doc.addPage();
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(sec.title, 14, 16);

    autoTable(doc, {
      startY: 22,
      head: [
        sec.isSubject
          ? ['Rank', 'Seat No', 'SP ID', 'Student Name', 'Group', 'Gender', 'Marks', '%']
          : ['Rank', 'Seat No', 'SP ID', 'Student Name', 'Group', 'Gender', 'SGPA', 'Total (550)', '%'],
      ],
      body: sec.rows.map((r) =>
        sec.isSubject
          ? [r.rank, r.student.seatNo, r.student.spId, r.student.name, r.student.group, r.student.gender, `${r.score}/${sec.maxMarks ?? 100}`, formatPercent((r.score / (sec.maxMarks ?? 100)) * 100, 1)]
          : [r.rank, r.student.seatNo, r.student.spId, r.student.name, r.student.group, r.student.gender, r.student.sgpaRaw, `${r.student.examTotal.raw}/550`, formatPercent(r.student.percentage)],
      ),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [30, 58, 138] },
      margin: { top: 18, bottom: 12 },
    });
  });

  addPdfChrome(doc, 'Toppers Report', formatActiveFilters(filters));
  doc.save('Toppers-Report.pdf');
}

export function exportRiskPdf(
  data: {
    backlogs: StudentRecord[];
    failedSubjects: FailedSubjectSummary[];
    nearFail: NearFailEntry[];
    falling: FallingSgpaEntry[];
  },
  filters: GlobalFilters,
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('Backlog Students', 14, 16);
  autoTable(doc, {
    startY: 21,
    head: [['Seat No', 'Student Name', 'Group', 'Result', 'SGPA', 'Failed Subjects', 'Grace Marks']],
    body: data.backlogs.map((s) => [s.seatNo, s.name, s.group, s.result, s.sgpaRaw, s.failedSubjectsRaw, s.graceMarks]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [185, 28, 28] },
    margin: { top: 18, bottom: 12 },
  });

  doc.addPage();
  doc.setFontSize(13);
  doc.text('Within 3 Marks of Failing', 14, 16);
  autoTable(doc, {
    startY: 21,
    head: [['Seat No', 'Student Name', 'Code', 'Subject', 'Marks', 'Threshold', 'Margin', 'Grace']],
    body: data.nearFail.map((n) => [n.student.seatNo, n.student.name, n.code, n.subjectName, `${n.marks}/${n.maxMarks}`, n.threshold, `+${n.margin}`, n.graceMarks]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [217, 119, 6] },
    margin: { top: 18, bottom: 12 },
  });

  doc.addPage();
  doc.setFontSize(13);
  doc.text('Falling SGPA Trend', 14, 16);
  autoTable(doc, {
    startY: 21,
    head: [['Seat No', 'Student Name', 'Group', 'Trend', 'Previous', 'Latest', 'Drop']],
    body: data.falling.map((f) => [f.student.seatNo, f.student.name, f.student.group, f.trend, formatNumber(f.previousSgpa), formatNumber(f.latestSgpa), `-${formatNumber(f.drop)}`]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [217, 119, 6] },
    margin: { top: 18, bottom: 12 },
  });

  addPdfChrome(doc, 'Fail & At-Risk Report', formatActiveFilters(filters));
  doc.save('Fail-And-At-Risk-Report.pdf');
}

export function exportComparePdf(
  mode: 'students' | 'group' | 'gender',
  comparedStudents: StudentRecord[],
  cohorts: { dsStats: OverviewStats; genStats: OverviewStats; maleStats: OverviewStats; femaleStats: OverviewStats },
  filters: GlobalFilters,
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');

  if (mode === 'students') {
    doc.text('Student Side-by-Side Comparison', 14, 16);
    autoTable(doc, {
      startY: 22,
      head: [['Metric', ...comparedStudents.map((s) => `${s.seatNo}\n${s.name}`)]],
      body: [
        ['Group', ...comparedStudents.map((s) => s.group)],
        ['Result', ...comparedStudents.map((s) => s.result)],
        ['SGPA', ...comparedStudents.map((s) => s.sgpaRaw || '—')],
        ['Total', ...comparedStudents.map((s) => `${s.examTotal.raw}/550`)],
        ['%', ...comparedStudents.map((s) => formatPercent(s.percentage))],
        ...getDatasetSubjectCodes(comparedStudents).map((c) => [
          `${c} (%)`,
          ...comparedStudents.map((s) => {
            const sub = s.subjects[c];
            return sub ? `${sub.total.raw || '—'}/${sub.maxMarks} (${formatPercent(sub.percentage, 1)})` : '—';
          }),
        ]),
      ],
      styles: { fontSize: 8 },
      headStyles: { fillColor: [30, 58, 138] },
    });
  } else {
    const labelA = mode === 'group' ? 'Data Science' : 'Male';
    const labelB = mode === 'group' ? 'General' : 'Female';
    const a = mode === 'group' ? cohorts.dsStats : cohorts.maleStats;
    const b = mode === 'group' ? cohorts.genStats : cohorts.femaleStats;
    doc.text(`${labelA} vs ${labelB}`, 14, 16);
    autoTable(doc, {
      startY: 22,
      head: [['Metric', labelA, labelB]],
      body: [
        ['Students', a.total, b.total],
        ['Passed', a.passCount, b.passCount],
        ['Failed', a.failCount, b.failCount],
        ['Pass %', formatPercent(a.passPercentage), formatPercent(b.passPercentage)],
        ['Avg SGPA', formatNumber(a.avgSgpa), formatNumber(b.avgSgpa)],
        ['Highest SGPA', formatNumber(a.highestSgpa), formatNumber(b.highestSgpa)],
        ['Avg %', formatPercent(a.avgPercentage), formatPercent(b.avgPercentage)],
      ],
      styles: { fontSize: 9 },
      headStyles: { fillColor: [30, 58, 138] },
    });
  }

  addPdfChrome(doc, 'Comparison Report', formatActiveFilters(filters));
  doc.save(`Comparison-${mode}.pdf`);
}

export function exportFullAnalysisPdf(
  students: StudentRecord[],
  subjectStatsByGroup: Record<string, SubjectStats[]>,
  backlogs: StudentRecord[],
  filters: GlobalFilters,
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const ov = computeOverviewStats(students);

  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('Full Analysis Report', 14, 18);

  autoTable(doc, {
    startY: 24,
    head: [['Metric', 'Value']],
    body: [
      ['Total Students', ov.total],
      ['Passed / Failed / Absent / Withdrawn', `${ov.passCount} / ${ov.failCount} / ${ov.absentCount} / ${ov.withdrawnCount}`],
      ['Pass %', formatPercent(ov.passPercentage)],
      ['Average SGPA', formatNumber(ov.avgSgpa)],
      ['Highest SGPA', formatNumber(ov.highestSgpa)],
      ['Overall Topper', ov.topper ? `${ov.topper.seatNo} — ${ov.topper.name} (SGPA ${ov.topper.sgpaRaw}, Total ${ov.topper.examTotal.raw})` : '—'],
    ],
    styles: { fontSize: 9 },
    headStyles: { fillColor: [30, 58, 138] },
    margin: { top: 18, bottom: 12 },
  });

  for (const [grp, stats] of Object.entries(subjectStatsByGroup)) {
    doc.addPage();
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(`Subject Analysis — ${grp}`, 14, 16);
    autoTable(doc, {
      startY: 22,
      head: [['Code', 'Subject Name', 'Max', 'Pass', 'Fail', 'Pass %', 'Avg Marks', 'Avg %', 'Highest', 'Lowest']],
      body: stats.map((s) => [
        s.code, s.name, s.maxMarks, s.passCount, s.failCount,
        formatPercent(s.passPercentage), formatNumber(s.avgMarks, 1),
        formatPercent(s.avgPercentage, 1), s.highestMarks ?? '—', s.lowestMarks ?? '—',
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [30, 58, 138] },
      margin: { top: 18, bottom: 12 },
    });
  }

  doc.addPage();
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('Backlog Students', 14, 16);
  autoTable(doc, {
    startY: 22,
    head: [['Seat No', 'Student Name', 'Group', 'Result', 'SGPA', 'Failed Subjects']],
    body: backlogs.map((s) => [s.seatNo, s.name, s.group, s.result, s.sgpaRaw, s.failedSubjectsRaw]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [185, 28, 28] },
    margin: { top: 18, bottom: 12 },
  });

  addPdfChrome(doc, 'Full Analysis Report', formatActiveFilters(filters));
  doc.save('Full-Analysis-Report.pdf');
}
