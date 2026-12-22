import { useMemo, useState } from 'react';
import { AlertTriangle, Download, FileText, TrendingDown, ShieldAlert, Search, X } from 'lucide-react';
import { useFilters } from '../context/FilterContext';
import {
  getBacklogStudents,
  getFailedSubjectBreakdown,
  getFallingSgpaStudents,
  getNearFailEntries,
} from '../lib/analytics/risk';
import { formatNumber } from '../lib/analytics/stats';
import { formatGraceText } from '../lib/analytics/graceDisplay';
import { Button, Card, EmptyState, GroupBadge, ResultBadge } from '../components/ui';
import { exportRiskExcel } from '../lib/exports/excelExport';
import { exportRiskPdf } from '../lib/exports/pdfExport';
import type { AppPage } from '../types/filters';

type RiskTab = 'backlogs' | 'subjects' | 'nearFail' | 'falling';

export function FailAtRiskPage({
  onNavigate,
  onSelectStudent,
}: {
  onNavigate: (page: AppPage) => void;
  onSelectStudent: (seatNo: string) => void;
}) {
  const { filteredStudents, filters, pageState, updatePageState } = useFilters();
  const [search, setSearch] = useState('');
  const [selectedSeat, setSelectedSeat] = useState<string | null>(null);
  const tab = pageState.riskTab;
  const setTab = (v: RiskTab) => updatePageState({ riskTab: v });

  const selectedStudent = useMemo(
    () => (selectedSeat ? filteredStudents.find((s) => s.seatNo === selectedSeat) ?? null : null),
    [filteredStudents, selectedSeat],
  );

  const searchSuggestions = useMemo(() => {
    if (selectedStudent) return [];
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return filteredStudents
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.seatNo.toLowerCase().includes(q) ||
          s.spId.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [filteredStudents, search, selectedStudent]);

  const scopedStudents = useMemo(() => {
    if (selectedStudent) return [selectedStudent];
    const q = search.trim().toLowerCase();
    if (!q) return filteredStudents;
    return filteredStudents.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.seatNo.toLowerCase().includes(q) ||
        s.spId.toLowerCase().includes(q),
    );
  }, [filteredStudents, search, selectedStudent]);

  const backlogs = useMemo(() => getBacklogStudents(scopedStudents), [scopedStudents]);
  const failedSubjects = useMemo(
    () => getFailedSubjectBreakdown(scopedStudents),
    [scopedStudents],
  );
  const nearFail = useMemo(() => getNearFailEntries(scopedStudents, 3), [scopedStudents]);
  const falling = useMemo(() => getFallingSgpaStudents(scopedStudents), [scopedStudents]);

  if (filteredStudents.length === 0) {
    return (
      <EmptyState
        title="No data to analyze"
        description="Upload a result file or clear active filters to view backlog and at-risk lists."
        onUploadClick={() => onNavigate('upload')}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Top toolbar: Search left, Exports right (matching Student Profile layout) */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSelectedSeat(null);
              setSearch(e.target.value);
            }}
            placeholder="Search student name, seat no, or SP ID..."
            aria-label="Filter fail and at-risk records by student name, seat no, or SP ID"
            className={`w-full rounded-lg border bg-white py-2 pl-9 pr-8 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:bg-slate-800 dark:text-slate-100 ${
              selectedStudent
                ? 'border-blue-500 ring-1 ring-blue-500/30 dark:border-blue-500'
                : 'border-slate-300 dark:border-slate-700'
            }`}
          />
          {(search || selectedStudent) && (
            <button
              type="button"
              aria-label="Clear selected student"
              onClick={() => {
                setSelectedSeat(null);
                setSearch('');
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          {searchSuggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-11 z-40 rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              {searchSuggestions.map((m) => (
                <button
                  key={m.seatNo}
                  type="button"
                  onClick={() => {
                    setSelectedSeat(m.seatNo);
                    setSearch(m.name);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-blue-50 dark:hover:bg-slate-800"
                >
                  <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                    {m.name}
                  </span>
                  <span className="ml-2 shrink-0 font-mono text-slate-500">
                    {m.seatNo} · {m.group} · {m.result}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <Button
            size="sm"
            className="flex-1 sm:flex-none"
            onClick={() =>
              exportRiskExcel({ backlogs, failedSubjects, nearFail, falling }, filters)
            }
          >
            <Download className="h-3.5 w-3.5" />
            Excel
          </Button>
          <Button
            size="sm"
            className="flex-1 sm:flex-none"
            onClick={() =>
              exportRiskPdf({ backlogs, failedSubjects, nearFail, falling }, filters)
            }
          >
            <FileText className="h-3.5 w-3.5" />
            PDF
          </Button>
        </div>
      </div>

      {/* Summary tiles */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Backlog Students</span>
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-red-600 dark:text-red-400">
            {backlogs.length}
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Subject Failure Records</span>
            <ShieldAlert className="h-4 w-4 text-red-500" />
          </div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {failedSubjects.reduce((a, b) => a + b.failCount, 0)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Within 3 Marks of Failing</span>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {nearFail.length}
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Falling SGPA Trend</span>
            <TrendingDown className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {falling.length}
          </div>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['backlogs', `Backlog List (${backlogs.length})`],
            ['subjects', `Failed Subjects (${failedSubjects.length})`],
            ['nearFail', `Within 3 Marks (${nearFail.length})`],
            ['falling', `Falling SGPA (${falling.length})`],
          ] as Array<[RiskTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === id
                ? 'border-red-600 bg-red-600 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'backlogs' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Seat No</th>
                  <th className="px-4 py-2.5">Student Name</th>
                  <th className="px-4 py-2.5">Group</th>
                  <th className="px-4 py-2.5 text-center">Result</th>
                  <th className="px-4 py-2.5">SGPA</th>
                  <th className="px-4 py-2.5">Failed Subjects</th>
                  <th className="px-4 py-2.5">Grace Marks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {backlogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No backlog students in the current selection.
                    </td>
                  </tr>
                ) : (
                  backlogs.map((s) => (
                    <tr
                      key={s.seatNo}
                      onClick={() => {
                        onSelectStudent(s.seatNo);
                        onNavigate('profile');
                      }}
                      className="cursor-pointer hover:bg-red-50/40 dark:hover:bg-slate-800/50"
                    >
                      <td className="px-4 py-2.5 font-mono">{s.seatNo}</td>
                      <td className="px-4 py-2.5 font-medium text-blue-700 dark:text-blue-400">
                        {s.name}
                      </td>
                      <td className="px-4 py-2.5">
                        <GroupBadge group={s.group} />
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <ResultBadge result={s.result} />
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-red-600 dark:text-red-400">
                        {s.sgpaRaw || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-red-700 dark:text-red-300">
                        {s.failedSubjectsRaw || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">
                        {formatGraceText(s.graceMarks) || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'subjects' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Group</th>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Subject Name</th>
                  <th className="px-4 py-2.5 text-right">Fail Count</th>
                  <th className="px-4 py-2.5">Seat Nos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {failedSubjects.map((fs) => (
                  <tr key={`${fs.group}-${fs.code}`}>
                    <td className="px-4 py-2.5">
                      <GroupBadge group={fs.group} />
                    </td>
                    <td className="px-4 py-2.5 font-mono font-semibold">{fs.code}</td>
                    <td className="px-4 py-2.5 font-medium">{fs.subjectName}</td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums text-red-600 dark:text-red-400">
                      {fs.failCount}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-600 dark:text-slate-400">
                      {fs.students.map((s) => s.seatNo).join(', ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'nearFail' && (
        <Card className="overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-700">
            Showing passed subjects with total marks within 3 marks above threshold (36/100 or 18/50).
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Seat No</th>
                  <th className="px-4 py-2.5">Student Name</th>
                  <th className="px-4 py-2.5">Subject</th>
                  <th className="px-4 py-2.5 text-right">Marks</th>
                  <th className="px-4 py-2.5 text-right">Threshold</th>
                  <th className="px-4 py-2.5 text-right">Margin</th>
                  <th className="px-4 py-2.5">Grace Marks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {nearFail.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No students are within 3 marks of failing.
                    </td>
                  </tr>
                ) : (
                  nearFail.map((nf, i) => (
                    <tr
                      key={`${nf.student.seatNo}-${nf.code}-${i}`}
                      onClick={() => {
                        onSelectStudent(nf.student.seatNo);
                        onNavigate('profile');
                      }}
                      className="cursor-pointer hover:bg-amber-50/40 dark:hover:bg-slate-800/50"
                    >
                      <td className="px-4 py-2.5 font-mono">{nf.student.seatNo}</td>
                      <td className="px-4 py-2.5 font-medium text-blue-700 dark:text-blue-400">
                        {nf.student.name}
                      </td>
                      <td className="px-4 py-2.5">
                        <strong>{nf.code}</strong>: {nf.subjectName}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                        {nf.marks} / {nf.maxMarks}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-500">
                        {nf.threshold}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums text-amber-600 dark:text-amber-400">
                        +{nf.margin}
                      </td>
                      <td className="px-4 py-2.5">{formatGraceText(nf.graceMarks) || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'falling' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Seat No</th>
                  <th className="px-4 py-2.5">Student Name</th>
                  <th className="px-4 py-2.5">Group</th>
                  <th className="px-4 py-2.5">Trend</th>
                  <th className="px-4 py-2.5 text-right">Previous</th>
                  <th className="px-4 py-2.5 text-right">Latest</th>
                  <th className="px-4 py-2.5 text-right">Drop from Peak</th>
                  <th className="px-4 py-2.5">History</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {falling.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      No falling SGPA trends detected.
                    </td>
                  </tr>
                ) : (
                  falling.map((f) => (
                    <tr
                      key={f.student.seatNo}
                      onClick={() => {
                        onSelectStudent(f.student.seatNo);
                        onNavigate('profile');
                      }}
                      className="cursor-pointer hover:bg-amber-50/40 dark:hover:bg-slate-800/50"
                    >
                      <td className="px-4 py-2.5 font-mono">{f.student.seatNo}</td>
                      <td className="px-4 py-2.5 font-medium text-blue-700 dark:text-blue-400">
                        {f.student.name}
                      </td>
                      <td className="px-4 py-2.5">
                        <GroupBadge group={f.student.group} />
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            f.trend === 'Consecutive drop'
                              ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                          }`}
                        >
                          {f.trend}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatNumber(f.previousSgpa)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-red-600 dark:text-red-400">
                        {formatNumber(f.latestSgpa)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                        -{formatNumber(f.drop)}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                        {f.validSemesters.map((v) => `S${v.semester}:${v.sgpa.toFixed(2)}`).join(' → ')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
