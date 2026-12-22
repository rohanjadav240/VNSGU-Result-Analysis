import { useMemo, useState } from 'react';
import { Download, FileText, X, Plus } from 'lucide-react';
import { getDatasetSubjectCodes, type StudentRecord } from '../types/student';
import { useData } from '../context/DataContext';
import { useFilters } from '../context/FilterContext';
import { computeOverviewStats, formatNumber, formatPercent } from '../lib/analytics/stats';
import { Button, Card, EmptyState, GroupBadge, ResultBadge } from '../components/ui';
import { EChartWrapper } from '../components/charts/EChartWrapper';
import { exportCompareExcel } from '../lib/exports/excelExport';
import { exportComparePdf } from '../lib/exports/pdfExport';
import type { AppPage } from '../types/filters';

type CompareMode = 'students' | 'group' | 'gender';

export function ComparePage({ onNavigate }: { onNavigate: (page: AppPage) => void }) {
  const { dataset } = useData();
  const { filteredStudents, filters, pageState, updatePageState } = useFilters();
  const allStudents = dataset?.students ?? [];

  const mode = pageState.compareMode;
  const setMode = (v: CompareMode) => updatePageState({ compareMode: v });
  const selectedSeats =
    pageState.compareSelectedSeats.length > 0
      ? pageState.compareSelectedSeats
      : allStudents.slice(0, 2).map((s) => s.seatNo);
  const setSelectedSeats = (updater: string[] | ((prev: string[]) => string[])) => {
    const next = typeof updater === 'function' ? updater(selectedSeats) : updater;
    updatePageState({ compareSelectedSeats: next });
  };
  const [search, setSearch] = useState('');

  const comparedStudents = useMemo<StudentRecord[]>(() => {
    const map = new Map(allStudents.map((s) => [s.seatNo, s]));
    return selectedSeats.map((seat) => map.get(seat)).filter((x): x is StudentRecord => Boolean(x));
  }, [allStudents, selectedSeats]);

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return allStudents
      .filter(
        (s) =>
          !selectedSeats.includes(s.seatNo) &&
          (s.name.toLowerCase().includes(q) || s.seatNo.toLowerCase().includes(q)),
      )
      .slice(0, 6);
  }, [allStudents, search, selectedSeats]);

  const dsStats = useMemo(
    () => computeOverviewStats(filteredStudents.filter((s) => s.group === 'Data Science')),
    [filteredStudents],
  );
  const genStats = useMemo(
    () => computeOverviewStats(filteredStudents.filter((s) => s.group === 'General')),
    [filteredStudents],
  );
  const maleStats = useMemo(
    () => computeOverviewStats(filteredStudents.filter((s) => s.gender === 'Male')),
    [filteredStudents],
  );
  const femaleStats = useMemo(
    () => computeOverviewStats(filteredStudents.filter((s) => s.gender === 'Female')),
    [filteredStudents],
  );

  if (allStudents.length === 0) {
    return (
      <EmptyState
        title="No students to compare"
        description="Upload a result file to compare students, groups, or genders."
        onUploadClick={() => onNavigate('upload')}
      />
    );
  }

  const activeCodes = getDatasetSubjectCodes(
    comparedStudents.length > 0 ? comparedStudents : allStudents,
  );

  const studentChartOption = {
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0 },
    grid: { top: 24, left: 45, right: 16, bottom: 52 },
    xAxis: { type: 'category', data: activeCodes },
    yAxis: { type: 'value', max: 100, axisLabel: { formatter: '{value}%' } },
    series: comparedStudents.map((s) => ({
      name: `${s.seatNo} (${s.name.split(' ')[0]})`,
      type: 'bar',
      data: activeCodes.map((c) =>
        s.subjects[c]?.percentage !== null && s.subjects[c]?.percentage !== undefined
          ? Number(s.subjects[c].percentage!.toFixed(1))
          : 0,
      ),
    })),
  };

  const handleCohortChart = (labelA: string, a: ReturnType<typeof computeOverviewStats>, labelB: string, b: ReturnType<typeof computeOverviewStats>) => ({
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { bottom: 0 },
    grid: { top: 24, left: 50, right: 16, bottom: 48 },
    xAxis: { type: 'category', data: ['Pass %', 'Avg %', 'Avg SGPA ×10', 'Highest SGPA ×10'] },
    yAxis: { type: 'value', max: 100 },
    series: [
      {
        name: labelA,
        type: 'bar',
        data: [
          Number(a.passPercentage.toFixed(2)),
          Number((a.avgPercentage ?? 0).toFixed(2)),
          Number(((a.avgSgpa ?? 0) * 10).toFixed(2)),
          Number(((a.highestSgpa ?? 0) * 10).toFixed(2)),
        ],
        itemStyle: { color: '#2563eb', borderRadius: [4, 4, 0, 0] },
      },
      {
        name: labelB,
        type: 'bar',
        data: [
          Number(b.passPercentage.toFixed(2)),
          Number((b.avgPercentage ?? 0).toFixed(2)),
          Number(((b.avgSgpa ?? 0) * 10).toFixed(2)),
          Number(((b.highestSgpa ?? 0) * 10).toFixed(2)),
        ],
        itemStyle: { color: '#10b981', borderRadius: [4, 4, 0, 0] },
      },
    ],
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['students', '2–4 Students'],
              ['group', 'Data Science vs General'],
              ['gender', 'Male vs Female'],
            ] as Array<[CompareMode, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setMode(id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === id
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() =>
              exportCompareExcel(
                mode,
                comparedStudents,
                { dsStats, genStats, maleStats, femaleStats },
                filters,
              )
            }
          >
            <Download className="h-3.5 w-3.5" />
            Excel
          </Button>
          <Button
            size="sm"
            onClick={() =>
              exportComparePdf(
                mode,
                comparedStudents,
                { dsStats, genStats, maleStats, femaleStats },
                filters,
              )
            }
          >
            <FileText className="h-3.5 w-3.5" />
            PDF
          </Button>
        </div>
      </div>

      {mode === 'students' && (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex flex-wrap items-center gap-2">
              {comparedStudents.map((s) => (
                <span
                  key={s.seatNo}
                  className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800 dark:bg-blue-900/50 dark:text-blue-300"
                >
                  {s.seatNo} — {s.name}
                  <button
                    aria-label={`Remove ${s.name}`}
                    onClick={() => setSelectedSeats((prev) => prev.filter((x) => x !== s.seatNo))}
                    className="rounded-full p-0.5 hover:bg-blue-200 dark:hover:bg-blue-800"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}

              {selectedSeats.length < 4 && (
                <div className="relative">
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Add student (max 4)..."
                    className="w-52 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  {searchResults.length > 0 && (
                    <div className="absolute left-0 top-9 z-40 w-72 rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                      {searchResults.map((r) => (
                        <button
                          key={r.seatNo}
                          onClick={() => {
                            setSelectedSeats((prev) => [...prev, r.seatNo]);
                            setSearch('');
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <span className="truncate">{r.name}</span>
                          <span className="ml-2 inline-flex items-center gap-1 font-mono text-slate-500">
                            {r.seatNo} <Plus className="h-3 w-3" />
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </Card>

          {comparedStudents.length >= 1 && (
            <>
              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5">Metric</th>
                        {comparedStudents.map((s) => (
                          <th key={s.seatNo} className="px-4 py-2.5">
                            <div>{s.name}</div>
                            <div className="font-mono text-[10px] font-normal text-slate-400">
                              Seat {s.seatNo}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      <tr>
                        <td className="px-4 py-2 font-medium">Group</td>
                        {comparedStudents.map((s) => (
                          <td key={s.seatNo} className="px-4 py-2">
                            <GroupBadge group={s.group} />
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="px-4 py-2 font-medium">Result</td>
                        {comparedStudents.map((s) => (
                          <td key={s.seatNo} className="px-4 py-2">
                            <ResultBadge result={s.result} />
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="px-4 py-2 font-medium">SGPA</td>
                        {comparedStudents.map((s) => (
                          <td key={s.seatNo} className="px-4 py-2 font-bold tabular-nums">
                            {s.sgpaRaw || '—'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="px-4 py-2 font-medium">Total / Percentage</td>
                        {comparedStudents.map((s) => (
                          <td key={s.seatNo} className="px-4 py-2 tabular-nums">
                            {s.examTotal.raw || '—'}/550 ({formatPercent(s.percentage)})
                          </td>
                        ))}
                      </tr>
                      {activeCodes.map((code) => (
                        <tr key={code}>
                          <td className="px-4 py-2 font-medium">{code} (%)</td>
                          {comparedStudents.map((s) => {
                            const sub = s.subjects[code];
                            return (
                              <td key={s.seatNo} className="px-4 py-2 tabular-nums">
                                {sub ? (
                                  <>
                                    {sub.total.raw || '—'}/{sub.maxMarks} (
                                    {formatPercent(sub.percentage, 1)}) · {sub.grade || '—'}
                                  </>
                                ) : (
                                  '—'
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <Card className="p-4">
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  Normalized Subject Percentage Comparison (%)
                </h4>
                <EChartWrapper option={studentChartOption} height={300} />
              </Card>
            </>
          )}
        </div>
      )}

      {mode === 'group' && (
        <CohortCompare
          labelA="Data Science"
          a={dsStats}
          labelB="General"
          b={genStats}
          chartOption={handleCohortChart('Data Science', dsStats, 'General', genStats)}
        />
      )}

      {mode === 'gender' && (
        <CohortCompare
          labelA="Male"
          a={maleStats}
          labelB="Female"
          b={femaleStats}
          chartOption={handleCohortChart('Male', maleStats, 'Female', femaleStats)}
        />
      )}
    </div>
  );
}

function CohortCompare({
  labelA,
  a,
  labelB,
  b,
  chartOption,
}: {
  labelA: string;
  a: ReturnType<typeof computeOverviewStats>;
  labelB: string;
  b: ReturnType<typeof computeOverviewStats>;
  chartOption: Record<string, unknown>;
}) {
  const rows = [
    ['Students', String(a.total), String(b.total)],
    ['Passed', String(a.passCount), String(b.passCount)],
    ['Failed', String(a.failCount), String(b.failCount)],
    ['Absent / Withdrawn', String(a.absentCount + a.withdrawnCount), String(b.absentCount + b.withdrawnCount)],
    ['Pass %', formatPercent(a.passPercentage), formatPercent(b.passPercentage)],
    ['Average SGPA', formatNumber(a.avgSgpa), formatNumber(b.avgSgpa)],
    ['Median SGPA', formatNumber(a.medianSgpa), formatNumber(b.medianSgpa)],
    ['Highest SGPA', formatNumber(a.highestSgpa), formatNumber(b.highestSgpa)],
    ['Average Percentage', formatPercent(a.avgPercentage), formatPercent(b.avgPercentage)],
    ['Topper', a.topper ? `${a.topper.name} (${a.topper.sgpaRaw})` : '—', b.topper ? `${b.topper.name} (${b.topper.sgpaRaw})` : '—'],
  ];

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Card className="overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3">Metric</th>
              <th className="px-4 py-3 text-right">{labelA}</th>
              <th className="px-4 py-3 text-right">{labelB}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map(([label, va, vb]) => (
              <tr key={label}>
                <td className="px-4 py-2.5 font-medium">{label}</td>
                <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{va}</td>
                <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{vb}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card className="p-4">
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
          {labelA} vs {labelB} Overview
        </h4>
        <EChartWrapper option={chartOption} height={300} />
      </Card>
    </div>
  );
}
