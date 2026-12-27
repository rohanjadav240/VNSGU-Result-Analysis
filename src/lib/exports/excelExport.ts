import ExcelJS from 'exceljs';
import { getDatasetSubjectCodes, type StudentRecord, type SubjectCode } from '../../types/student';
import { formatActiveFilters, type GlobalFilters } from '../../types/filters';
import type { SubjectStats } from '../analytics/subjectStats';
import type { RankedStudent } from '../analytics/ranking';
import type { FailedSubjectSummary, FallingSgpaEntry, NearFailEntry } from '../analytics/risk';
import { computeOverviewStats, type OverviewStats } from '../analytics/stats';
import { resolveGraceNumericValue } from '../analytics/graceDisplay';

async function saveWorkbook(wb: ExcelJS.Workbook, filename: string) {
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function styleSheetHeader(ws: ExcelJS.Worksheet, title: string, filterText: string, headers: string[], startRow = 4) {
  ws.mergeCells(1, 1, 1, Math.max(headers.length, 4));
  const titleCell = ws.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = { bold: true, size: 14, color: { argb: 'FF0F172A' } };

  ws.mergeCells(2, 1, 2, Math.max(headers.length, 4));
  const metaCell = ws.getCell(2, 1);
  metaCell.value = `Filters: ${filterText}   |   Generated: ${new Date().toLocaleString()}   |   Unofficial - generated from uploaded data`;
  metaCell.font = { italic: true, size: 9, color: { argb: 'FF64748B' } };

  const headerRow = ws.getRow(startRow);
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });
  headerRow.height = 24;

  ws.views = [{ state: 'frozen', ySplit: startRow }];
  ws.autoFilter = {
    from: { row: startRow, column: 1 },
    to: { row: startRow, column: headers.length },
  };
}

function autoFitColumns(ws: ExcelJS.Worksheet, minW = 10, maxW = 36) {
  ws.columns.forEach((col) => {
    let best = minW;
    col.eachCell?.({ includeEmpty: false }, (cell) => {
      const len = String(cell.value ?? '').length + 2;
      if (len > best) best = len;
    });
    col.width = Math.min(maxW, Math.max(minW, best));
  });
}

function toExcelMarkValue(cell: { raw: string; num: number | null } | null): string | number {
  if (!cell) return '';
  if (cell.num !== null) return cell.num;
  const resolved = resolveGraceNumericValue(cell.raw);
  return resolved !== null ? resolved : cell.raw;
}

function getStudentFieldValue(
  s: StudentRecord,
  colId: string,
  rankMap: Map<string, number>,
): { val: string | number; isTextId?: boolean } {
  switch (colId) {
    case 'rank':
      return { val: rankMap.get(s.seatNo) ?? '' };
    case 'seatNo':
      return { val: s.seatNo, isTextId: true };
    case 'spId':
      return { val: s.spId, isTextId: true };
    case 'name':
      return { val: s.name };
    case 'gender':
      return { val: s.gender };
    case 'group':
      return { val: s.group };
    case 'batch':
      return { val: s.batch };
    case 'examType':
      return { val: s.examType };
    case 'result':
      return { val: s.result };
    case 'sgpa':
      return { val: s.sgpaNum !== null ? s.sgpaNum : s.sgpaRaw };
    case 'ordinance':
      return { val: s.ordinance };
    case 'extTotal':
      return { val: toExcelMarkValue(s.externalTotal) };
    case 'intTotal':
      return { val: toExcelMarkValue(s.internalTotal) };
    case 'examTotal':
      return { val: toExcelMarkValue(s.examTotal) };
    case 'percentage':
      return { val: s.percentage !== null ? Number(s.percentage.toFixed(2)) : '' };
    case 'failedSubjects':
      return { val: s.failedSubjectsRaw };
    case 'graceMarks':
      return { val: s.graceMarks };
    case 'pdfPage':
      return { val: s.pdfPage };
    default: {
      const m = colId.match(/^(MJ1|MJ2|MJ3|MN1|MN2|MN|MDC|AEC|SEC|VAC)_(extTh|extPr|ext|intTh|intPr|int|total|grade|gp|status)$/);
      if (m) {
        const sub = s.subjects[m[1] as SubjectCode];
        if (!sub) return { val: '' };
        const k = m[2];
        if (k === 'grade') return { val: sub.grade };
        if (k === 'status') return { val: sub.status };
        const cell = (sub as unknown as Record<string, { raw: string; num: number | null } | null>)[k];
        return { val: toExcelMarkValue(cell) };
      }
      const sm = colId.match(/^sem(\d+)_(seat|sgpa)$/);
      if (sm) {
        const entry = s.semesters.find((x) => x.semester === Number(sm[1]));
        if (!entry) return { val: '' };
        if (sm[2] === 'seat') return { val: entry.seatNo, isTextId: true };
        return { val: entry.sgpaNum !== null ? entry.sgpaNum : entry.sgpaRaw };
      }
      return { val: '' };
    }
  }
}

