import { useMemo, useState } from 'react';
import { BarChart3, Download, Info, Users } from 'lucide-react';
import type { ParsedDataset, StudentRecord } from '../../types/student';
import type { DrilldownState } from '../../types/filters';
import {
  type CrossTabResult,
  type GroupMetricRow,
  buildGroupMetrics,
  computeConnectedAnalytics,
} from '../../lib/merger/connectedAnalytics';
import { triggerTextDownload } from '../../lib/merger/dataMerger';
import { Button, Card } from '../ui';

type FilterMetric = 'all' | 'pass' | 'fail' | 'grace' | 'ordinance' | 'female' | 'male';

function normGender(raw: string): string {
  const u = (raw ?? '').trim().toUpperCase();
  if (!u) return 'Not Specified';
  if (u === 'F' || u.startsWith('FEM')) return 'Female';
  if (u === 'M' || u.startsWith('MAL')) return 'Male';
  return u;
}

function getSegmentVal(s: StudentRecord, raw: string): string {
  const cleaned = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (cleaned) return cleaned.toUpperCase();
  const res = String(s.result ?? '').toUpperCase();
  const matchStatus = (s.extraFields?.['MATCH STATUS'] ?? '').trim().toUpperCase();
  if (matchStatus === 'ATKT' || res === 'ATKT') return 'ATKT';
  if (matchStatus === 'WITHDRAWN' || res === 'WITHDRAWN') return 'WITHDRAWN';
  return 'Not Specified';
}

function filterByMetric(list: StudentRecord[], metric: FilterMetric): StudentRecord[] {
  switch (metric) {
    case 'pass':
      return list.filter((s) => String(s.result).toUpperCase() === 'PASS');
    case 'fail':
      return list.filter((s) => String(s.result).toUpperCase() === 'FAIL');
    case 'grace':
      return list.filter((s) => Boolean(s.graceMarks && s.graceMarks.trim() !== ''));
    case 'ordinance':
      return list.filter((s) => Boolean(s.ordinance && s.ordinance.trim() !== ''));
    case 'female':
      return list.filter((s) => normGender(s.gender || s.extraFields?.GENDER || '') === 'Female');
    case 'male':
      return list.filter((s) => normGender(s.gender || s.extraFields?.GENDER || '') === 'Male');
    default:
      return list;
  }
}

