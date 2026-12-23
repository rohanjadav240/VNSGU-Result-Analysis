import { useEffect, useMemo, useState } from 'react';
import { Search, RotateCcw, Download, FileText } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Modal, GroupBadge, ResultBadge } from '../ui';
import {
  ExportColumnPickerModal,
  type ExportColumnDef,
} from '../exports/ExportColumnPickerModal';
import type { DrilldownContext, DrilldownState } from '../../types/filters';
import { getDatasetSubjectCodes, type StudentRecord, type SubjectCode } from '../../types/student';
import { formatPercent, getAbsentSubjectComponents, getAbsentSubjectSummary } from '../../lib/analytics/stats';
import { getSgpaDelta } from '../../lib/analytics/derivedColumns';
import { formatGraceText } from '../../lib/analytics/graceDisplay';

function escapeCsv(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function safeFileName(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'students';
}

function buildDrilldownExportColumns(
  rows: StudentRecord[],
  ctxCode?: SubjectCode,
): ExportColumnDef[] {
  const codes = getDatasetSubjectCodes(rows);
  const cols: ExportColumnDef[] = [
    { id: 'seatNo', label: 'Seat No', group: 'Student Details' },
    { id: 'spId', label: 'SP ID', group: 'Student Details' },
    { id: 'name', label: 'Student Name', group: 'Student Details' },
    { id: 'group', label: 'Group', group: 'Student Details' },
    { id: 'gender', label: 'Gender', group: 'Student Details' },
    { id: 'batch', label: 'Batch', group: 'Student Details' },
    { id: 'examType', label: 'Exam Type', group: 'Student Details' },
    { id: 'result', label: 'Result', group: 'Student Details' },

    { id: 'sgpa', label: 'SGPA', group: 'Overall Scores' },
    { id: 'sgpaDelta', label: 'SGPA Delta', group: 'Overall Scores' },
    { id: 'extTotal', label: 'External Total', group: 'Overall Scores' },
    { id: 'intTotal', label: 'Internal Total', group: 'Overall Scores' },
    { id: 'examTotal', label: 'Total', group: 'Overall Scores' },
    { id: 'percentage', label: '%', group: 'Overall Scores' },
    { id: 'failedSubjects', label: 'Failed Subjects', group: 'Overall Scores' },
    { id: 'absentIn', label: 'Absent In', group: 'Overall Scores' },
    { id: 'graceMarks', label: 'Grace Marks', group: 'Overall Scores' },
    { id: 'ordinance', label: 'Ordinance', group: 'Overall Scores' },
  ];

  if (ctxCode) {
    cols.push(
      { id: `ctx_ext`, label: `${ctxCode} Ext`, group: `Active Subject (${ctxCode})` },
      { id: `ctx_int`, label: `${ctxCode} Int`, group: `Active Subject (${ctxCode})` },
      { id: `ctx_gap`, label: `${ctxCode} Ext-Int`, group: `Active Subject (${ctxCode})` },
      { id: `ctx_total`, label: `${ctxCode} Total`, group: `Active Subject (${ctxCode})` },
      { id: `ctx_pct`, label: `${ctxCode} %`, group: `Active Subject (${ctxCode})` },
      { id: `ctx_grade`, label: `${ctxCode} Grade`, group: `Active Subject (${ctxCode})` },
      { id: `ctx_status`, label: `${ctxCode} Status`, group: `Active Subject (${ctxCode})` },
    );
  }

  for (const code of codes) {
    cols.push(
      { id: `sub_${code}_total`, label: `${code} Total`, group: 'All Subjects' },
      { id: `sub_${code}_pct`, label: `${code} %`, group: 'All Subjects' },
    );
  }

  return cols;
}

function getExportCellValue(
  s: StudentRecord,
  colId: string,
  ctxCode?: SubjectCode,
  forPdf = false,
): string {
  const dash = forPdf ? '-' : '';
  const d = getSgpaDelta(s);
  switch (colId) {
    case 'seatNo': return s.seatNo;
    case 'spId': return s.spId;
    case 'name': return s.name;
    case 'group': return s.group;
    case 'gender': return s.gender;
    case 'batch': return s.batch;
    case 'examType': return s.examType;
    case 'result': return s.result;
    case 'sgpa': return s.sgpaRaw || dash;
    case 'sgpaDelta': return d !== null ? `${d >= 0 ? '+' : ''}${d.toFixed(2)}` : dash;
    case 'extTotal': return s.externalTotal.raw || dash;
    case 'intTotal': return s.internalTotal.raw || dash;
    case 'examTotal': return s.examTotal.raw || dash;
    case 'percentage': return s.percentage !== null ? formatPercent(s.percentage) : dash;
    case 'failedSubjects': return s.failedSubjectsRaw || dash;
    case 'absentIn': {
      const sum = getAbsentSubjectSummary(s);
      if (sum.subjectCount === 0) return dash;
      return sum.isAll ? `All (${sum.components.join(', ')})` : `${sum.subjectCount} (${sum.components.join(', ')})`;
    }
    case 'graceMarks': return formatGraceText(s.graceMarks) || dash;
    case 'ordinance': return s.ordinance || dash;
    case 'ctx_ext': return ctxCode ? (s.subjects[ctxCode]?.ext.raw || dash) : dash;
    case 'ctx_int': return ctxCode ? (s.subjects[ctxCode]?.int.raw || dash) : dash;
    case 'ctx_gap': {
      if (!ctxCode) return dash;
      const e = s.subjects[ctxCode]?.ext.num ?? null;
      const i = s.subjects[ctxCode]?.int.num ?? null;
      if (e === null || i === null) return dash;
      const g = e - i;
      return g >= 0 ? `+${g}` : String(g);
    }
    case 'ctx_total': return ctxCode ? (s.subjects[ctxCode]?.total.raw || dash) : dash;
    case 'ctx_pct': {
      const p = ctxCode ? s.subjects[ctxCode]?.percentage ?? null : null;
      return p !== null ? formatPercent(p) : dash;
    }
    case 'ctx_grade': return ctxCode ? (s.subjects[ctxCode]?.grade || dash) : dash;
    case 'ctx_status': return ctxCode ? (s.subjects[ctxCode]?.status || dash) : dash;
    default: {
      const m = colId.match(/^sub_(.+)_(total|pct)$/);
      if (m) {
        const sub = s.subjects[m[1] as SubjectCode];
        if (!sub) return dash;
        if (m[2] === 'total') return sub.total.raw || dash;
        return sub.percentage !== null ? formatPercent(sub.percentage) : dash;
      }
      return dash;
    }
  }
}

function exportDrilldownCsv(
  title: string,
  rows: StudentRecord[],
  colDefs: ExportColumnDef[],
  selectedIds: string[],
  ctxCode?: SubjectCode,
) {
  const chosen = selectedIds
    .map((id) => colDefs.find((c) => c.id === id))
    .filter((c): c is ExportColumnDef => Boolean(c));
  const lines = [
    chosen.map((c) => escapeCsv(c.label)).join(','),
    ...rows.map((s) =>
      chosen.map((c) => escapeCsv(getExportCellValue(s, c.id, ctxCode, false))).join(','),
    ),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeFileName(title)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function exportDrilldownPdf(
  title: string,
  subtitle: string | undefined,
  rows: StudentRecord[],
  colDefs: ExportColumnDef[],
  selectedIds: string[],
  ctxCode?: SubjectCode,
) {
  const chosen = selectedIds
    .map((id) => colDefs.find((c) => c.id === id))
    .filter((c): c is ExportColumnDef => Boolean(c));
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFontSize(14);
  doc.text(title, 36, 36);
  doc.setFontSize(9);
  doc.setTextColor(100);
  const meta = [subtitle, `${rows.length} students`, `${chosen.length} columns`, `Generated ${new Date().toLocaleDateString()}`]
    .filter(Boolean)
    .join(' · ');
  doc.text(meta, 36, 52);

  autoTable(doc, {
    startY: 64,
    head: [chosen.map((c) => c.label)],
    body: rows.map((s) => chosen.map((c) => getExportCellValue(s, c.id, ctxCode, true))),
    styles: { fontSize: chosen.length > 12 ? 6.5 : 8, cellPadding: 3.5 },
    headStyles: { fillColor: [30, 36, 43] },
    margin: { left: 36, right: 36 },
  });

  doc.save(`${safeFileName(title)}.pdf`);
}

type SortOption =
  | 'default'
  | 'delta_desc'
  | 'delta_asc'
  | 'sgpa_desc'
  | 'sgpa_lowest_passed'
  | 'sgpa_asc'
  | 'total_desc'
  | 'name_asc';

export function DrilldownModal({
  drilldown,
  allStudents,
  onClose,
  onViewStudent,
}: {
  drilldown: DrilldownState | null;
  allStudents: StudentRecord[];
  onClose: () => void;
  onViewStudent: (seatNo: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [genderFilter, setGenderFilter] = useState('');
  const [resultFilter, setResultFilter] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [openAbsentSeat, setOpenAbsentSeat] = useState<string | null>(null);
  const [exportFormat, setExportFormat] = useState<'csv' | 'pdf' | null>(null);

  useEffect(() => {
    setSearch('');
    setGroupFilter('');
    setGenderFilter('');
    setResultFilter('');
    setSortBy('default');
    setOpenAbsentSeat(null);
    setExportFormat(null);
  }, [drilldown]);

  const baseMatched = useMemo(() => {
    if (!drilldown) return [];
    const bySeat = new Map(allStudents.map((s) => [s.seatNo, s]));
    const ordered: StudentRecord[] = [];
    for (const seat of drilldown.seatNos) {
      const s = bySeat.get(seat);
      if (s) ordered.push(s);
    }
    return ordered;
  }, [drilldown, allStudents]);

  const groups = useMemo(
    () => Array.from(new Set(baseMatched.map((s) => s.group))).filter(Boolean).sort(),
    [baseMatched],
  );
  const genders = useMemo(
    () => Array.from(new Set(baseMatched.map((s) => s.gender))).filter(Boolean).sort(),
    [baseMatched],
  );
  const results = useMemo(
    () => Array.from(new Set(baseMatched.map((s) => s.result))).filter(Boolean).sort(),
    [baseMatched],
  );

  const matched = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = baseMatched.filter((s) => {
      if (q) {
        const hit =
          s.name.toLowerCase().includes(q) ||
          s.seatNo.toLowerCase().includes(q) ||
          s.spId.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (groupFilter && s.group !== groupFilter) return false;
      if (genderFilter && s.gender !== genderFilter) return false;
      if (resultFilter && s.result !== resultFilter) return false;
      return true;
    });

    if (sortBy === 'delta_desc') {
      return [...filtered].sort((a, b) => (getSgpaDelta(b) ?? -999) - (getSgpaDelta(a) ?? -999));
    }
    if (sortBy === 'delta_asc') {
      return [...filtered].sort((a, b) => (getSgpaDelta(a) ?? 999) - (getSgpaDelta(b) ?? 999));
    }
    if (sortBy === 'sgpa_desc') {
      return [...filtered].sort((a, b) => {
        const aPass = a.result === 'PASS' && a.sgpaNum !== null ? 1 : 0;
        const bPass = b.result === 'PASS' && b.sgpaNum !== null ? 1 : 0;
        if (aPass !== bPass) return bPass - aPass;
        return (b.sgpaNum ?? -1) - (a.sgpaNum ?? -1) || (b.examTotal.num ?? -1) - (a.examTotal.num ?? -1);
      });
    }
    if (sortBy === 'sgpa_lowest_passed') {
      return [...filtered]
        .filter((s) => s.result === 'PASS' && s.sgpaNum !== null)
        .sort((a, b) => (a.sgpaNum ?? 999) - (b.sgpaNum ?? 999) || (a.examTotal.num ?? 999) - (b.examTotal.num ?? 999));
    }
    if (sortBy === 'sgpa_asc') {
      return [...filtered].sort((a, b) => (a.sgpaNum ?? 999) - (b.sgpaNum ?? 999));
    }
    if (sortBy === 'total_desc') {
      return [...filtered].sort((a, b) => (b.examTotal.num ?? -1) - (a.examTotal.num ?? -1));
    }
    if (sortBy === 'name_asc') {
      return [...filtered].sort((a, b) => a.name.localeCompare(b.name));
    }
    return filtered;
  }, [baseMatched, search, groupFilter, genderFilter, resultFilter, sortBy]);

  const hasLocalFilter = Boolean(search.trim() || groupFilter || genderFilter || resultFilter || sortBy !== 'default');
  const ctx: DrilldownContext | undefined = drilldown?.context;
  const ctxCode = ctx?.subjectCode as SubjectCode | undefined;

  const showDeltaCol = useMemo(
    () => !ctx && matched.some((s) => getSgpaDelta(s) !== null),
    [ctx, matched],
  );
  const showAbsentCol = useMemo(() => {
    if (ctx?.type === 'absent') return true;
    if (ctx) return false;
    const titleLower = (drilldown?.title ?? '').trim().toLowerCase();
    if (titleLower === 'all students') return false;
    return matched.some((s) => {
      const r = s.result.trim().toUpperCase();
      return (
        (r === 'FAIL' || r === 'ABSENT' || r === 'WITHDRAWN') &&
        getAbsentSubjectComponents(s).length > 0
      );
    });
  }, [ctx, drilldown?.title, matched]);
  const showGraceCols = useMemo(
    () =>
      ctx?.type === 'grace' ||
      (!ctx && matched.some((s) => s.graceMarks.trim() !== '' || s.ordinance.trim() !== '')),
    [ctx, matched],
  );

  const exportColumns = useMemo(
    () => buildDrilldownExportColumns(matched, ctxCode),
    [matched, ctxCode],
  );

  const defaultExportColumnIds = useMemo(() => {
    const ids = ['seatNo', 'spId', 'name', 'group', 'gender'];
    if (ctx && ctxCode) {
      if (ctx.type === 'ext') ids.push('ctx_ext', 'ctx_total', 'ctx_pct');
      else if (ctx.type === 'int') ids.push('ctx_int', 'ctx_total', 'ctx_pct');
      else if (ctx.type === 'gap') ids.push('ctx_ext', 'ctx_int', 'ctx_gap');
      else ids.push('ctx_total', 'ctx_pct', 'ctx_grade');
    } else {
      ids.push('sgpa');
      if (showDeltaCol) ids.push('sgpaDelta');
      ids.push('examTotal', 'percentage');
    }
    ids.push('result');
    if (showAbsentCol) ids.push('absentIn');
    if (showGraceCols) ids.push('graceMarks', 'ordinance');
    return ids;
  }, [ctx, ctxCode, showDeltaCol, showAbsentCol, showGraceCols]);

  return (
    <Modal
      open={Boolean(drilldown)}
      onClose={onClose}
      title={drilldown?.title ?? ''}
      subtitle={
        drilldown
          ? `${drilldown.subtitle ? `${drilldown.subtitle} · ` : ''}${matched.length}${matched.length !== baseMatched.length ? ` of ${baseMatched.length}` : ''} student${matched.length === 1 ? '' : 's'}`
          : undefined
      }
      maxWidth="max-w-5xl"
    >
      {baseMatched.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div className="relative w-full min-w-0 sm:w-auto sm:min-w-[190px] sm:flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter name, seat no, SP ID..."
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          {groups.length > 1 && (
            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              aria-label="Filter by group"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">All Groups</option>
              {groups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          )}

          {genders.length > 1 && (
            <select
              value={genderFilter}
              onChange={(e) => setGenderFilter(e.target.value)}
              aria-label="Filter by gender"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">All Genders</option>
              {genders.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          )}

          {results.length > 1 && (
            <select
              value={resultFilter}
              onChange={(e) => setResultFilter(e.target.value)}
              aria-label="Filter by result"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">All Results</option>
              {results.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          )}

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Sort students"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="default">Sort: Default</option>
            {showDeltaCol && <option value="delta_desc">SGPA Δ: Biggest Gain First</option>}
            {showDeltaCol && <option value="delta_asc">SGPA Δ: Biggest Drop First</option>}
            <option value="sgpa_desc">Highest Top (SGPA High → Low)</option>
            <option value="sgpa_lowest_passed">Lowest Top (Passed Only)</option>
            <option value="sgpa_asc">SGPA: Low → High (All)</option>
            <option value="total_desc">Total: High → Low</option>
            <option value="name_asc">Name: A → Z</option>
          </select>

          {hasLocalFilter && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setGroupFilter('');
                setGenderFilter('');
                setResultFilter('');
                setSortBy('default');
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}

          <button
            type="button"
            disabled={matched.length === 0}
            onClick={() => setExportFormat('csv')}
            className="inline-flex items-center gap-1 rounded-xl border border-[#d7ddd0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1e242b] hover:bg-[#eaeee6] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>

          <button
            type="button"
            disabled={matched.length === 0}
            onClick={() => setExportFormat('pdf')}
            className="inline-flex items-center gap-1 rounded-xl border border-transparent bg-[#1e242b] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2c343e] disabled:opacity-50 dark:border-blue-600 dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            <FileText className="h-3.5 w-3.5" />
            PDF
          </button>
        </div>
      )}

      {matched.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">No students match this selection.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#dfe5d9] bg-white/70 dark:rounded-lg dark:border-slate-700 dark:bg-transparent">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#eaeee6] uppercase text-[#5c6670] dark:bg-slate-800 dark:text-slate-400">
              <tr>
                <th className="whitespace-nowrap px-3 py-2.5">Seat No</th>
                <th className="whitespace-nowrap px-3 py-2.5">SP ID</th>
                <th className="whitespace-nowrap px-3 py-2.5">Student Name</th>
                <th className="whitespace-nowrap px-3 py-2.5">Group</th>
                <th className="whitespace-nowrap px-3 py-2.5">Gender</th>
                {ctx && ctxCode ? (
                  <>
                    {ctx.type === 'ext' && (
                      <>
                        <th className="whitespace-nowrap px-3 py-2.5 text-right">{ctxCode} Ext</th>
                        <th className="whitespace-nowrap px-3 py-2.5 text-right">{ctxCode} Total</th>
                        <th className="whitespace-nowrap px-3 py-2.5 text-right">{ctxCode} %</th>
                      </>
                    )}
                    {ctx.type === 'int' && (
                      <>
                        <th className="whitespace-nowrap px-3 py-2.5 text-right">{ctxCode} Int</th>
                        <th className="whitespace-nowrap px-3 py-2.5 text-right">{ctxCode} Total</th>
                        <th className="whitespace-nowrap px-3 py-2.5 text-right">{ctxCode} %</th>
                      </>
                    )}
                    {ctx.type === 'gap' && (
                      <>
                        <th className="whitespace-nowrap px-3 py-2.5 text-right">{ctxCode} Ext</th>
                        <th className="whitespace-nowrap px-3 py-2.5 text-right">{ctxCode} Int</th>
                        <th className="whitespace-nowrap px-3 py-2.5 text-right">Ext − Int</th>
                      </>
                    )}
                    {(ctx.type === 'subject' || ctx.type === 'grace' || ctx.type === 'absent') && (
                      <>
                        <th className="whitespace-nowrap px-3 py-2.5 text-right">{ctxCode} Total</th>
                        <th className="whitespace-nowrap px-3 py-2.5 text-right">{ctxCode} %</th>
                        <th className="whitespace-nowrap px-3 py-2.5 text-center">Grade</th>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">SGPA</th>
                    {showDeltaCol && <th className="whitespace-nowrap px-3 py-2.5 text-right">SGPA Δ</th>}
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">Total</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">%</th>
                  </>
                )}
                <th className="whitespace-nowrap px-3 py-2.5 text-center">Result</th>
                {showAbsentCol && <th className="whitespace-nowrap px-3 py-2.5 text-center">Absent In</th>}
                {showGraceCols && <th className="whitespace-nowrap px-3 py-2.5">Grace / Ordinance</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e6ebe0] dark:divide-slate-800">
              {matched.map((s) => {
                const delta = getSgpaDelta(s);
                const rUpper = s.result.trim().toUpperCase();
                const canShowAbsent = rUpper === 'FAIL' || rUpper === 'ABSENT' || rUpper === 'WITHDRAWN';
                const absentSummary = showAbsentCol && canShowAbsent ? getAbsentSubjectSummary(s) : null;
                return (
                <tr
                  key={s.seatNo}
                  onClick={() => {
                    onClose();
                    onViewStudent(s.seatNo);
                  }}
                  className="cursor-pointer hover:bg-[#bcdbfa]/30 dark:hover:bg-slate-800/60"
                >
                  <td className="px-3 py-2 font-mono">{s.seatNo}</td>
                  <td className="px-3 py-2 font-mono text-[#5c6670] dark:text-slate-500">{s.spId}</td>
                  <td className="px-3 py-2 font-semibold text-[#5880da] dark:text-blue-400">
                    {s.name}
                  </td>
                  <td className="px-3 py-2">
                    <GroupBadge group={s.group} />
                  </td>
                  <td className="px-3 py-2">{s.gender}</td>
                  {ctx && ctxCode ? (() => {
                    const sub = s.subjects[ctxCode];
                    const extN = sub?.ext.num ?? null;
                    const intN = sub?.int.num ?? null;
                    const gapN = extN !== null && intN !== null ? extN - intN : null;
                    if (ctx.type === 'ext') {
                      return (
                        <>
                          <td className="px-3 py-2 text-right font-bold tabular-nums text-[#5880da] dark:text-sky-400">{sub?.ext.raw || '—'}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{sub?.total.raw || '—'}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{formatPercent(sub?.percentage ?? null)}</td>
                        </>
                      );
                    }
                    if (ctx.type === 'int') {
                      return (
                        <>
                          <td className="px-3 py-2 text-right font-bold tabular-nums text-[#5880da] dark:text-sky-400">{sub?.int.raw || '—'}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{sub?.total.raw || '—'}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{formatPercent(sub?.percentage ?? null)}</td>
                        </>
                      );
                    }
                    if (ctx.type === 'gap') {
                      return (
                        <>
                          <td className="px-3 py-2 text-right tabular-nums">{sub?.ext.raw || '—'}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{sub?.int.raw || '—'}</td>
                          <td className="px-3 py-2 text-right font-bold tabular-nums">
                            {gapN === null ? (
                              <span className="font-normal text-slate-400">—</span>
                            ) : (
                              <span className={gapN >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                                {gapN >= 0 ? `+${gapN}` : gapN}
                              </span>
                            )}
                          </td>
                        </>
                      );
                    }
                    return (
                      <>
                        <td className="px-3 py-2 text-right font-bold tabular-nums">
                          {sub?.total.raw || '—'}{sub ? ` / ${sub.maxMarks}` : ''}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatPercent(sub?.percentage ?? null)}</td>
                        <td className="px-3 py-2 text-center font-semibold">{sub?.grade || '—'}</td>
                      </>
                    );
                  })() : (
                    <>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {s.sgpaRaw || '—'}
                      </td>
                      {showDeltaCol && (
                        <td className="px-3 py-2 text-right font-bold tabular-nums whitespace-nowrap">
                          {delta === null ? (
                            <span className="font-normal text-slate-400">—</span>
                          ) : delta > 0 ? (
                            <span className="text-emerald-700 dark:text-emerald-400">
                              +{delta.toFixed(2)}
                            </span>
                          ) : delta < 0 ? (
                            <span className="text-red-600 dark:text-rose-400">
                              {delta.toFixed(2)}
                            </span>
                          ) : (
                            <span className="text-slate-500">0.00</span>
                          )}
                        </td>
                      )}
                      <td className="px-3 py-2 text-right tabular-nums">{s.examTotal.raw || '—'}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatPercent(s.percentage)}</td>
                    </>
                  )}
                  <td className="px-3 py-2 text-center">
                    <ResultBadge result={s.result} />
                  </td>
                  {showAbsentCol && (
                    <td className="relative px-3 py-2 text-center text-[11px] whitespace-nowrap">
                      {absentSummary && absentSummary.subjectCount > 0 ? (
                        <div className="group relative inline-block">
                          <button
                            type="button"
                            title={absentSummary.components.join(', ')}
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenAbsentSeat((prev) => (prev === s.seatNo ? null : s.seatNo));
                            }}
                            className="inline-flex min-w-[2.25rem] items-center justify-center rounded-full bg-[#f5d64e]/85 px-2.5 py-0.5 text-[11px] font-bold text-[#1e242b] transition-colors hover:bg-[#f5d64e] dark:bg-amber-900/60 dark:text-amber-200 dark:hover:bg-amber-800/80"
                          >
                            {absentSummary.label}
                          </button>

                          {/* Shows on hover OR click */}
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className={`absolute bottom-7 right-0 z-50 w-56 rounded-xl border border-white/80 bg-[#f7f9f5]/70 p-2.5 text-left text-[11px] shadow-[0_12px_32px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-xl backdrop-saturate-150 dark:border-white/15 dark:bg-slate-900/65 dark:shadow-[0_14px_36px_rgba(0,0,0,0.45)] ${
                              openAbsentSeat === s.seatNo
                                ? 'block'
                                : 'pointer-events-none hidden group-hover:block'
                            }`}
                          >
                            <div className="mb-1 flex items-center justify-between font-bold text-[#1e242b] dark:text-slate-100">
                              <span>
                                Absent in {absentSummary.isAll ? `All (${absentSummary.totalSubjects})` : `${absentSummary.subjectCount} subject${absentSummary.subjectCount === 1 ? '' : 's'}`}
                              </span>
                            </div>
                            <div className="whitespace-normal leading-relaxed text-[#5c6670] dark:text-slate-300">
                              {absentSummary.components.join(', ')}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  )}
                  {showGraceCols && (
                    <td className="px-3 py-2 text-[11px] whitespace-nowrap">
                      {s.graceMarks.trim() && (
                        <span className="font-medium text-amber-600 dark:text-amber-400">
                          {formatGraceText(s.graceMarks)}
                        </span>
                      )}
                      {s.graceMarks.trim() && s.ordinance.trim() && (
                        <span className="mx-1 text-slate-400">·</span>
                      )}
                      {s.ordinance.trim() && (
                        <span className="font-medium text-violet-600 dark:text-violet-400">
                          {s.ordinance}
                        </span>
                      )}
                      {!s.graceMarks.trim() && !s.ordinance.trim() && (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  )}
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <ExportColumnPickerModal
        open={exportFormat !== null}
        format={exportFormat ?? 'csv'}
        title={`${drilldown?.title ?? 'Students'} (${matched.length} rows)`}
        columns={exportColumns}
        defaultColumnIds={defaultExportColumnIds}
        onClose={() => setExportFormat(null)}
        onConfirm={(selectedIds) => {
          if (exportFormat === 'csv') {
            exportDrilldownCsv(
              drilldown?.title ?? 'students',
              matched,
              exportColumns,
              selectedIds,
              ctxCode,
            );
          } else if (exportFormat === 'pdf') {
            exportDrilldownPdf(
              drilldown?.title ?? 'Students',
              drilldown?.subtitle,
              matched,
              exportColumns,
              selectedIds,
              ctxCode,
            );
          }
        }}
      />
    </Modal>
  );
}