export async function exportStudentsExcel(
  students: StudentRecord[],
  opts: {
    filters: GlobalFilters;
    visibleColumnIds: string[];
    rankMap: Map<string, number>;
    extraFilterNote?: string;
    fileName?: string;
  },
) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Students');
  const filterText = [formatActiveFilters(opts.filters), opts.extraFilterNote]
    .filter(Boolean)
    .join(' | ');
  const headers = opts.visibleColumnIds.map((id) => id.replace(/_/g, ' ').toUpperCase());
  styleSheetHeader(ws, 'Student Results Export', filterText, headers);

  students.forEach((s, idx) => {
    const row = ws.getRow(5 + idx);
    opts.visibleColumnIds.forEach((colId, ci) => {
      const { val, isTextId } = getStudentFieldValue(s, colId, opts.rankMap);
      const cell = row.getCell(ci + 1);
      cell.value = val;
      if (isTextId) {
        cell.numFmt = '@';
      }
    });
  });

  autoFitColumns(ws);
  await saveWorkbook(wb, opts.fileName ?? 'Student-Results.xlsx');
}

export async function exportSubjectAnalysisExcel(
  stats: SubjectStats[],
  group: string,
  filters: GlobalFilters,
) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(`${group} Subjects`.slice(0, 31));
  const headers = [
    'Code', 'Subject Name', 'Max Marks', 'Total Students', 'Pass', 'Fail',
    'Pass %', 'Avg Marks', 'Avg %', 'Highest', 'Lowest', 'Median', 'Avg Ext', 'Avg Int',
  ];
  styleSheetHeader(ws, `Subject Analysis — ${group}`, formatActiveFilters(filters), headers);

  stats.forEach((s, idx) => {
    const row = ws.getRow(5 + idx);
    row.values = [
      s.code, s.name, s.maxMarks, s.totalStudents, s.passCount, s.failCount,
      Number(s.passPercentage.toFixed(2)),
      s.avgMarks !== null ? Number(s.avgMarks.toFixed(2)) : '',
      s.avgPercentage !== null ? Number(s.avgPercentage.toFixed(2)) : '',
      s.highestMarks ?? '',
      s.lowestMarks ?? '',
      s.medianMarks !== null ? Number(s.medianMarks.toFixed(2)) : '',
      s.avgExt !== null ? Number(s.avgExt.toFixed(2)) : '',
      s.avgInt !== null ? Number(s.avgInt.toFixed(2)) : '',
    ];
  });
  autoFitColumns(ws);
  await saveWorkbook(wb, `Subject-Analysis-${group.replace(/\s+/g, '-')}.xlsx`);
}