function MetricsTable({
  title,
  subtitle,
  rows,
  students,
  keyFn,
  extraField,
  showGenderSplit = false,
  onOpenDrilldown,
  onSelectStudent,
}: {
  title: string;
  subtitle?: string;
  rows: GroupMetricRow[];
  students: StudentRecord[];
  keyFn: (s: StudentRecord) => string;
  extraField?: string | null;
  showGenderSplit?: boolean;
  onOpenDrilldown?: (d: DrilldownState) => void;
  onSelectStudent?: (seatNo: string) => void;
}) {
  if (rows.length === 0) return null;

  const openBucket = (label: string, metric: FilterMetric) => {
    if (!onOpenDrilldown) return;
    const base = students.filter((s) => (keyFn(s) || 'Not Specified') === label);
    const filtered = filterByMetric(base, metric);
    const metricLabel =
      metric === 'all'
        ? 'All Students'
        : metric === 'pass'
          ? 'Passed'
          : metric === 'fail'
            ? 'Failed'
            : metric === 'grace'
              ? 'With Grace'
              : metric === 'ordinance'
                ? 'With Ordinance'
                : metric === 'female'
                  ? 'Female'
                  : 'Male';
    onOpenDrilldown({
      title: `${label} — ${metricLabel}`,
      subtitle: `${title} · ${filtered.length} student(s)`,
      seatNos: filtered.map((s) => s.seatNo),
      context: extraField ? { type: 'extra', subjectCode: '', extraField } : undefined,
    });
  };

  const clickableCls = onOpenDrilldown
    ? 'cursor-pointer rounded px-1.5 py-0.5 transition-colors hover:bg-[#bcdbfa]/60 hover:underline dark:hover:bg-sky-500/20'
    : '';

  return (
    <div className="rounded-2xl border border-[#e0e5dc] bg-white/80 p-3.5 dark:border-white/10 dark:bg-slate-900/50">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#1e242b] dark:text-slate-100">{title}</h3>
          {subtitle && <p className="text-[11px] text-[#5c6670] dark:text-slate-400">{subtitle}</p>}
        </div>
        {onOpenDrilldown && (
          <span className="text-[10px] font-medium text-[#5880da] dark:text-sky-400">
            Click any count or topper for details
          </span>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#eaeee6] text-[#1e242b] dark:bg-slate-800 dark:text-slate-200">
            <tr>
              <th className="whitespace-nowrap px-3 py-2 font-semibold">Segment</th>
              <th className="whitespace-nowrap px-3 py-2 text-right font-semibold">Students</th>
              {showGenderSplit && (
                <th className="whitespace-nowrap px-3 py-2 text-center font-semibold">F / M</th>
              )}
              <th className="whitespace-nowrap px-3 py-2 text-right font-semibold">Pass</th>
              <th className="whitespace-nowrap px-3 py-2 text-right font-semibold">Fail</th>
              <th className="whitespace-nowrap px-3 py-2 text-right font-semibold">Pass %</th>
              <th className="whitespace-nowrap px-3 py-2 text-right font-semibold">Avg SGPA</th>
              <th className="whitespace-nowrap px-3 py-2 text-right font-semibold">Avg %</th>
              <th className="whitespace-nowrap px-3 py-2 text-right font-semibold">Grace</th>
              <th className="whitespace-nowrap px-3 py-2 text-right font-semibold">Ord.</th>
              <th className="whitespace-nowrap px-3 py-2 font-semibold">Topper</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e0e5dc] dark:divide-white/5">
            {rows.map((r) => (
              <tr key={r.label} className="hover:bg-[#eaeee6]/40 dark:hover:bg-white/5">
                <td className="whitespace-nowrap px-3 py-2 font-semibold text-[#1e242b] dark:text-slate-100">
                  <button
                    type="button"
                    onClick={() => openBucket(r.label, 'all')}
                    className={`text-left ${clickableCls}`}
                  >
                    {r.label}
                  </button>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                  <button
                    type="button"
                    onClick={() => openBucket(r.label, 'all')}
                    className={`font-semibold text-[#5880da] dark:text-sky-400 ${clickableCls}`}
                  >
                    {r.count}
                  </button>
                </td>
                {showGenderSplit && (
                  <td className="whitespace-nowrap px-3 py-2 text-center text-[11px] tabular-nums text-[#5c6670] dark:text-slate-400">
                    <button
                      type="button"
                      disabled={r.femaleCount === 0}
                      onClick={() => openBucket(r.label, 'female')}
                      title={`View ${r.femaleCount} female student(s) in ${r.label}`}
                      className={`font-semibold text-pink-700 dark:text-pink-300 ${r.femaleCount > 0 ? clickableCls : 'cursor-default opacity-50'}`}
                    >
                      {r.femaleCount}
                    </button>
                    <span className="mx-0.5 text-[#9ca3af]">/</span>
                    <button
                      type="button"
                      disabled={r.maleCount === 0}
                      onClick={() => openBucket(r.label, 'male')}
                      title={`View ${r.maleCount} male student(s) in ${r.label}`}
                      className={`font-semibold text-[#5880da] dark:text-sky-300 ${r.maleCount > 0 ? clickableCls : 'cursor-default opacity-50'}`}
                    >
                      {r.maleCount}
                    </button>
                  </td>
                )}
                <td className="whitespace-nowrap px-3 py-2 text-right font-medium text-emerald-700 tabular-nums dark:text-emerald-400">
                  <button
                    type="button"
                    disabled={r.passed === 0}
                    onClick={() => openBucket(r.label, 'pass')}
                    className={`${r.passed > 0 ? clickableCls : 'cursor-default opacity-50'}`}
                  >
                    {r.passed}
                  </button>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right font-medium text-red-600 tabular-nums dark:text-red-400">
                  <button
                    type="button"
                    disabled={r.failed === 0}
                    onClick={() => openBucket(r.label, 'fail')}
                    className={`${r.failed > 0 ? clickableCls : 'cursor-default opacity-50'}`}
                  >
                    {r.failed}
                  </button>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      r.passRate >= 85
                        ? 'bg-[#c9f17e] text-[#1e242b] dark:bg-emerald-500/20 dark:text-emerald-300'
                        : r.passRate >= 65
                          ? 'bg-[#bcdbfa]/70 text-[#1e242b] dark:bg-sky-500/20 dark:text-sky-200'
                          : 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-300'
                    }`}
                  >
                    {r.passRate.toFixed(1)}%
                  </span>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                  {r.avgSgpa !== null ? r.avgSgpa.toFixed(2) : '—'}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                  {r.avgPct !== null ? `${r.avgPct.toFixed(1)}%` : '—'}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-[#5c6670] dark:text-slate-400">
                  <button
                    type="button"
                    disabled={r.withGrace === 0}
                    onClick={() => openBucket(r.label, 'grace')}
                    className={`${r.withGrace > 0 ? clickableCls : 'cursor-default opacity-50'}`}
                  >
                    {r.withGrace}
                  </button>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-[#5c6670] dark:text-slate-400">
                  <button
                    type="button"
                    disabled={r.withOrdinance === 0}
                    onClick={() => openBucket(r.label, 'ordinance')}
                    className={`${r.withOrdinance > 0 ? clickableCls : 'cursor-default opacity-50'}`}
                  >
                    {r.withOrdinance}
                  </button>
                </td>
                <td
                  className="max-w-[260px] px-3 py-2 text-[11px] text-[#5c6670] dark:text-slate-300"
                  title={`${r.topperName} (${r.topperScore})`}
                >
                  {r.toppers.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5">
                      {r.toppers.map((t, idx) => (
                        <span key={t.seatNo} className="inline-flex items-center">
                          {onSelectStudent || onOpenDrilldown ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (onSelectStudent) onSelectStudent(t.seatNo);
                                else if (onOpenDrilldown) {
                                  onOpenDrilldown({
                                    title: `Topper: ${t.name}`,
                                    subtitle: `${r.label} · ${title}`,
                                    seatNos: [t.seatNo],
                                  });
                                }
                              }}
                              className="cursor-pointer text-left font-bold text-[#5880da] hover:underline dark:text-sky-400"
                            >
                              {t.name}
                            </button>
                          ) : (
                            <strong className="text-[#1e242b] dark:text-slate-100">{t.name}</strong>
                          )}
                          {idx < r.toppers.length - 1 && <span>,</span>}
                        </span>
                      ))}
                      {r.topperScore !== '—' && <span className="whitespace-nowrap">({r.topperScore})</span>}
                    </div>
                  ) : (
                    <span>—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CrossTabTable({
  cross,
  students,
  rowKeyFn,
  colKeyFn,
  onOpenDrilldown,
}: {
  cross: CrossTabResult;
  students: StudentRecord[];
  rowKeyFn: (s: StudentRecord) => string;
  colKeyFn: (s: StudentRecord) => string;
  onOpenDrilldown?: (d: DrilldownState) => void;
}) {
  const openCell = (r: string, c: string) => {
    if (!onOpenDrilldown) return;
    const matched = students.filter(
      (s) => (rowKeyFn(s) || 'Not Specified') === r && (colKeyFn(s) || 'Not Specified') === c,
    );
    onOpenDrilldown({
      title: `${r} × ${c}`,
      subtitle: `${cross.rowLabel} × ${cross.colLabel} · ${matched.length} student(s)`,
      seatNos: matched.map((s) => s.seatNo),
    });
  };

  return (
    <div className="rounded-2xl border border-[#e0e5dc] bg-white/80 p-3.5 dark:border-white/10 dark:bg-slate-900/50">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[#1e242b] dark:text-slate-100">
          {cross.rowLabel} × {cross.colLabel}
        </h3>
        {onOpenDrilldown && (
          <span className="text-[10px] font-medium text-[#5880da] dark:text-sky-400">
            Click cell for list
          </span>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#eaeee6] text-[#1e242b] dark:bg-slate-800 dark:text-slate-200">
            <tr>
              <th className="px-3 py-2 font-semibold">{cross.rowLabel}</th>
              {cross.cols.map((c) => (
                <th key={c} className="px-3 py-2 text-center font-semibold">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e0e5dc] dark:divide-white/5">
            {cross.rows.map((r) => (
              <tr key={r}>
                <td className="px-3 py-2 font-semibold text-[#1e242b] dark:text-slate-100">{r}</td>
                {cross.cols.map((c) => {
                  const cell = cross.cells[r]?.[c];
                  if (!cell || cell.count === 0) {
                    return (
                      <td key={c} className="px-3 py-2 text-center text-[#9ca3af]">
                        —
                      </td>
                    );
                  }
                  return (
                    <td key={c} className="px-3 py-2 text-center tabular-nums">
                      <button
                        type="button"
                        onClick={() => openCell(r, c)}
                        className={`w-full rounded-lg px-2 py-1 transition-colors ${
                          onOpenDrilldown
                            ? 'cursor-pointer hover:bg-[#bcdbfa]/55 dark:hover:bg-sky-500/20'
                            : 'cursor-default'
                        }`}
                      >
                        <div className="font-bold text-[#5880da] dark:text-sky-300">{cell.count}</div>
                        <div className="text-[10px] text-[#5c6670] dark:text-slate-400">
                          {cell.passRate.toFixed(0)}% pass
                          {cell.avgPct !== null ? ` · ${cell.avgPct.toFixed(1)}%` : ''}
                        </div>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ConnectedRecordsAnalytics({
  dataset,
  title = 'Connected Records & Advanced Analysis',
  onSelectStudent,
  onOpenDrilldown,
}: {
  dataset: ParsedDataset;
  title?: string;
  onSelectStudent?: (seatNo: string) => void;
  onOpenDrilldown?: (d: DrilldownState) => void;
}) {
  const extraColumns = dataset.summary.extraColumns ?? [];
  const allAnalytics = useMemo(
    () => computeConnectedAnalytics(dataset.students, extraColumns),
    [dataset.students, extraColumns],
  );

  const [selectedDiv, setSelectedDiv] = useState<string>('ALL');
  const activeDiv =
    selectedDiv !== 'ALL' && allAnalytics.divisions.includes(selectedDiv) ? selectedDiv : 'ALL';

  const scopedStudents = useMemo(() => {
    if (activeDiv === 'ALL' || !allAnalytics.detectedDivisionCol) return dataset.students;
    const divCol = allAnalytics.detectedDivisionCol;
    return dataset.students.filter((s) => getSegmentVal(s, s.extraFields?.[divCol] ?? '') === activeDiv);
  }, [dataset.students, activeDiv, allAnalytics.detectedDivisionCol]);

  const analytics = useMemo(
    () => (activeDiv === 'ALL' ? allAnalytics : computeConnectedAnalytics(scopedStudents, extraColumns)),
    [activeDiv, allAnalytics, scopedStudents, extraColumns],
  );

  const [customCol, setCustomCol] = useState<string>('');
  const activeCustomCol =
    customCol && analytics.analyzableColumns.includes(customCol)
      ? customCol
      : analytics.analyzableColumns.find(
          (c) =>
            c !== analytics.detectedCategoryCol &&
            c !== analytics.detectedBloodGroupCol &&
            c !== analytics.detectedDivisionCol,
        ) ?? '';

  const customStats = useMemo(() => {
    if (!activeCustomCol) return [];
    return buildGroupMetrics(
      scopedStudents,
      (s) => getSegmentVal(s, s.extraFields?.[activeCustomCol] ?? ''),
    );
  }, [scopedStudents, activeCustomCol]);

  // Key extractors aligned with connectedAnalytics.ts
  const detectedGenderCol = extraColumns.find((c) => /\b(GENDER|SEX)\b/i.test(c.trim())) ?? null;
  const getGender = (s: StudentRecord) =>
    normGender(s.gender || (detectedGenderCol ? s.extraFields?.[detectedGenderCol] ?? '' : ''));
  const getDivision = (s: StudentRecord) =>
    getSegmentVal(s, allAnalytics.detectedDivisionCol ? s.extraFields?.[allAnalytics.detectedDivisionCol] ?? '' : '');
  const getCategory = (s: StudentRecord) =>
    getSegmentVal(s, analytics.detectedCategoryCol ? s.extraFields?.[analytics.detectedCategoryCol] ?? '' : '');
  const getBlood = (s: StudentRecord) =>
    getSegmentVal(s, analytics.detectedBloodGroupCol ? s.extraFields?.[analytics.detectedBloodGroupCol] ?? '' : '');
  const getGroup = (s: StudentRecord) => s.group || 'Not Specified';

  const openCoverageStudents = (connectedOnly: boolean) => {
    if (!onOpenDrilldown) return;
    const list = dataset.students.filter((s) => {
      const hasAny = Boolean(s.extraFields && Object.values(s.extraFields).some((v) => v && v.trim() !== ''));
      return connectedOnly ? hasAny : !hasAny;
    });
    onOpenDrilldown({
      title: connectedOnly ? 'Connected Students' : 'Unconnected Students (Blank Extra Data)',
      subtitle: `${list.length} of ${dataset.students.length} students`,
      seatNos: list.map((s) => s.seatNo),
    });
  };

  const openColumnCoverage = (col: string, filledOnly: boolean) => {
    if (!onOpenDrilldown) return;
    const list = dataset.students.filter((s) => {
      const hasVal = Boolean((s.extraFields?.[col] ?? '').trim() !== '');
      return filledOnly ? hasVal : !hasVal;
    });
    onOpenDrilldown({
      title: `${col} — ${filledOnly ? 'Filled' : 'Missing'}`,
      subtitle: `${list.length} of ${dataset.students.length} students`,
      seatNos: list.map((s) => s.seatNo),
      context: { type: 'extra', subjectCode: '', extraField: col },
    });
  };

  const exportAnalyticsCsv = () => {
    const lines: string[] = ['Dimension,Segment,Students,Passed,Failed,Pass %,Avg SGPA,Avg %,Grace,Ordinance,Topper,Topper Score'];
    const appendRows = (dim: string, rows: GroupMetricRow[]) => {
      for (const r of rows) {
        const vals = [
          dim,
          r.label,
          String(r.count),
          String(r.passed),
          String(r.failed),
          r.passRate.toFixed(2),
          r.avgSgpa !== null ? r.avgSgpa.toFixed(2) : '',
          r.avgPct !== null ? r.avgPct.toFixed(2) : '',
          String(r.withGrace),
          String(r.withOrdinance),
          r.topperName,
          r.topperScore,
        ];
        lines.push(vals.map((v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(','));
      }
    };
    if (allAnalytics.divisionStats.length > 0) appendRows(allAnalytics.detectedDivisionCol ?? 'Division', allAnalytics.divisionStats);
    appendRows('Gender', analytics.genderStats);
    if (analytics.categoryStats.length > 0) appendRows(analytics.detectedCategoryCol ?? 'Category', analytics.categoryStats);
    if (analytics.bloodGroupStats.length > 0) appendRows(analytics.detectedBloodGroupCol ?? 'Blood Group', analytics.bloodGroupStats);
    if (activeCustomCol && customStats.length > 0) appendRows(activeCustomCol, customStats);
    triggerTextDownload(lines.join('\r\n'), 'connected_records_analysis.csv');
  };

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-[#1e242b] dark:text-slate-100">
            <BarChart3 className="h-4 w-4 text-[#5880da] dark:text-sky-400" />
            {title}
          </h2>
          <p className="text-xs text-[#5c6670] dark:text-slate-400">
            Click any count, coverage bar, cross-tab cell, or topper name to inspect exact student details.
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={exportAnalyticsCsv}>
          <Download className="h-3.5 w-3.5" />
          Export Analysis CSV
        </Button>
      </div>

      {/* Plain-Language Explanation */}
      <div className="rounded-2xl border border-[#a9ccf5]/70 bg-[#bcdbfa]/25 p-3.5 text-xs leading-relaxed text-[#1e242b] dark:border-sky-400/25 dark:bg-sky-500/10 dark:text-sky-100">
        <div className="mb-1 flex items-center gap-1.5 font-bold">
          <Info className="h-4 w-4 text-[#5880da] dark:text-sky-400" />
          What are Connected Records? (Easy Explanation)
        </div>
        <p>
          Out of <strong>{allAnalytics.totalStudents}</strong> students,{' '}
          <button
            type="button"
            onClick={() => openCoverageStudents(true)}
            className="font-bold text-emerald-700 underline decoration-dotted hover:decoration-solid dark:text-emerald-300"
          >
            {allAnalytics.connectedCount} ({allAnalytics.coveragePct.toFixed(1)}%)
          </button>{' '}
          are connected with extra details and{' '}
          <button
            type="button"
            onClick={() => openCoverageStudents(false)}
            className="font-bold text-amber-700 underline decoration-dotted hover:decoration-solid dark:text-amber-300"
          >
            {allAnalytics.unconnectedCount}
          </button>{' '}
          still have blank extra fields. Click either number above to view those exact students.
        </p>
      </div>

      {/* Column Coverage Bars */}
      {allAnalytics.columnCoverage.length > 0 && (
        <div className="rounded-2xl border border-[#e0e5dc] bg-white/70 p-3.5 dark:border-white/10 dark:bg-slate-900/40">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#1e242b] dark:text-slate-100">
            <Users className="h-3.5 w-3.5 text-[#5880da]" />
            Connected Column Coverage ({allAnalytics.columnCoverage.length} columns — click to inspect filled or missing)
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {allAnalytics.columnCoverage.map((c) => {
              const missing = c.total - c.filled;
              return (
                <div key={c.column} className="space-y-1 rounded-lg p-1.5 transition-colors hover:bg-[#eaeee6]/60 dark:hover:bg-white/5">
                  <div className="flex items-center justify-between text-[11px]">
                    <button
                      type="button"
                      onClick={() => openColumnCoverage(c.column, true)}
                      className="truncate text-left font-semibold text-[#1e242b] hover:text-[#5880da] hover:underline dark:text-slate-200 dark:hover:text-sky-400"
                    >
                      {c.column}
                    </button>
                    <span className="ml-2 shrink-0 tabular-nums text-[#5c6670] dark:text-slate-400">
                      <button
                        type="button"
                        onClick={() => openColumnCoverage(c.column, true)}
                        className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                      >
                        {c.filled}
                      </button>
                      /{c.total}
                      {missing > 0 && (
                        <>
                          {' '}
                          (
                          <button
                            type="button"
                            onClick={() => openColumnCoverage(c.column, false)}
                            className="font-semibold text-amber-700 hover:underline dark:text-amber-400"
                          >
                            {missing} missing
                          </button>
                          )
                        </>
                      )}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#eaeee6] dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full ${
                        c.fillPct >= 90 ? 'bg-emerald-500' : c.fillPct >= 60 ? 'bg-[#5880da]' : 'bg-amber-500'
                      }`}
                      style={{ width: `${Math.min(100, c.fillPct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Division Filter Pills + Division-wise Comparison */}
      {allAnalytics.detectedDivisionCol && allAnalytics.divisionStats.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#e0e5dc] bg-[#eaeee6]/60 px-3 py-2.5 dark:border-white/10 dark:bg-slate-800/50">
            <span className="text-xs font-bold uppercase tracking-wide text-[#5c6670] dark:text-slate-300">
              Filter by Division:
            </span>
            <button
              type="button"
              onClick={() => setSelectedDiv('ALL')}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                activeDiv === 'ALL'
                  ? 'bg-[#1e242b] text-white dark:bg-sky-500/30 dark:text-sky-100'
                  : 'bg-white text-[#5c6670] hover:bg-[#bcdbfa]/50 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              All ({dataset.students.length})
            </button>
            {allAnalytics.divisionStats.map((d) => (
              <button
                key={d.label}
                type="button"
                onClick={() => setSelectedDiv(d.label)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  activeDiv === d.label
                    ? 'bg-[#5880da] text-white dark:bg-sky-500/40 dark:text-white'
                    : 'bg-white text-[#5c6670] hover:bg-[#bcdbfa]/50 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {d.label} ({d.count})
              </button>
            ))}
          </div>

          <MetricsTable
            title={`Division-wise Result Analysis (${allAnalytics.detectedDivisionCol})`}
            subtitle="Students are automatically separated using inline DIV headers (DIV-1, DIV-2, etc.) from your connected file."
            rows={allAnalytics.divisionStats}
            students={dataset.students}
            keyFn={getDivision}
            extraField={allAnalytics.detectedDivisionCol}
            showGenderSplit
            onOpenDrilldown={onOpenDrilldown}
            onSelectStudent={onSelectStudent}
          />

          {(allAnalytics.divisionByGender || allAnalytics.divisionByCategory || allAnalytics.divisionByGroup) && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {allAnalytics.divisionByGender && (
                <CrossTabTable
                  cross={allAnalytics.divisionByGender}
                  students={dataset.students}
                  rowKeyFn={getDivision}
                  colKeyFn={getGender}
                  onOpenDrilldown={onOpenDrilldown}
                />
              )}
              {allAnalytics.divisionByGroup && (
                <CrossTabTable
                  cross={allAnalytics.divisionByGroup}
                  students={dataset.students}
                  rowKeyFn={getDivision}
                  colKeyFn={getGroup}
                  onOpenDrilldown={onOpenDrilldown}
                />
              )}
              {allAnalytics.divisionByCategory && (
                <div className="lg:col-span-2">
                  <CrossTabTable
                    cross={allAnalytics.divisionByCategory}
                    students={dataset.students}
                    rowKeyFn={getDivision}
                    colKeyFn={getCategory}
                    onOpenDrilldown={onOpenDrilldown}
                  />
                </div>
              )}
            </div>
          )}

          {activeDiv !== 'ALL' && (
            <div className="rounded-2xl border border-[#e0e5dc] bg-white/80 p-3.5 dark:border-white/10 dark:bg-slate-900/50">
              <h3 className="mb-2 text-sm font-bold text-[#1e242b] dark:text-slate-100">
                Students in {activeDiv} ({scopedStudents.length})
              </h3>
              <div className="max-h-72 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[#eaeee6] text-[#1e242b] dark:bg-slate-800 dark:text-slate-200">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Seat No</th>
                      <th className="px-3 py-2 font-semibold">SP ID</th>
                      <th className="px-3 py-2 font-semibold">Student Name</th>
                      <th className="px-3 py-2 font-semibold">Group</th>
                      <th className="px-3 py-2 font-semibold">Gender</th>
                      <th className="px-3 py-2 text-right font-semibold">SGPA</th>
                      <th className="px-3 py-2 text-right font-semibold">%</th>
                      <th className="px-3 py-2 font-semibold">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e0e5dc] dark:divide-white/5">
                    {scopedStudents.map((s) => (
                      <tr key={s.seatNo} className="hover:bg-[#eaeee6]/40 dark:hover:bg-white/5">
                        <td className="px-3 py-1.5 tabular-nums">{s.seatNo}</td>
                        <td className="px-3 py-1.5 tabular-nums text-[#5c6670]">{s.spId || '—'}</td>
                        <td className="px-3 py-1.5 font-medium">
                          {onSelectStudent ? (
                            <button
                              type="button"
                              onClick={() => onSelectStudent(s.seatNo)}
                              className="cursor-pointer text-left font-semibold text-[#5880da] hover:underline dark:text-sky-400"
                            >
                              {s.name}
                            </button>
                          ) : (
                            <span className="text-[#1e242b] dark:text-slate-100">{s.name}</span>
                          )}
                        </td>
                        <td className="px-3 py-1.5">{s.group}</td>
                        <td className="px-3 py-1.5">{s.gender || '—'}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{s.sgpaRaw || '—'}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">
                          {s.percentage !== null ? `${s.percentage.toFixed(1)}%` : '—'}
                        </td>
                        <td className="px-3 py-1.5 font-semibold">{String(s.result)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Gender-wise Analysis */}
      <MetricsTable
        title="Gender-wise Result Analysis"
        subtitle="Compares pass rate, average SGPA, percentage, grace/ordinance count, and topper across genders."
        rows={analytics.genderStats}
        students={scopedStudents}
        keyFn={getGender}
        onOpenDrilldown={onOpenDrilldown}
        onSelectStudent={onSelectStudent}
      />

      {/* Category-wise Analysis */}
      {analytics.categoryStats.length > 0 && (
          <MetricsTable
            title={`Category-wise Result Analysis (${analytics.detectedCategoryCol})`}
            subtitle="Breaks down performance across categories (e.g., GENERAL, SEBC, SC, ST, EWS) with Female/Male split."
            rows={analytics.categoryStats}
            students={scopedStudents}
            keyFn={getCategory}
            extraField={analytics.detectedCategoryCol}
            showGenderSplit
            onOpenDrilldown={onOpenDrilldown}
            onSelectStudent={onSelectStudent}
          />
      )}

      {/* Cross-Tab Matrices */}
      {(analytics.categoryByGender || analytics.categoryByGroup) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {analytics.categoryByGender && (
            <CrossTabTable
              cross={analytics.categoryByGender}
              students={scopedStudents}
              rowKeyFn={getCategory}
              colKeyFn={getGender}
              onOpenDrilldown={onOpenDrilldown}
            />
          )}
          {analytics.categoryByGroup && (
            <CrossTabTable
              cross={analytics.categoryByGroup}
              students={scopedStudents}
              rowKeyFn={getCategory}
              colKeyFn={getGroup}
              onOpenDrilldown={onOpenDrilldown}
            />
          )}
        </div>
      )}

      {/* Blood Group Analysis */}
      {analytics.bloodGroupStats.length > 0 && (
        <MetricsTable
          title={`Blood Group Distribution & Results (${analytics.detectedBloodGroupCol})`}
          rows={analytics.bloodGroupStats}
          students={scopedStudents}
          keyFn={getBlood}
          extraField={analytics.detectedBloodGroupCol}
          onOpenDrilldown={onOpenDrilldown}
          onSelectStudent={onSelectStudent}
        />
      )}

      {/* Custom Any-Column Breakdown */}
      {analytics.analyzableColumns.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-semibold text-[#5c6670] dark:text-slate-400">
              Analyze any connected column:
            </label>
            <select
              value={activeCustomCol}
              onChange={(e) => setCustomCol(e.target.value)}
              className="rounded-lg border border-[#d4dacd] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1e242b] dark:border-white/15 dark:bg-slate-800 dark:text-slate-100"
            >
              {analytics.analyzableColumns.map((col) => (
                <option key={col} value={col}>
                  {col}
                </option>
              ))}
            </select>
          </div>
          {activeCustomCol && customStats.length > 0 && (
            <MetricsTable
              title={`${activeCustomCol}-wise Analysis`}
              rows={customStats}
              students={scopedStudents}
              keyFn={(s) => getSegmentVal(s, s.extraFields?.[activeCustomCol] ?? '')}
              extraField={activeCustomCol}
              showGenderSplit
              onOpenDrilldown={onOpenDrilldown}
              onSelectStudent={onSelectStudent}
            />
          )}
        </div>
      )}
    </Card>
  );
}
