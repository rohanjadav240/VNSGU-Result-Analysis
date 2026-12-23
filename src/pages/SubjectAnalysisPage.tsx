import { useMemo, useState } from 'react';
import { Download, FileText, Search, Sparkles, X } from 'lucide-react';
import { useFilters } from '../context/FilterContext';
import { computeAllSubjectStats } from '../lib/analytics/subjectStats';
import { formatNumber, formatPercent } from '../lib/analytics/stats';
import { GRADE_ORDER } from '../types/schema';
import { Button, Card, EmptyState } from '../components/ui';
import { EChartWrapper } from '../components/charts/EChartWrapper';
import { exportSubjectAnalysisExcel } from '../lib/exports/excelExport';
import { exportSubjectAnalysisPdf } from '../lib/exports/pdfExport';
import { AdvancedSubjectAnalysis } from '../components/subjects/AdvancedSubjectAnalysis';
import type { AppPage, DrilldownState } from '../types/filters';
import type { StudentRecord } from '../types/student';

export function SubjectAnalysisPage({
  onNavigate,
  onSelectStudent,
  onOpenDrilldown,
}: {
  onNavigate: (page: AppPage) => void;
  onSelectStudent: (seatNo: string) => void;
  onOpenDrilldown?: (drilldown: DrilldownState) => void;
}) {
  const { filteredStudents, filteredGroups } = useFilters();
  const [viewTab, setViewTab] = useState<'standard' | 'advanced'>('standard');
  const [search, setSearch] = useState('');
  const [selectedSeat, setSelectedSeat] = useState<string | null>(null);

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

  const activeGroups = useMemo(
    () =>
      selectedStudent
        ? filteredGroups.filter((g) => g === selectedStudent.group)
        : filteredGroups,
    [filteredGroups, selectedStudent],
  );

  if (filteredStudents.length === 0) {
    return (
      <EmptyState
        title="No subject data available"
        description="Upload a result file or clear active filters to inspect subject analysis."
        onUploadClick={() => onNavigate('upload')}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Dedicated view switcher: Standard vs Advanced Subject Analysis */}
      <div className="inline-flex rounded-xl border border-[#d7ddd0] bg-[#f7f9f5]/80 p-1 backdrop-blur-md dark:border-white/10 dark:bg-slate-900/60">
        <button
          type="button"
          onClick={() => setViewTab('standard')}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            viewTab === 'standard'
              ? 'bg-[#1e242b] text-white shadow-sm dark:bg-sky-500/25 dark:text-sky-200 dark:ring-1 dark:ring-sky-400/25'
              : 'text-[#5c6670] hover:text-[#1e242b] dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          Standard Analysis
        </button>
        <button
          type="button"
          onClick={() => setViewTab('advanced')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            viewTab === 'advanced'
              ? 'bg-[#1e242b] text-[#c9f17e] shadow-sm dark:bg-sky-500/25 dark:text-sky-200 dark:ring-1 dark:ring-sky-400/25'
              : 'text-[#5c6670] hover:text-[#1e242b] dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          Advanced Subject Analysis
        </button>
      </div>

      {viewTab === 'advanced' ? (
        <div className="space-y-6">
          {(activeGroups.length > 0 ? activeGroups : filteredGroups).map((group) => (
            <AdvancedSubjectAnalysis
              key={group}
              group={group}
              students={scopedStudents}
              onSelectStudent={onSelectStudent}
              onNavigate={onNavigate}
              onOpenDrilldown={onOpenDrilldown}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-8">
          {(activeGroups.length > 0 ? activeGroups : filteredGroups).map((group, idx) => (
            <GroupSubjectSection
              key={group}
              group={group}
              students={scopedStudents}
              search={search}
              onSearchChange={(val) => {
                setSelectedSeat(null);
                setSearch(val);
              }}
              suggestions={searchSuggestions}
              selectedStudent={selectedStudent}
              onPickStudent={(st) => {
                setSelectedSeat(st.seatNo);
                setSearch(st.name);
              }}
              onClearStudent={() => {
                setSelectedSeat(null);
                setSearch('');
              }}
              showSearch={idx === 0}
              onNavigate={onNavigate}
              onSelectStudent={onSelectStudent}
              onOpenDrilldown={onOpenDrilldown}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function GroupSubjectSection({
  group,
  students,
  search,
  onSearchChange,
  suggestions,
  selectedStudent,
  onPickStudent,
  onClearStudent,
  showSearch,
  onNavigate,
  onSelectStudent,
  onOpenDrilldown,
}: {
  group: string;
  students: StudentRecord[];
  search: string;
  onSearchChange: (val: string) => void;
  suggestions: StudentRecord[];
  selectedStudent: StudentRecord | null;
  onPickStudent: (student: StudentRecord) => void;
  onClearStudent: () => void;
  showSearch?: boolean;
  onNavigate: (page: AppPage) => void;
  onSelectStudent: (seatNo: string) => void;
  onOpenDrilldown?: (drilldown: DrilldownState) => void;
}) {
  const { filters, pageState, updatePageState } = useFilters();

  const stats = useMemo(
    () => computeAllSubjectStats(students, group),
    [students, group],
  );

  const selectedCode = pageState.subjectSelectedCode;
  const setSelectedCode = (c: string) => updatePageState({ subjectSelectedCode: c });
  const selectedSubject = stats.find((s) => s.code === selectedCode) ?? stats[0];

  const gradeChartOption = {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { bottom: 0, type: 'scroll' },
    grid: { top: 20, left: 45, right: 16, bottom: 56 },
    xAxis: { type: 'category', data: stats.map((s) => s.code) },
    yAxis: { type: 'value' },
    series: GRADE_ORDER.filter((g) => stats.some((s) => (s.gradeDistribution[g || 'Blank'] ?? 0) > 0)).map((g) => {
      const label = g || 'Blank';
      return {
        name: label,
        type: 'bar',
        stack: 'grades',
        data: stats.map((s) => s.gradeDistribution[label] ?? 0),
      };
    }),
  };

  const extIntOption = {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { bottom: 0 },
    grid: { top: 20, left: 45, right: 16, bottom: 48 },
    xAxis: { type: 'category', data: stats.map((s) => s.code) },
    yAxis: { type: 'value' },
    series: [
      {
        name: 'Avg External',
        type: 'bar',
        data: stats.map((s) => (s.avgExt !== null ? Number(s.avgExt.toFixed(1)) : 0)),
        itemStyle: { color: '#2563eb', borderRadius: [4, 4, 0, 0] },
      },
      {
        name: 'Avg Internal',
        type: 'bar',
        data: stats.map((s) => (s.avgInt !== null ? Number(s.avgInt.toFixed(1)) : 0)),
        itemStyle: { color: '#10b981', borderRadius: [4, 4, 0, 0] },
      },
    ],
  };

  const thPrStats = stats.filter((s) => s.hasTheoryPractical);
  const thPrOption = {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { bottom: 0 },
    grid: { top: 20, left: 45, right: 16, bottom: 48 },
    xAxis: { type: 'category', data: thPrStats.map((s) => s.code) },
    yAxis: { type: 'value' },
    series: [
      {
        name: 'Avg Theory (Ext+Int TH)',
        type: 'bar',
        data: thPrStats.map((s) => (s.avgTh !== null ? Number(s.avgTh.toFixed(1)) : 0)),
        itemStyle: { color: '#6366f1', borderRadius: [4, 4, 0, 0] },
      },
      {
        name: 'Avg Practical (Ext+Int PR)',
        type: 'bar',
        data: thPrStats.map((s) => (s.avgPr !== null ? Number(s.avgPr.toFixed(1)) : 0)),
        itemStyle: { color: '#f59e0b', borderRadius: [4, 4, 0, 0] },
      },
    ],
  };

  return (
    <div className="space-y-5">
      <div className={`flex flex-col gap-3 sm:flex-row sm:items-center ${showSearch ? 'sm:justify-between' : 'sm:justify-end'}`}>
        {showSearch && (
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search student name, seat no, or SP ID..."
              aria-label="Filter subject analysis by student name, seat no, or SP ID"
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
                onClick={onClearStudent}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            {suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-11 z-40 rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                {suggestions.map((m) => (
                  <button
                    key={m.seatNo}
                    type="button"
                    onClick={() => onPickStudent(m)}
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
        )}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() => exportSubjectAnalysisExcel(stats, group, filters)}
          >
            <Download className="h-3.5 w-3.5" />
            Excel
          </Button>
          <Button
            size="sm"
            onClick={() => exportSubjectAnalysisPdf(stats, group, filters)}
          >
            <FileText className="h-3.5 w-3.5" />
            PDF
          </Button>
        </div>
      </div>

      {/* Subject Summary Table */}
      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-700">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {group} — Subject Performance Overview
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            50-mark subjects (SEC / AEC / VAC) and 100-mark subjects are compared using normalized percentages.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2.5">Code</th>
                <th className="px-3 py-2.5">Subject Name</th>
                <th className="px-3 py-2.5 text-right">Max</th>
                <th className="px-3 py-2.5 text-right">Pass</th>
                <th className="px-3 py-2.5 text-right">Fail</th>
                <th className="px-3 py-2.5 text-right">Pass %</th>
                <th className="px-3 py-2.5 text-right">Avg Marks</th>
                <th className="px-3 py-2.5 text-right">Avg %</th>
                <th className="px-3 py-2.5 text-right">Highest</th>
                <th className="px-3 py-2.5 text-right">Lowest</th>
                <th className="px-3 py-2.5 text-right">Median</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {stats.map((s) => (
                <tr
                  key={s.code}
                  onClick={() => setSelectedCode(s.code)}
                  className={`cursor-pointer transition-colors ${
                    selectedSubject?.code === s.code
                      ? 'bg-blue-50 dark:bg-blue-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <td className="px-3 py-2.5 font-mono font-semibold">{s.code}</td>
                  <td className="px-3 py-2.5 font-medium">{s.name}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{s.maxMarks}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                    {s.passCount > 0 ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const seats = students
                            .filter(
                              (st) =>
                                st.group === group &&
                                st.subjects[s.code]?.status.toUpperCase() === 'PASS',
                            )
                            .map((st) => st.seatNo);
                          onOpenDrilldown?.({
                            title: `${group} · ${s.code} — Passed Students`,
                            subtitle: s.name,
                            seatNos: seats,
                          });
                        }}
                        title={`View ${s.passCount} passed student${s.passCount === 1 ? '' : 's'} in ${s.name}`}
                        className="cursor-pointer rounded px-1.5 py-0.5 font-semibold underline decoration-emerald-400/70 underline-offset-2 hover:bg-emerald-100 dark:hover:bg-emerald-950/60"
                      >
                        {s.passCount}
                      </button>
                    ) : (
                      <span className="inline-block px-1.5 py-0.5">{s.passCount}</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-red-600 dark:text-red-400">
                    {s.failCount > 0 ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const seats = students
                            .filter(
                              (st) =>
                                st.group === group &&
                                st.subjects[s.code]?.status.toUpperCase() === 'FAIL',
                            )
                            .map((st) => st.seatNo);
                          onOpenDrilldown?.({
                            title: `${group} · ${s.code} — Failed Students`,
                            subtitle: s.name,
                            seatNos: seats,
                          });
                        }}
                        title={`View ${s.failCount} failed student${s.failCount === 1 ? '' : 's'} in ${s.name}`}
                        className="cursor-pointer rounded px-1.5 py-0.5 font-semibold underline decoration-red-400/70 underline-offset-2 hover:bg-red-100 dark:hover:bg-red-950/60"
                      >
                        {s.failCount}
                      </button>
                    ) : (
                      <span className="inline-block px-1.5 py-0.5">{s.failCount}</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                    {formatPercent(s.passPercentage)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {formatNumber(s.avgMarks, 1)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                    {formatPercent(s.avgPercentage, 1)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {s.highestMarks !== null ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const seats = students
                            .filter(
                              (st) =>
                                st.group === group &&
                                st.subjects[s.code]?.total.num === s.highestMarks,
                            )
                            .map((st) => st.seatNo);
                          onOpenDrilldown?.({
                            title: `${group} · ${s.code} — Highest Marks (${s.highestMarks}/${s.maxMarks})`,
                            subtitle: s.name,
                            seatNos: seats,
                          });
                        }}
                        title={`View student(s) with highest marks (${s.highestMarks}) in ${s.name}`}
                        className="cursor-pointer rounded px-1.5 py-0.5 font-semibold text-emerald-600 underline decoration-emerald-400/70 underline-offset-2 hover:bg-emerald-100 dark:text-emerald-400 dark:hover:bg-emerald-950/60"
                      >
                        {s.highestMarks}
                      </button>
                    ) : (
                      <span className="inline-block px-1.5 py-0.5">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {s.lowestMarks !== null ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const seats = students
                            .filter(
                              (st) =>
                                st.group === group &&
                                st.subjects[s.code]?.total.num === s.lowestMarks,
                            )
                            .map((st) => st.seatNo);
                          onOpenDrilldown?.({
                            title: `${group} · ${s.code} — Lowest Marks (${s.lowestMarks}/${s.maxMarks})`,
                            subtitle: s.name,
                            seatNos: seats,
                          });
                        }}
                        title={`View student(s) with lowest marks (${s.lowestMarks}) in ${s.name}`}
                        className="cursor-pointer rounded px-1.5 py-0.5 font-semibold text-amber-600 underline decoration-amber-400/70 underline-offset-2 hover:bg-amber-100 dark:text-amber-400 dark:hover:bg-amber-950/60"
                      >
                        {s.lowestMarks}
                      </button>
                    ) : (
                      <span className="inline-block px-1.5 py-0.5">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {formatNumber(s.medianMarks, 1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="p-4">
          <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
            Grade Distribution
          </h4>
          <EChartWrapper option={gradeChartOption} height={260} />
        </Card>
        <Card className="p-4">
          <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
            Internal vs External (Avg Marks)
          </h4>
          <EChartWrapper option={extIntOption} height={260} />
        </Card>
        <Card className="p-4">
          <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
            Theory vs Practical (Avg Marks)
          </h4>
          <EChartWrapper option={thPrOption} height={260} />
        </Card>
      </div>

      {/* Top 10 for Selected Subject */}
      {selectedSubject && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-700">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Top 10 in {selectedSubject.code}: {selectedSubject.name}
              </h3>
              <p className="text-xs text-slate-500">
                Click any subject row above to switch · {group} only
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              {stats.map((s) => (
                <button
                  key={s.code}
                  onClick={() => setSelectedCode(s.code)}
                  className={`rounded px-2 py-1 text-[11px] font-semibold ${
                    selectedSubject.code === s.code
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {s.code}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Rank</th>
                  <th className="px-4 py-2.5">Seat No</th>
                  <th className="px-4 py-2.5">Student Name</th>
                  <th className="px-4 py-2.5 text-right">Ext</th>
                  <th className="px-4 py-2.5 text-right">Int</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                  <th className="px-4 py-2.5 text-right">%</th>
                  <th className="px-4 py-2.5 text-center">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {selectedSubject.top10.map((r) => {
                  const sub = r.student.subjects[selectedSubject.code];
                  return (
                    <tr
                      key={r.student.seatNo}
                      onClick={() => {
                        onSelectStudent(r.student.seatNo);
                        onNavigate('profile');
                      }}
                      className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <td className="px-4 py-2.5 font-semibold tabular-nums">#{r.rank}</td>
                      <td className="px-4 py-2.5 font-mono">{r.student.seatNo}</td>
                      <td className="px-4 py-2.5 font-medium text-blue-700 dark:text-blue-400">
                        {r.student.name}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{sub.ext.raw || '—'}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{sub.int.raw || '—'}</td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                        {sub.total.raw} / {sub.maxMarks}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatPercent(sub.percentage, 1)}
                      </td>
                      <td className="px-4 py-2.5 text-center font-semibold">{sub.grade}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