export async function exportToppersExcel(
  sections: Array<{ title: string; rows: RankedStudent[]; isSubject?: boolean; maxMarks?: number }>,
  filters: GlobalFilters,
) {
  const wb = new ExcelJS.Workbook();
  sections.forEach((sec, si) => {
    const sheetName = `${sec.title}`.replace(/[:\\/?*[\]]/g, '').slice(0, 31) || `Toppers ${si + 1}`;
    const ws = wb.addWorksheet(sheetName);
    const headers = sec.isSubject
      ? ['Rank', 'Seat No', 'SP ID', 'Student Name', 'Group', 'Gender', 'Marks', 'Max', '%']
      : ['Rank', 'Seat No', 'SP ID', 'Student Name', 'Group', 'Gender', 'SGPA', 'Total (550)', '%'];
    styleSheetHeader(ws, sec.title, formatActiveFilters(filters), headers);

    sec.rows.forEach((r, idx) => {
      const row = ws.getRow(5 + idx);
      if (sec.isSubject) {
        row.values = [
          r.rank, r.student.seatNo, r.student.spId, r.student.name,
          r.student.group, r.student.gender, r.score, sec.maxMarks ?? 100,
          Number(((r.score / (sec.maxMarks ?? 100)) * 100).toFixed(2)),
        ];
      } else {
        row.values = [
          r.rank, r.student.seatNo, r.student.spId, r.student.name,
          r.student.group, r.student.gender, r.student.sgpaNum ?? r.student.sgpaRaw,
          r.student.examTotal.num ?? r.student.examTotal.raw,
          r.student.percentage !== null ? Number(r.student.percentage.toFixed(2)) : '',
        ];
      }
      row.getCell(2).numFmt = '@';
      row.getCell(3).numFmt = '@';
    });
    autoFitColumns(ws);
  });
  await saveWorkbook(wb, 'Toppers-Report.xlsx');
}

export async function exportRiskExcel(
  data: {
    backlogs: StudentRecord[];
    failedSubjects: FailedSubjectSummary[];
    nearFail: NearFailEntry[];
    falling: FallingSgpaEntry[];
  },
  filters: GlobalFilters,
) {
  const wb = new ExcelJS.Workbook();
  const ft = formatActiveFilters(filters);

  const ws1 = wb.addWorksheet('Backlogs');
  styleSheetHeader(ws1, 'Backlog Students', ft, ['Seat No', 'SP ID', 'Student Name', 'Group', 'Result', 'SGPA', 'Failed Subjects', 'Grace Marks']);
  data.backlogs.forEach((s, i) => {
    const row = ws1.getRow(5 + i);
    row.values = [s.seatNo, s.spId, s.name, s.group, s.result, s.sgpaRaw, s.failedSubjectsRaw, s.graceMarks];
    row.getCell(1).numFmt = '@';
    row.getCell(2).numFmt = '@';
  });
  autoFitColumns(ws1);

  const ws2 = wb.addWorksheet('Failed Subjects');
  styleSheetHeader(ws2, 'Failed Subjects Summary', ft, ['Group', 'Code', 'Subject Name', 'Fail Count', 'Seat Nos']);
  data.failedSubjects.forEach((f, i) => {
    ws2.getRow(5 + i).values = [f.group, f.code, f.subjectName, f.failCount, f.students.map((x) => x.seatNo).join(', ')];
  });
  autoFitColumns(ws2);

  const ws3 = wb.addWorksheet('Within 3 Marks');
  styleSheetHeader(ws3, 'Students Within 3 Marks of Failing', ft, ['Seat No', 'Student Name', 'Code', 'Subject', 'Marks', 'Max', 'Threshold', 'Margin', 'Grace Marks']);
  data.nearFail.forEach((n, i) => {
    const row = ws3.getRow(5 + i);
    row.values = [n.student.seatNo, n.student.name, n.code, n.subjectName, n.marks, n.maxMarks, n.threshold, n.margin, n.graceMarks];
    row.getCell(1).numFmt = '@';
  });
  autoFitColumns(ws3);

  const ws4 = wb.addWorksheet('Falling SGPA');
  styleSheetHeader(ws4, 'Students With Falling SGPA', ft, ['Seat No', 'Student Name', 'Group', 'Trend', 'Previous', 'Latest', 'Drop from Peak']);
  data.falling.forEach((f, i) => {
    const row = ws4.getRow(5 + i);
    row.values = [f.student.seatNo, f.student.name, f.student.group, f.trend, f.previousSgpa, f.latestSgpa, f.drop];
    row.getCell(1).numFmt = '@';
  });
  autoFitColumns(ws4);

  await saveWorkbook(wb, 'Fail-And-At-Risk-Report.xlsx');
}

