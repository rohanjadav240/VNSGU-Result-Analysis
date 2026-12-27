import { useMemo, useState } from 'react';
import { Printer, FileText, Search, AlertTriangle, Award } from 'lucide-react';
import { getDatasetSubjectCodes } from '../types/student';
import { useData } from '../context/DataContext';
import { useFilters } from '../context/FilterContext';
import { computeAllSubjectStats } from '../lib/analytics/subjectStats';
import { getWeakSubjectsForStudent } from '../lib/analytics/risk';
import { formatGraceText, getGraceMarkMap } from '../lib/analytics/graceDisplay';
import { formatNumber, formatPercent } from '../lib/analytics/stats';
import { Button, Card, EmptyState, GroupBadge, ResultBadge } from '../components/ui';
import { EChartWrapper } from '../components/charts/EChartWrapper';
import { exportSingleReportCardPdf } from '../lib/exports/reportCardPdf';
import type { AppPage } from '../types/filters';

export function StudentProfilePage({
  selectedSeatNo,
  onSelectStudent,
  onNavigate,
}: {
  selectedSeatNo: string | null;
  onSelectStudent: (seatNo: string) => void;
  onNavigate: (page: AppPage) => void;
}) {
  const { dataset } = useData();
  const { overallRankMap, groupRankMaps } = useFilters();
  const [query, setQuery] = useState('');

  const allStudents = dataset?.students ?? [];
  const student = useMemo(() => {
    if (selectedSeatNo) {
      return allStudents.find((s) => s.seatNo === selectedSeatNo) ?? allStudents[0] ?? null;
    }
    return allStudents[0] ?? null;
  }, [allStudents, selectedSeatNo]);

  const searchMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return allStudents
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.seatNo.toLowerCase().includes(q) ||
          s.spId.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [allStudents, query]);

  const groupSubjectStats = useMemo(() => {
    if (!student) return [];
    return computeAllSubjectStats(allStudents, student.group);
  }, [allStudents, student]);

  if (!student) {
    return (
      <EmptyState
        title="No student selected"
        description="Upload a result file first to inspect individual student report cards."
        onUploadClick={() => onNavigate('upload')}
      />
    );
  }

  const activeCodes = getDatasetSubjectCodes([student]);
  const graceMap = getGraceMarkMap(student);
  const overallRank = overallRankMap.get(student.seatNo);
  const groupRank = groupRankMaps[student.group]?.get(student.seatNo);
  const weakSubjects = getWeakSubjectsForStudent(student);

  const comparisonOption = {
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0 },
    grid: { top: 24, left: 45, right: 16, bottom: 52 },
    xAxis: {
      type: 'category',
      data: activeCodes.map((c) => c),
    },
    yAxis: {
      type: 'value',
      max: 100,
      axisLabel: { formatter: '{value}%' },
    },
    series: [
      {
        name: 'Student %',
        type: 'bar',
        data: activeCodes.map((c) =>
          student.subjects[c]?.percentage !== null && student.subjects[c]?.percentage !== undefined
            ? Number(student.subjects[c].percentage!.toFixed(1))
            : null,
        ),
        itemStyle: { color: '#2563eb', borderRadius: [4, 4, 0, 0] },
      },
      {
        name: `${student.group} Avg %`,
        type: 'line',
        smooth: true,
        data: activeCodes.map((c) => {
          const st = groupSubjectStats.find((x) => x.code === c);
          return st?.avgPercentage !== null && st?.avgPercentage !== undefined
            ? Number(st.avgPercentage.toFixed(1))
            : null;
        }),
        itemStyle: { color: '#10b981' },
        lineStyle: { width: 2.5 },
      },
    ],
  };

  const trendOption = {
    tooltip: { trigger: 'axis' },
    grid: { top: 24, left: 45, right: 20, bottom: 32 },
    xAxis: {
      type: 'category',
      data: student.semesters.map((s) => `Sem ${s.semester}`),
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 10,
    },
    series: [
      {
        name: 'SGPA',
        type: 'line',
        data: student.semesters.map((s) => s.sgpaNum),
        connectNulls: false,
        symbolSize: 9,
        itemStyle: { color: '#6366f1' },
        lineStyle: { width: 3 },
      },
    ],
  };

  return (
    <div className="space-y-5">
      {/* Selector & actions (hidden when printing) */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Switch student by name, seat no, or SP ID..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          {searchMatches.length > 0 && (
            <div className="absolute left-0 right-0 top-11 z-40 rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              {searchMatches.map((m) => (
                <button
                  key={m.seatNo}
                  onClick={() => {
                    onSelectStudent(m.seatNo);
                    setQuery('');
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <span className="font-medium">{m.name}</span>
                  <span className="font-mono text-slate-500">
                    {m.seatNo} · {m.result}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
          <Button size="sm" className="flex-1 sm:flex-none" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            Print Report Card
          </Button>
          <Button
            size="sm"
            className="flex-1 sm:flex-none"
            variant="primary"
            onClick={() =>
              exportSingleReportCardPdf(student, {
                overallRank,
                groupRank,
                groupSubjectStats,
              })
            }
          >
            <FileText className="h-3.5 w-3.5" />
            Download PDF
          </Button>
        </div>
      </div>

      {/* Printable report card */}
      <Card className="print-card overflow-hidden p-6">
        <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-center text-xs font-semibold text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
          Unofficial - generated from uploaded data
        </div>

        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-start dark:border-slate-700">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              {student.name}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
              <span>Seat No: <strong className="font-mono">{student.seatNo}</strong></span>
              <span>SP ID: <strong className="font-mono">{student.spId}</strong></span>
              <span>Gender: <strong>{student.gender}</strong></span>
              <span>Batch: <strong>{student.batch}</strong></span>
              <span>Exam Type: <strong>{student.examType}</strong></span>
              <GroupBadge group={student.group} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <ResultBadge result={student.result} />
            <div className="rounded-lg bg-slate-100 px-3 py-2 text-center dark:bg-slate-800">
              <div className="text-[10px] uppercase text-slate-500">SGPA</div>
              <div className="text-lg font-bold tabular-nums">{student.sgpaRaw || '—'}</div>
            </div>
            <div className="rounded-lg bg-slate-100 px-3 py-2 text-center dark:bg-slate-800">
              <div className="text-[10px] uppercase text-slate-500">Total</div>
              <div className="text-lg font-bold tabular-nums">
                {student.examTotal.raw || '—'}
                <span className="text-xs font-normal text-slate-500">/550</span>
              </div>
            </div>
            <div className="rounded-lg bg-slate-100 px-3 py-2 text-center dark:bg-slate-800">
              <div className="text-[10px] uppercase text-slate-500">Percentage</div>
              <div className="text-lg font-bold tabular-nums">
                {formatPercent(student.percentage)}
              </div>
            </div>
            <div className="rounded-lg bg-blue-50 px-3 py-2 text-center dark:bg-blue-900/30">
              <div className="text-[10px] uppercase text-blue-600 dark:text-blue-400">Rank</div>
              <div className="flex items-center gap-1 text-lg font-bold tabular-nums text-blue-700 dark:text-blue-300">
                <Award className="h-4 w-4" />
                {overallRank ? `#${overallRank}` : '—'}
              </div>
              {groupRank && (
                <div className="text-[10px] text-blue-600/80 dark:text-blue-300/80">
                  Group #{groupRank}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Subject Marks Table */}
        <div className="mt-5">
          <h3 className="mb-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            Subject Marks Breakdown ({student.group})
          </h3>
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Subject Name</th>
                  <th className="px-3 py-2 text-right">Ext TH</th>
                  <th className="px-3 py-2 text-right">Ext PR</th>
                  <th className="px-3 py-2 text-right">Ext</th>
                  <th className="px-3 py-2 text-right">Int TH</th>
                  <th className="px-3 py-2 text-right">Int PR</th>
                  <th className="px-3 py-2 text-right">Int</th>
                  <th className="px-3 py-2 text-right">Total</th>
                  <th className="px-3 py-2 text-right">%</th>
                  <th className="px-3 py-2 text-right">Grp Avg %</th>
                  <th className="px-3 py-2 text-center">Grade</th>
                  <th className="px-3 py-2 text-right">GP</th>
                  <th className="px-3 py-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeCodes.map((code) => {
                  const sub = student.subjects[code];
                  if (!sub) return null;
                  const grp = groupSubjectStats.find((x) => x.code === code);
                  const isFail = sub.status.toUpperCase() === 'FAIL';
                  const renderMark = (key: 'extTh' | 'extPr' | 'ext' | 'intTh' | 'intPr' | 'int' | 'total', raw?: string) => {
                    const grace = graceMap[`${code}:${key}`];
                    if (grace) {
                      return (
                        <span
                          className="font-semibold text-amber-600 dark:text-amber-400"
                          title={`PDF notation: ${grace}`}
                        >
                          {grace}
                        </span>
                      );
                    }
                    return raw || '—';
                  };
                  return (
                    <tr
                      key={code}
                      className={isFail ? 'bg-red-50/60 dark:bg-red-950/20' : ''}
                    >
                      <td className="px-3 py-2 font-mono font-semibold">{code}</td>
                      <td className="px-3 py-2 font-medium">{sub.name}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{renderMark('extTh', sub.extTh?.raw)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{renderMark('extPr', sub.extPr?.raw)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{renderMark('ext', sub.ext.raw)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{renderMark('intTh', sub.intTh?.raw)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{renderMark('intPr', sub.intPr?.raw)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{renderMark('int', sub.int.raw)}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {renderMark('total', sub.total.raw)} / {sub.maxMarks}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatPercent(sub.percentage, 1)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-500">
                        {formatPercent(grp?.avgPercentage ?? null, 1)}
                      </td>
                      <td className="px-3 py-2 text-center font-semibold">{sub.grade || '—'}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{sub.gp.raw || '—'}</td>
                      <td className="px-3 py-2 text-center">
                        <span
                          className={`font-semibold ${
                            isFail
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {sub.status || '—'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Weak subjects + Grace Marks / Notes */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-700">
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Weak / Attention Subjects
            </h4>
            {weakSubjects.length === 0 ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-400">
                No weak subjects detected (all subjects passed with 60%+).
              </p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {weakSubjects.map((w) => (
                  <li key={w.code} className="flex items-center justify-between">
                    <span>
                      <strong>{w.code}</strong>: {w.name}
                    </span>
                    <span
                      className={`font-semibold tabular-nums ${
                        w.status.toUpperCase() === 'FAIL'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {w.total.raw || '—'}/{w.maxMarks} ({w.status || '—'})
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 p-4 text-xs dark:border-slate-700">
            <h4 className="mb-2 font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Additional Record Notes
            </h4>
            <div className="space-y-1.5 text-slate-700 dark:text-slate-300">
              <div>
                External / Internal Total: <strong>{student.externalTotal.raw || '—'}</strong> /{' '}
                <strong>{student.internalTotal.raw || '—'}</strong>
              </div>
              <div>
                Grace Marks:{' '}
                <strong className={student.graceMarks ? 'text-amber-600 dark:text-amber-400' : ''}>
                  {formatGraceText(student.graceMarks) || 'None'}
                </strong>
              </div>
              <div>
                Ordinance:{' '}
                <strong className={student.ordinance ? 'text-violet-600 dark:text-violet-400' : ''}>
                  {student.ordinance || 'None'}
                </strong>
              </div>
              <div>
                Failed Subjects: <strong>{student.failedSubjectsRaw || 'None'}</strong>
              </div>
              {student.pdfPage && (
                <div>
                  Source PDF Page: <strong>{student.pdfPage}</strong>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Connected / Merged Extra Details */}
        {student.extraFields && Object.values(student.extraFields).some((v) => v && v.trim() !== '') && (
          <div className="mt-5 rounded-lg border border-[#a9ccf5]/70 bg-[#bcdbfa]/20 p-4 text-xs dark:border-sky-400/25 dark:bg-sky-500/10">
            <h4 className="mb-2.5 font-bold uppercase tracking-wide text-[#1e242b] dark:text-sky-200">
              Connected File Details
            </h4>
            <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(student.extraFields)
                .filter(([, val]) => val && val.trim() !== '')
                .map(([key, val]) => (
                  <div key={key} className="flex flex-col border-b border-slate-200/70 pb-1.5 dark:border-white/10">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {key}
                    </span>
                    <span className="break-words font-medium text-slate-800 dark:text-slate-100">
                      {val}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Charts */}
        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-700">
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Student vs {student.group} Average (%)
            </h4>
            <EChartWrapper option={comparisonOption} height={260} />
          </div>

          <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-700">
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Semester SGPA Trend
            </h4>
            <EChartWrapper option={trendOption} height={260} />
            <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-500">
              {student.semesters.map((s) => (
                <span key={s.semester} className="rounded bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                  S{s.semester}: <strong>{s.sgpaRaw || '—'}</strong> (Seat {s.seatNo || '—'})
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 text-[11px] text-slate-400">
          Semester Avg Summary: {formatNumber(student.semesters.filter((x) => x.sgpaNum !== null).reduce((a, b) => a + (b.sgpaNum ?? 0), 0) / Math.max(1, student.semesters.filter((x) => x.sgpaNum !== null).length))} across numeric semesters.
        </div>
      </Card>
    </div>
  );
}
