import React, { useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Award,
  Trophy,
  ArrowRight,
  Users,
  CheckCircle2,
  XCircle,
  UserX,
  LogOut,
  Percent,
  Sparkles,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { useFilters } from '../context/FilterContext';
import {
  applyGlobalFilters,
  computeOverviewStats,
  formatNumber,
  formatPercent,
  isAbsentInAnySubject,
} from '../lib/analytics/stats';
import {
  computeCohortProgressStats,
  getEstimatedCgpa,
  getPerformanceTier,
  getSgpaDelta,
  hasGraceMarks,
} from '../lib/analytics/derivedColumns';
import { Card, EmptyState, GroupBadge, ResultBadge } from '../components/ui';
import type { AppPage, DrilldownState } from '../types/filters';

export function DashboardPage({
  onNavigate,
  onSelectStudent,
  onBeforeFilteredJump,
  onOpenDrilldown,
}: {
  onNavigate: (page: AppPage) => void;
  onSelectStudent: (seatNo: string) => void;
  onBeforeFilteredJump?: () => void;
  onOpenDrilldown?: (drilldown: DrilldownState) => void;
}) {
  const { dataset } = useData();
  const { filteredStudents, filters, setFilters } = useFilters();
  const allStudents = dataset?.students ?? [];

  const stats = useMemo(() => computeOverviewStats(filteredStudents), [filteredStudents]);
  const progress = useMemo(() => computeCohortProgressStats(filteredStudents), [filteredStudents]);

  // Keep every group/gender row visible in its breakdown card even when one is
  // currently filtered in, by applying all other active filters except that dimension.
  const groupBaseStudents = useMemo(
    () =>
      filters.groups.length > 0
        ? applyGlobalFilters(allStudents, { ...filters, groups: [] })
        : filteredStudents,
    [allStudents, filters, filteredStudents],
  );
  const groupBaseStats = useMemo(
    () => computeOverviewStats(groupBaseStudents),
    [groupBaseStudents],
  );

  const genderBaseStudents = useMemo(
    () =>
      filters.genders.length > 0
        ? applyGlobalFilters(allStudents, { ...filters, genders: [] })
        : filteredStudents,
    [allStudents, filters, filteredStudents],
  );
  const genderBaseStats = useMemo(
    () => computeOverviewStats(genderBaseStudents),
    [genderBaseStudents],
  );

  if (filteredStudents.length === 0) {
    return (
      <EmptyState
        title="No student records to display"
        description="Upload a university result Excel (.xlsx) or CSV file, or adjust your active filters."
        onUploadClick={() => onNavigate('upload')}
      />
    );
  }

  const jumpWithGroup = (group: string) => {
    onBeforeFilteredJump?.();
    setFilters((prev) => ({ ...prev, groups: [group] }));
    onNavigate('subjects');
  };

  const jumpWithGender = (gender: string) => {
    onBeforeFilteredJump?.();
    setFilters((prev) => ({ ...prev, genders: [gender] }));
    onNavigate('students');
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Primary KPI Grid (all 9 required cards — every card clickable) */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
        <KpiCard
          label="Total Students"
          value={String(stats.total)}
          icon={Users}
          iconClass="bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
          hint="View all students"
          onClick={() =>
            onOpenDrilldown?.({
              title: 'All Students',
              subtitle: `${stats.total} students in current selection`,
              seatNos: filteredStudents.map((s) => s.seatNo),
            })
          }
        />
        <KpiCard
          label="Passed"
          value={String(stats.passCount)}
          icon={CheckCircle2}
          iconClass="bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
          valueClass="text-emerald-700 dark:text-emerald-400"
          hint="View passed students"
          onClick={() =>
            onOpenDrilldown?.({
              title: 'Passed Students',
              subtitle: `${stats.passCount} passed (${formatPercent(stats.passPercentage)})`,
              seatNos: filteredStudents.filter((s) => s.result === 'PASS').map((s) => s.seatNo),
            })
          }
        />
        <KpiCard
          label="Failed"
          value={String(stats.failCount)}
          icon={XCircle}
          iconClass="bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
          valueClass="text-red-700 dark:text-red-400"
          hint="View failed students"
          onClick={() =>
            onOpenDrilldown?.({
              title: 'Failed Students',
              subtitle: `${stats.failCount} failed`,
              seatNos: filteredStudents.filter((s) => s.result === 'FAIL').map((s) => s.seatNo),
            })
          }
        />
        <KpiCard
          label="Absent"
          value={String(stats.absentAnyCount)}
          sub={
            stats.absentAnyCount > stats.absentCount
              ? `${stats.absentCount} full · ${stats.absentAnyCount - stats.absentCount} in subject(s)`
              : undefined
          }
          icon={UserX}
          iconClass="bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
          valueClass="text-amber-700 dark:text-amber-400"
          hint="View absent students (including subject AB)"
          onClick={() =>
            onOpenDrilldown?.({
              title: 'Absent Students',
              subtitle: `${stats.absentAnyCount} student${stats.absentAnyCount === 1 ? '' : 's'} absent overall or in any subject`,
              seatNos: filteredStudents.filter(isAbsentInAnySubject).map((s) => s.seatNo),
            })
          }
        />
        <KpiCard
          label="Withdrawn"
          value={String(stats.withdrawnCount)}
          icon={LogOut}
          iconClass="bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
          valueClass="text-amber-700 dark:text-amber-400"
          hint="View withdrawn students"
          onClick={() =>
            onOpenDrilldown?.({
              title: 'Withdrawn Students',
              subtitle: `${stats.withdrawnCount} withdrawn`,
              seatNos: filteredStudents.filter((s) => s.result === 'WITHDRAWN').map((s) => s.seatNo),
            })
          }
        />
        <KpiCard
          label="Pass %"
          value={formatPercent(stats.passPercentage)}
          icon={Percent}
          iconClass="bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
          hint="Open Charts"
          onClick={() => onNavigate('charts')}
        />
        <KpiCard
          label="Average SGPA"
          value={formatNumber(stats.avgSgpa)}
          sub={`Median ${formatNumber(stats.medianSgpa)}`}
          icon={TrendingUp}
          iconClass="bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300"
          hint="Open Charts"
          onClick={() => onNavigate('charts')}
        />
        <KpiCard
          label="Highest SGPA"
          value={formatNumber(stats.highestSgpa)}
          sub={stats.lowestSgpa !== null ? `Lowest passed ${formatNumber(stats.lowestSgpa)}` : undefined}
          icon={Award}
          iconClass="bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300"
          hint="View SGPA ranking (Highest / Lowest passed)"
          onClick={() => {
            const seats = filteredStudents
              .filter((s) => s.result === 'PASS' && s.sgpaNum !== null)
              .sort(
                (a, b) =>
                  (b.sgpaNum ?? 0) - (a.sgpaNum ?? 0) ||
                  (b.examTotal.num ?? 0) - (a.examTotal.num ?? 0),
              )
              .map((s) => s.seatNo);
            onOpenDrilldown?.({
              title: 'SGPA Ranking (Passed Students)',
              subtitle: `High ${formatNumber(stats.highestSgpa)} · Low ${formatNumber(stats.lowestSgpa)}`,
              seatNos: seats,
            });
          }}
        />

        {/* Topper Card spans 2 cols on phone & xl — entire card clickable (LeadNest sky-blue spotlight) */}
        <Card
          className={`col-span-2 flex flex-col justify-between border-[#a9ccf5] bg-[#bcdbfa] p-3.5 transition-all sm:p-4 lg:col-span-1 xl:col-span-2 dark:border-slate-700/80 dark:bg-slate-900 ${
            stats.topper
              ? 'cursor-pointer hover:border-[#5880da] hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#5880da]/40 dark:hover:border-blue-500'
              : ''
          }`}
        >
          <div
            role={stats.topper ? 'button' : undefined}
            tabIndex={stats.topper ? 0 : undefined}
            onClick={() => {
              if (!stats.topper) return;
              onSelectStudent(stats.topper.seatNo);
              onNavigate('profile');
            }}
            onKeyDown={(e) => {
              if (!stats.topper) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectStudent(stats.topper.seatNo);
                onNavigate('profile');
              }
            }}
            className="flex h-full flex-col justify-between outline-none"
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="inline-flex items-center rounded-full bg-[#1e242b] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white dark:bg-slate-800 dark:text-slate-300">
                  Overall Topper
                </div>
                {stats.topper ? (
                  <>
                    <div className="mt-2 text-lg font-bold tracking-tight text-[#1e242b] dark:text-slate-100">
                      {stats.topper.name}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#1e242b]/80 dark:text-slate-300">
                      <span>Seat: <strong>{stats.topper.seatNo}</strong></span>
                      <span>·</span>
                      <span>SGPA: <strong className="rounded-full bg-[#c9f17e] px-2 py-0.5 text-[#1e242b] dark:bg-transparent dark:px-0 dark:text-emerald-400">{stats.topper.sgpaRaw}</strong></span>
                      <span>·</span>
                      <span>Total: <strong>{stats.topper.examTotal.raw}/550</strong></span>
                      <GroupBadge group={stats.topper.group} />
                    </div>
                  </>
                ) : (
                  <div className="mt-1 text-sm text-[#1e242b]/70 dark:text-slate-500">No passed students in selection</div>
                )}
              </div>
              <div className="rounded-xl bg-amber-100 p-2.5 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                <Trophy className="h-5 w-5" />
              </div>
            </div>
            {stats.topper && (
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400">
                View Profile
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            )}
          </div>
        </Card>
      </div>

      {/* Semester Progress & CGPA / SGPA Change Analysis */}
      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              SGPA / CGPA Progress & Cohort Insights
            </h3>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Compared across {progress.comparableCount} students with numeric current & previous SGPA
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => {
              const seats = filteredStudents
                .filter((s) => {
                  const d = getSgpaDelta(s);
                  return d !== null && d > 0.001;
                })
                .map((s) => s.seatNo);
              onOpenDrilldown?.({
                title: 'SGPA Increased vs Previous Semester',
                subtitle: `${seats.length} students improved their SGPA`,
                seatNos: seats,
              });
            }}
            className="cursor-pointer rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5 text-left transition-all hover:border-emerald-400 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-emerald-500/40 dark:border-emerald-800/60 dark:bg-emerald-950/20 dark:hover:border-emerald-500"
          >
            <div className="flex items-center justify-between text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <span>SGPA Increased</span>
              <TrendingUp className="h-4 w-4" />
            </div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {progress.increasedCount}
            </div>
            <div className="mt-0.5 text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
              {progress.comparableCount > 0
                ? formatPercent((progress.increasedCount / progress.comparableCount) * 100, 1)
                : '0.0%'}{' '}
              · {progress.consistentlyRisingCount} rising every sem
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              const seats = filteredStudents
                .filter((s) => {
                  const d = getSgpaDelta(s);
                  return d !== null && d < -0.001;
                })
                .map((s) => s.seatNo);
              onOpenDrilldown?.({
                title: 'SGPA Decreased vs Previous Semester',
                subtitle: `${seats.length} students dropped in SGPA`,
                seatNos: seats,
              });
            }}
            className="cursor-pointer rounded-lg border border-red-200 bg-red-50/50 p-3.5 text-left transition-all hover:border-red-400 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-red-500/40 dark:border-red-800/60 dark:bg-red-950/20 dark:hover:border-red-500"
          >
            <div className="flex items-center justify-between text-xs font-medium text-red-700 dark:text-red-300">
              <span>SGPA Decreased</span>
              <TrendingDown className="h-4 w-4" />
            </div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-red-700 dark:text-red-400">
              {progress.decreasedCount}
            </div>
            <div className="mt-0.5 text-[11px] text-red-700/80 dark:text-red-300/80">
              {progress.comparableCount > 0
                ? formatPercent((progress.decreasedCount / progress.comparableCount) * 100, 1)
                : '0.0%'}{' '}
              · {progress.consistentlyFallingCount} falling every sem
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              const seats = filteredStudents
                .filter((s) => {
                  const d = getSgpaDelta(s);
                  return d !== null && Math.abs(d) <= 0.001;
                })
                .map((s) => s.seatNo);
              onOpenDrilldown?.({
                title: 'SGPA Unchanged vs Previous Semester',
                subtitle: `${seats.length} students kept the same SGPA`,
                seatNos: seats,
              });
            }}
            className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-left transition-all hover:border-blue-400 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:border-slate-700 dark:bg-slate-800/50 dark:hover:border-blue-500"
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
              <span>Unchanged / Avg Δ</span>
              <Minus className="h-4 w-4" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {progress.unchangedCount}
              </span>
              {progress.avgDelta !== null && (
                <span
                  className={`text-sm font-semibold tabular-nums ${
                    progress.avgDelta > 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : progress.avgDelta < 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-slate-500'
                  }`}
                >
                  (Avg {progress.avgDelta > 0 ? '+' : ''}
                  {progress.avgDelta.toFixed(2)})
                </span>
              )}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Mean change vs previous semester
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              const seats = filteredStudents
                .filter((s) => getEstimatedCgpa(s) !== null)
                .sort((a, b) => (getEstimatedCgpa(b) ?? 0) - (getEstimatedCgpa(a) ?? 0))
                .map((s) => s.seatNo);
              onOpenDrilldown?.({
                title: 'Students by Estimated CGPA',
                subtitle: `Avg ${formatNumber(progress.avgCgpa)} · High ${formatNumber(progress.highestCgpa)} · Low ${formatNumber(progress.lowestCgpa)}`,
                seatNos: seats,
              });
            }}
            className="cursor-pointer rounded-lg border border-indigo-200 bg-indigo-50/50 p-3.5 text-left transition-all hover:border-indigo-400 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-500/40 dark:border-indigo-800/60 dark:bg-indigo-950/20 dark:hover:border-indigo-500"
          >
            <div className="flex items-center justify-between text-xs font-medium text-indigo-700 dark:text-indigo-300">
              <span>Est. CGPA (Avg)</span>
              <Award className="h-4 w-4" />
            </div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-indigo-700 dark:text-indigo-400">
              {formatNumber(progress.avgCgpa)}
            </div>
            <div className="mt-0.5 text-[11px] text-indigo-700/80 dark:text-indigo-300/80">
              High {formatNumber(progress.highestCgpa)} · Low {formatNumber(progress.lowestCgpa)}
            </div>
          </button>
        </div>

        {/* Highlights row: Biggest Improver, Biggest Drop, Class/Grace summary */}
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
          {progress.biggestImprover ? (
            <button
              type="button"
              onClick={() => {
                onSelectStudent(progress.biggestImprover!.student.seatNo);
                onNavigate('profile');
              }}
              className="rounded-lg border border-slate-200 p-3 text-left transition-colors hover:border-emerald-400 hover:bg-emerald-50/40 dark:border-slate-700 dark:hover:border-emerald-500 dark:hover:bg-emerald-950/20"
            >
              <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                Biggest Improver
              </div>
              <div className="mt-0.5 truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                {progress.biggestImprover.student.name}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                Seat {progress.biggestImprover.student.seatNo} ·{' '}
                <strong className="text-emerald-600 dark:text-emerald-400">
                  +{progress.biggestImprover.delta.toFixed(2)} SGPA
                </strong>
              </div>
            </button>
          ) : (
            <div className="rounded-lg border border-slate-200 p-3 text-xs text-slate-500 dark:border-slate-700">
              No positive SGPA changes in selection
            </div>
          )}

          {progress.biggestDrop ? (
            <button
              type="button"
              onClick={() => {
                onSelectStudent(progress.biggestDrop!.student.seatNo);
                onNavigate('profile');
              }}
              className="rounded-lg border border-slate-200 p-3 text-left transition-colors hover:border-red-400 hover:bg-red-50/40 dark:border-slate-700 dark:hover:border-red-500 dark:hover:bg-red-950/20"
            >
              <div className="text-[11px] font-semibold uppercase tracking-wide text-red-600 dark:text-red-400">
                Biggest Drop
              </div>
              <div className="mt-0.5 truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                {progress.biggestDrop.student.name}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                Seat {progress.biggestDrop.student.seatNo} ·{' '}
                <strong className="text-red-600 dark:text-red-400">
                  {progress.biggestDrop.delta.toFixed(2)} SGPA
                </strong>
              </div>
            </button>
          ) : (
            <div className="rounded-lg border border-slate-200 p-3 text-xs text-slate-500 dark:border-slate-700">
              No SGPA drops in selection
            </div>
          )}

          <div className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-700">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Distinction / Grace Snapshot
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() =>
                  onOpenDrilldown?.({
                    title: 'Distinction Students (75%+)',
                    seatNos: filteredStudents
                      .filter((s) => getPerformanceTier(s) === 'Distinction')
                      .map((s) => s.seatNo),
                  })
                }
                className="cursor-pointer rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-700 hover:border-emerald-400 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300"
              >
                Distinction: <strong>{progress.distinctionCount}</strong>
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenDrilldown?.({
                    title: 'First Class Students (60–75%)',
                    seatNos: filteredStudents
                      .filter((s) => getPerformanceTier(s) === 'First Class')
                      .map((s) => s.seatNo),
                  })
                }
                className="cursor-pointer rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-blue-700 hover:border-blue-400 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-300"
              >
                First Class: <strong>{progress.firstClassCount}</strong>
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenDrilldown?.({
                    title: 'Students with Grace Marks',
                    seatNos: filteredStudents
                      .filter((s) => hasGraceMarks(s))
                      .map((s) => s.seatNo),
                  })
                }
                className="cursor-pointer rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-700 hover:border-amber-400 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300"
              >
                With Grace: <strong>{progress.withGraceCount}</strong>
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenDrilldown?.({
                    title: 'Students with Ordinance',
                    seatNos: filteredStudents
                      .filter((s) => s.ordinance.trim() !== '')
                      .map((s) => s.seatNo),
                  })
                }
                className="cursor-pointer rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 text-violet-700 hover:border-violet-400 dark:border-violet-800 dark:bg-violet-950/30 dark:text-violet-300"
              >
                Ordinance: <strong>{progress.withOrdinanceCount}</strong>
              </button>
            </div>
          </div>
        </div>
      </Card>

      {/* Breakdown cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Group Breakdown
            </h3>
            <button
              onClick={() => onNavigate('subjects')}
              className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              Subject Analysis →
            </button>
          </div>
          <div className="space-y-3">
            {Object.entries(groupBaseStats.groupCounts)
              .sort((a, b) => b[1] - a[1])
              .map(([group, count]) => {
                const gStats = computeOverviewStats(
                  groupBaseStudents.filter((s) => s.group === group),
                );
                const share = groupBaseStats.total > 0 ? (count / groupBaseStats.total) * 100 : 0;
                const hasGroupFilter = filters.groups.length > 0;
                const isSelected = !hasGroupFilter || filters.groups.includes(group);
                return (
                  <button
                    key={group}
                    type="button"
                    onClick={() => jumpWithGroup(group)}
                    title={`Open Subject Analysis filtered to ${group}`}
                    className={`w-full cursor-pointer rounded-lg border p-3 text-left transition-all hover:border-blue-400 hover:bg-blue-50/40 hover:opacity-100 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:hover:border-blue-500 dark:hover:bg-slate-800/60 ${
                      hasGroupFilter && isSelected
                        ? 'border-blue-500 bg-blue-50/30 ring-1 ring-blue-500/30 dark:border-blue-500 dark:bg-blue-950/20'
                        : hasGroupFilter && !isSelected
                          ? 'border-slate-200 opacity-55 dark:border-slate-700/70'
                          : 'border-slate-200 dark:border-slate-700/70'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <GroupBadge group={group} />
                        <span className="text-sm font-semibold tabular-nums">{count}</span>
                        <span className="text-xs text-slate-500">({formatPercent(share, 1)})</span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                        <span>Pass: <strong className="text-emerald-600 dark:text-emerald-400">{formatPercent(gStats.passPercentage)}</strong></span>
                        <span>Avg SGPA: <strong>{formatNumber(gStats.avgSgpa)}</strong></span>
                      </div>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${gStats.passPercentage}%` }}
                      />
                    </div>
                  </button>
                );
              })}
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Gender Breakdown
            </h3>
            <button
              onClick={() => onNavigate('compare')}
              className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              Compare →
            </button>
          </div>
          <div className="space-y-3">
            {Object.entries(genderBaseStats.genderCounts)
              .sort((a, b) => b[1] - a[1])
              .map(([gender, count]) => {
                const gStats = computeOverviewStats(
                  genderBaseStudents.filter((s) => s.gender === gender),
                );
                const share = genderBaseStats.total > 0 ? (count / genderBaseStats.total) * 100 : 0;
                const hasGenderFilter = filters.genders.length > 0;
                const isSelected = !hasGenderFilter || filters.genders.includes(gender);
                return (
                  <button
                    key={gender}
                    type="button"
                    onClick={() => jumpWithGender(gender)}
                    title={`View ${gender} students`}
                    className={`w-full cursor-pointer rounded-lg border p-3 text-left transition-all hover:border-blue-400 hover:bg-blue-50/40 hover:opacity-100 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:hover:border-blue-500 dark:hover:bg-slate-800/60 ${
                      hasGenderFilter && isSelected
                        ? 'border-blue-500 bg-blue-50/30 ring-1 ring-blue-500/30 dark:border-blue-500 dark:bg-blue-950/20'
                        : hasGenderFilter && !isSelected
                          ? 'border-slate-200 opacity-55 dark:border-slate-700/70'
                          : 'border-slate-200 dark:border-slate-700/70'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {gender}
                        </span>
                        <span className="text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                          {count}
                        </span>
                        <span className="text-xs text-slate-500">({formatPercent(share, 1)})</span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                        <span>Pass: <strong className="text-emerald-600 dark:text-emerald-400">{formatPercent(gStats.passPercentage)}</strong></span>
                        <span>Avg SGPA: <strong>{formatNumber(gStats.avgSgpa)}</strong></span>
                      </div>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-blue-500"
                        style={{ width: `${gStats.passPercentage}%` }}
                      />
                    </div>
                  </button>
                );
              })}
          </div>
        </Card>
      </div>

      {/* Quick Top 5 Preview */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-700">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Quick Links — Top 5 Students
          </h3>
          <button
            onClick={() => onNavigate('toppers')}
            className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            View All Toppers →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Rank</th>
                <th className="px-4 py-2.5">Seat No</th>
                <th className="px-4 py-2.5">Student Name</th>
                <th className="px-4 py-2.5">Group</th>
                <th className="px-4 py-2.5 text-right">SGPA</th>
                <th className="px-4 py-2.5 text-right">Total</th>
                <th className="px-4 py-2.5 text-center">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredStudents
                .filter((s) => s.result === 'PASS' && s.sgpaNum !== null)
                .sort((a, b) => (b.sgpaNum ?? 0) - (a.sgpaNum ?? 0) || (b.examTotal.num ?? 0) - (a.examTotal.num ?? 0))
                .slice(0, 5)
                .map((s, idx) => (
                  <tr
                    key={s.seatNo}
                    onClick={() => {
                      onSelectStudent(s.seatNo);
                      onNavigate('profile');
                    }}
                    className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <td className="px-4 py-2.5 font-semibold tabular-nums">#{idx + 1}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{s.seatNo}</td>
                    <td className="px-4 py-2.5 font-medium">{s.name}</td>
                    <td className="px-4 py-2.5">
                      <GroupBadge group={s.group} />
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {s.sgpaRaw}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{s.examTotal.raw} / 550</td>
                    <td className="px-4 py-2.5 text-center">
                      <ResultBadge result={s.result} />
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  iconClass,
  valueClass = 'text-slate-900 dark:text-slate-100',
  hint,
  onClick,
}: {
  label: string;
  value: string;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  iconClass: string;
  valueClass?: string;
  hint?: string;
  onClick?: () => void;
}) {
  return (
    <Card
      className={`p-4 transition-all ${
        onClick
          ? 'cursor-pointer hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-md dark:hover:border-blue-500'
          : ''
      }`}
    >
      <div
        role={onClick ? 'button' : undefined}
        tabIndex={onClick ? 0 : undefined}
        title={hint}
        onClick={onClick}
        onKeyDown={(e) => {
          if (!onClick) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        }}
        className="flex h-full items-start justify-between gap-2 outline-none"
      >
        <div>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
          <div className={`mt-1 text-2xl font-bold tracking-tight tabular-nums ${valueClass}`}>
            {value}
          </div>
          {sub && (
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{sub}</div>
          )}
        </div>
        <div className={`rounded-xl p-2 ${iconClass}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </Card>
  );
}