export async function exportCompareExcel(
  mode: 'students' | 'group' | 'gender',
  comparedStudents: StudentRecord[],
  cohorts: { dsStats: OverviewStats; genStats: OverviewStats; maleStats: OverviewStats; femaleStats: OverviewStats },
  filters: GlobalFilters,
) {
  const wb = new ExcelJS.Workbook();
  const ft = formatActiveFilters(filters);

  if (mode === 'students') {
    const ws = wb.addWorksheet('Student Comparison');
    styleSheetHeader(ws, 'Student Side-by-Side Comparison', ft, ['Metric', ...comparedStudents.map((s) => `${s.seatNo} - ${s.name}`)]);
    const rows = [
      ['Group', ...comparedStudents.map((s) => s.group)],
      ['Result', ...comparedStudents.map((s) => s.result)],
      ['SGPA', ...comparedStudents.map((s) => s.sgpaNum ?? s.sgpaRaw)],
      ['Total (550)', ...comparedStudents.map((s) => s.examTotal.num ?? s.examTotal.raw)],
      ['Percentage', ...comparedStudents.map((s) => (s.percentage !== null ? Number(s.percentage.toFixed(2)) : ''))],
      ...getDatasetSubjectCodes(comparedStudents).map((c) => [
        `${c} (%)`,
        ...comparedStudents.map((s) =>
          s.subjects[c]?.percentage !== null && s.subjects[c]?.percentage !== undefined
            ? Number(s.subjects[c]!.percentage!.toFixed(2))
            : '',
        ),
      ]),
    ];
    rows.forEach((r, i) => {
      ws.getRow(5 + i).values = r;
    });
    autoFitColumns(ws);
  } else {
    const labelA = mode === 'group' ? 'Data Science' : 'Male';
    const labelB = mode === 'group' ? 'General' : 'Female';
    const a = mode === 'group' ? cohorts.dsStats : cohorts.maleStats;
    const b = mode === 'group' ? cohorts.genStats : cohorts.femaleStats;
    const ws = wb.addWorksheet(`${labelA} vs ${labelB}`);
    styleSheetHeader(ws, `${labelA} vs ${labelB}`, ft, ['Metric', labelA, labelB]);
    const rows = [
      ['Students', a.total, b.total],
      ['Passed', a.passCount, b.passCount],
      ['Failed', a.failCount, b.failCount],
      ['Pass %', Number(a.passPercentage.toFixed(2)), Number(b.passPercentage.toFixed(2))],
      ['Avg SGPA', a.avgSgpa !== null ? Number(a.avgSgpa.toFixed(2)) : '', b.avgSgpa !== null ? Number(b.avgSgpa.toFixed(2)) : ''],
      ['Highest SGPA', a.highestSgpa ?? '', b.highestSgpa ?? ''],
      ['Avg %', a.avgPercentage !== null ? Number(a.avgPercentage.toFixed(2)) : '', b.avgPercentage !== null ? Number(b.avgPercentage.toFixed(2)) : ''],
    ];
    rows.forEach((r, i) => {
      ws.getRow(5 + i).values = r;
    });
    autoFitColumns(ws);
  }
  await saveWorkbook(wb, `Comparison-${mode}.xlsx`);
}

export async function exportFullAnalysisExcel(
  students: StudentRecord[],
  rankMap: Map<string, number>,
  subjectStatsByGroup: Record<string, SubjectStats[]>,
  riskData: {
    backlogs: StudentRecord[];
    failedSubjects: FailedSubjectSummary[];
    nearFail: NearFailEntry[];
    falling: FallingSgpaEntry[];
  },
  filters: GlobalFilters,
) {
  const wb = new ExcelJS.Workbook();
  const ft = formatActiveFilters(filters);
  const ov = computeOverviewStats(students);

  // Sheet 1: Summary
  const wsSum = wb.addWorksheet('Summary');
  styleSheetHeader(wsSum, 'Full Analysis Report — Overview', ft, ['Metric', 'Value']);
  const sumRows = [
    ['Total Students', ov.total],
    ['Passed', ov.passCount],
    ['Failed', ov.failCount],
    ['Absent', ov.absentCount],
    ['Withdrawn', ov.withdrawnCount],
    ['Pass %', Number(ov.passPercentage.toFixed(2))],
    ['Average SGPA', ov.avgSgpa !== null ? Number(ov.avgSgpa.toFixed(2)) : ''],
    ['Highest SGPA', ov.highestSgpa ?? ''],
    ['Topper', ov.topper ? `${ov.topper.seatNo} - ${ov.topper.name} (${ov.topper.sgpaRaw})` : ''],
  ];
  sumRows.forEach((r, i) => {
    wsSum.getRow(5 + i).values = r;
  });
  autoFitColumns(wsSum);

  // Sheet 2: Students
  const wsStu = wb.addWorksheet('Students');
  const stuHeaders = ['Rank', 'Seat No', 'SP ID', 'Student Name', 'Gender', 'Group', 'Batch', 'Result', 'SGPA', 'External', 'Internal', 'Total', '%', 'Failed Subjects', 'Grace Marks'];
  styleSheetHeader(wsStu, 'Student Records', ft, stuHeaders);
  students.forEach((s, i) => {
    const row = wsStu.getRow(5 + i);
    row.values = [
      rankMap.get(s.seatNo) ?? '', s.seatNo, s.spId, s.name, s.gender, s.group, s.batch,
      s.result, s.sgpaNum ?? s.sgpaRaw, s.externalTotal.num ?? s.externalTotal.raw,
      s.internalTotal.num ?? s.internalTotal.raw, s.examTotal.num ?? s.examTotal.raw,
      s.percentage !== null ? Number(s.percentage.toFixed(2)) : '', s.failedSubjectsRaw, s.graceMarks,
    ];
    row.getCell(2).numFmt = '@';
    row.getCell(3).numFmt = '@';
  });
  autoFitColumns(wsStu);

  // Subject sheets per group
  for (const [grp, stats] of Object.entries(subjectStatsByGroup)) {
    const wsSub = wb.addWorksheet(`${grp} Subjects`.slice(0, 31));
    styleSheetHeader(wsSub, `Subjects — ${grp}`, ft, ['Code', 'Subject Name', 'Max', 'Pass', 'Fail', 'Pass %', 'Avg Marks', 'Avg %', 'Highest', 'Lowest']);
    stats.forEach((s, i) => {
      wsSub.getRow(5 + i).values = [
        s.code, s.name, s.maxMarks, s.passCount, s.failCount,
        Number(s.passPercentage.toFixed(2)),
        s.avgMarks !== null ? Number(s.avgMarks.toFixed(2)) : '',
        s.avgPercentage !== null ? Number(s.avgPercentage.toFixed(2)) : '',
        s.highestMarks ?? '', s.lowestMarks ?? '',
      ];
    });
    autoFitColumns(wsSub);
  }

  // Risk sheet
  const wsRisk = wb.addWorksheet('Backlogs');
  styleSheetHeader(wsRisk, 'Backlog Students', ft, ['Seat No', 'Student Name', 'Group', 'Result', 'SGPA', 'Failed Subjects']);
  riskData.backlogs.forEach((s, i) => {
    const row = wsRisk.getRow(5 + i);
    row.values = [s.seatNo, s.name, s.group, s.result, s.sgpaRaw, s.failedSubjectsRaw];
    row.getCell(1).numFmt = '@';
  });
  autoFitColumns(wsRisk);

  await saveWorkbook(wb, 'Full-Analysis-Report.xlsx');
}
