import { useMemo } from 'react';
import { Sparkles, Trophy, AlertTriangle, Activity, Scale } from 'lucide-react';
import { getDatasetSubjectCodes, type StudentRecord, type SubjectCode } from '../../types/student';
import { formatNumber, formatPercent, mean, stdDev } from '../../lib/analytics/stats';
import { Card } from '../ui';
import type { AppPage, DrilldownState } from '../../types/filters';

interface AdvancedSubjectRow {
  code: SubjectCode;
  name: string;
  maxMarks: number;
  appearedCount: number;
  totalSum: number;
  totalPossible: number;
  overallPct: number | null;
  topper: { seatNo: string; name: string; score: number; pct: number } | null;
  extAvg: number | null;
  extHigh: number | null;
  extLow: number | null;
  intAvg: number | null;
  intHigh: number | null;
  intLow: number | null;
  extIntGapPct: number | null; // (Ext Avg % - Int Avg %)
  stdDevVal: number | null;
  passPct: number;
  avgPct: number | null;
  distinctionSeats: string[];
  weakSeats: string[];
  absentSeats: string[];
  graceSeats: string[];
  appearedSeats: string[];
  failSeats: string[];
  extSeats: string[];
  intSeats: string[];
  gapSeats: string[];
  bandSeats: {
    distinction: string[];
    first: string[];
    second: string[];
    passClass: string[];
    below40: string[];
  };
  difficulty: 'Easy' | 'Balanced' | 'Moderate' | 'Hard';
  bands: {
    distinction: number; // >= 75%
    first: number; // 60-74.99%
    second: number; // 50-59.99%
    passClass: number; // 40-49.99%
    below40: number; // < 40%
  };
}

function getDifficultyLabel(passPct: number, avgPct: number | null): AdvancedSubjectRow['difficulty'] {
  const avg = avgPct ?? 0;
  if (passPct >= 97 && avg >= 72) return 'Easy';
  if (passPct >= 93 && avg >= 62) return 'Balanced';
  if (passPct >= 85 && avg >= 52) return 'Moderate';
  return 'Hard';
}

function DifficultyBadge({ level }: { level: AdvancedSubjectRow['difficulty'] }) {
  const styles: Record<AdvancedSubjectRow['difficulty'], string> = {
    Easy: 'bg-[#c9f17e] text-[#1e242b] dark:bg-emerald-900/50 dark:text-emerald-300',
    Balanced: 'bg-[#bcdbfa] text-[#1e242b] dark:bg-sky-900/50 dark:text-sky-300',
    Moderate: 'bg-[#f5d64e] text-[#1e242b] dark:bg-amber-900/50 dark:text-amber-300',
    Hard: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${styles[level]}`}>
      {level}
    </span>
  );
}

export function AdvancedSubjectAnalysis({
  group,
  students,
  onSelectStudent,
  onNavigate,
  onOpenDrilldown,
}: {
  group: string;
  students: StudentRecord[];
  onSelectStudent: (seatNo: string) => void;
  onNavigate: (page: AppPage) => void;
  onOpenDrilldown?: (drilldown: DrilldownState) => void;
}) {
  const rows = useMemo<AdvancedSubjectRow[]>(() => {
    const groupStudents = students.filter((s) => s.group === group);
    if (groupStudents.length === 0) return [];
    const codes = getDatasetSubjectCodes(groupStudents);

    return codes.map((code) => {
      const firstSub = groupStudents.find((s) => s.subjects[code])?.subjects[code];
      const name = firstSub?.name ?? code;
      const maxMarks = firstSub?.maxMarks ?? (code === 'SEC' ? 50 : 100);
      const halfMax = maxMarks / 2;

      const totals: number[] = [];
      const pcts: number[] = [];
      const exts: number[] = [];
      const ints: number[] = [];

      const distinctionSeats: string[] = [];
      const weakSeats: string[] = [];
      const absentSeats: string[] = [];
      const graceSeats: string[] = [];
      const appearedScored: Array<{ seatNo: string; score: number }> = [];
      const failSeats: string[] = [];
      const extScored: Array<{ seatNo: string; score: number }> = [];
      const intScored: Array<{ seatNo: string; score: number }> = [];
      const gapScored: Array<{ seatNo: string; gap: number }> = [];
      const bandSeats = {
        distinction: [] as string[],
        first: [] as string[],
        second: [] as string[],
        passClass: [] as string[],
        below40: [] as string[],
      };

      const bands = { distinction: 0, first: 0, second: 0, passClass: 0, below40: 0 };
      let passCount = 0;
      let topper: AdvancedSubjectRow['topper'] = null;

      for (const s of groupStudents) {
        const sub = s.subjects[code];
        if (!sub) continue;

        if (sub.status.trim().toUpperCase() === 'PASS') passCount++;
        else if (sub.status.trim().toUpperCase() === 'FAIL') failSeats.push(s.seatNo);

        const hasAb =
          sub.extTh?.code === 'AB' ||
          sub.extPr?.code === 'AB' ||
          sub.ext.code === 'AB' ||
          sub.intTh?.code === 'AB' ||
          sub.intPr?.code === 'AB' ||
          sub.int.code === 'AB' ||
          sub.total.code === 'AB' ||
          sub.status.trim().toUpperCase() === 'ABSENT';
        if (hasAb) absentSeats.push(s.seatNo);

        const graceRe = new RegExp(`\\b${code}\\b`, 'i');
        if (graceRe.test(s.graceMarks)) graceSeats.push(s.seatNo);

        if (sub.ext.num !== null) {
          exts.push(sub.ext.num);
          extScored.push({ seatNo: s.seatNo, score: sub.ext.num });
        }
        if (sub.int.num !== null) {
          ints.push(sub.int.num);
          intScored.push({ seatNo: s.seatNo, score: sub.int.num });
        }
        if (sub.ext.num !== null && sub.int.num !== null) {
          gapScored.push({ seatNo: s.seatNo, gap: sub.ext.num - sub.int.num });
        }

        if (sub.total.num !== null) {
          const score = sub.total.num;
          const pct = (score / maxMarks) * 100;
          totals.push(score);
          pcts.push(pct);
          appearedScored.push({ seatNo: s.seatNo, score });

          if (!topper || score > topper.score) {
            topper = { seatNo: s.seatNo, name: s.name, score, pct };
          }

          if (pct >= 75) {
            bands.distinction++;
            distinctionSeats.push(s.seatNo);
            bandSeats.distinction.push(s.seatNo);
          } else if (pct >= 60) {
            bands.first++;
            bandSeats.first.push(s.seatNo);
          } else if (pct >= 50) {
            bands.second++;
            bandSeats.second.push(s.seatNo);
          } else if (pct >= 40) {
            bands.passClass++;
            bandSeats.passClass.push(s.seatNo);
          } else {
            bands.below40++;
            weakSeats.push(s.seatNo);
            bandSeats.below40.push(s.seatNo);
          }
        }
      }

      const appearedCount = totals.length;
      const totalSum = totals.reduce((a, b) => a + b, 0);
      const totalPossible = appearedCount * maxMarks;
      const extAvg = mean(exts);
      const intAvg = mean(ints);
      const avgPct = mean(pcts);
      const passPct = groupStudents.length > 0 ? (passCount / groupStudents.length) * 100 : 0;

      const extAvgPct = extAvg !== null ? (extAvg / halfMax) * 100 : null;
      const intAvgPct = intAvg !== null ? (intAvg / halfMax) * 100 : null;
      const extIntGapPct = extAvgPct !== null && intAvgPct !== null ? extAvgPct - intAvgPct : null;

      return {
        code,
        name,
        maxMarks,
        appearedCount,
        totalSum,
        totalPossible,
        overallPct: totalPossible > 0 ? (totalSum / totalPossible) * 100 : null,
        topper,
        extAvg,
        extHigh: exts.length > 0 ? Math.max(...exts) : null,
        extLow: exts.length > 0 ? Math.min(...exts) : null,
        intAvg,
        intHigh: ints.length > 0 ? Math.max(...ints) : null,
        intLow: ints.length > 0 ? Math.min(...ints) : null,
        extIntGapPct,
        stdDevVal: stdDev(pcts),
        passPct,
        avgPct,
        distinctionSeats,
        weakSeats,
        absentSeats,
        graceSeats,
        appearedSeats: appearedScored.sort((a, b) => b.score - a.score).map((x) => x.seatNo),
        failSeats,
        extSeats: extScored.sort((a, b) => b.score - a.score).map((x) => x.seatNo),
        intSeats: intScored.sort((a, b) => b.score - a.score).map((x) => x.seatNo),
        gapSeats: gapScored.sort((a, b) => b.gap - a.gap).map((x) => x.seatNo),
        bandSeats,
        difficulty: getDifficultyLabel(passPct, avgPct),
        bands,
      };
    });
  }, [group, students]);

  if (rows.length === 0) return null;

  const highestAvg = [...rows]
    .filter((r) => r.avgPct !== null)
    .sort((a, b) => (b.avgPct ?? -1) - (a.avgPct ?? -1))[0];
  const toughest = [...rows].sort((a, b) => a.passPct - b.passPct || (a.avgPct ?? 0) - (b.avgPct ?? 0))[0];
  const mostConsistent = [...rows]
    .filter((r) => r.stdDevVal !== null)
    .sort((a, b) => (a.stdDevVal ?? 999) - (b.stdDevVal ?? 999))[0];
  const widestSpread = [...rows]
    .filter((r) => r.stdDevVal !== null)
    .sort((a, b) => (b.stdDevVal ?? -1) - (a.stdDevVal ?? -1))[0];

  return (
    <Card className="overflow-hidden p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1e242b] text-[#c9f17e] dark:bg-sky-500/20 dark:text-sky-300">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#1e242b] sm:text-base dark:text-slate-100">
              Advanced Subject Analysis — {group}
            </h3>
            <p className="text-xs text-[#5c6670] dark:text-slate-400">
              Subject toppers, cohort total marks, External vs Internal deep dive, consistency (σ), score bands, AB &amp; grace impact.
            </p>
          </div>
        </div>
      </div>

      {/* 4 Insight Spotlight Cards (all clickable) */}
      <div className="mb-5 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        {highestAvg && (
          <button
            type="button"
            onClick={() =>
              onOpenDrilldown?.({
                title: `${group} · Highest Scoring: ${highestAvg.code}`,
                subtitle: `${highestAvg.name} · Avg ${formatPercent(highestAvg.avgPct, 1)}`,
                seatNos: highestAvg.appearedSeats,
                context: { type: 'subject', subjectCode: highestAvg.code, maxMarks: highestAvg.maxMarks },
              })
            }
            className="rounded-2xl border border-[#dfe5d9] bg-[#c9f17e]/35 p-3 text-left transition-all hover:shadow-md dark:border-emerald-500/25 dark:bg-emerald-950/30 dark:hover:border-emerald-400/50"
          >
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[#2e5912] dark:text-emerald-300">
              <Trophy className="h-3.5 w-3.5" />
              Highest Scoring
            </div>
            <div className="mt-1 text-sm font-bold text-[#1e242b] dark:text-slate-100">
              {highestAvg.code} · {formatPercent(highestAvg.avgPct, 1)}
            </div>
            <div className="truncate text-[11px] text-[#5c6670] dark:text-slate-400">
              {highestAvg.name}
            </div>
          </button>
        )}

        {toughest && (
          <button
            type="button"
            onClick={() =>
              onOpenDrilldown?.({
                title: `${group} · Toughest Subject: ${toughest.code}`,
                subtitle: `${toughest.name} · ${toughest.failSeats.length > 0 ? `${toughest.failSeats.length} failed` : `${formatPercent(toughest.passPct, 1)} pass`}`,
                seatNos: toughest.failSeats.length > 0 ? toughest.failSeats : toughest.appearedSeats,
                context: { type: 'subject', subjectCode: toughest.code, maxMarks: toughest.maxMarks },
              })
            }
            className="rounded-2xl border border-red-200/80 bg-red-50/70 p-3 text-left transition-all hover:shadow-md dark:border-rose-500/25 dark:bg-rose-950/30 dark:hover:border-rose-400/50"
          >
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-red-700 dark:text-rose-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              Toughest Subject
            </div>
            <div className="mt-1 text-sm font-bold text-[#1e242b] dark:text-slate-100">
              {toughest.code} · {formatPercent(toughest.passPct, 1)} pass
            </div>
            <div className="truncate text-[11px] text-[#5c6670] dark:text-slate-400">
              {toughest.name}
            </div>
          </button>
        )}

        {mostConsistent && (
          <button
            type="button"
            onClick={() =>
              onOpenDrilldown?.({
                title: `${group} · Most Consistent: ${mostConsistent.code}`,
                subtitle: `${mostConsistent.name} · σ ${formatNumber(mostConsistent.stdDevVal, 1)}%`,
                seatNos: mostConsistent.appearedSeats,
                context: { type: 'subject', subjectCode: mostConsistent.code, maxMarks: mostConsistent.maxMarks },
              })
            }
            className="rounded-2xl border border-[#a9ccf5] bg-[#bcdbfa]/45 p-3 text-left transition-all hover:shadow-md dark:border-sky-500/25 dark:bg-sky-950/30 dark:hover:border-sky-400/50"
          >
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[#1e242b] dark:text-sky-300">
              <Scale className="h-3.5 w-3.5" />
              Most Consistent
            </div>
            <div className="mt-1 text-sm font-bold text-[#1e242b] dark:text-slate-100">
              {mostConsistent.code} · σ {formatNumber(mostConsistent.stdDevVal, 1)}%
            </div>
            <div className="truncate text-[11px] text-[#5c6670] dark:text-slate-400">
              {mostConsistent.name}
            </div>
          </button>
        )}

        {widestSpread && (
          <button
            type="button"
            onClick={() =>
              onOpenDrilldown?.({
                title: `${group} · Widest Spread: ${widestSpread.code}`,
                subtitle: `${widestSpread.name} · σ ${formatNumber(widestSpread.stdDevVal, 1)}%`,
                seatNos: widestSpread.appearedSeats,
                context: { type: 'subject', subjectCode: widestSpread.code, maxMarks: widestSpread.maxMarks },
              })
            }
            className="rounded-2xl border border-[#f5d64e]/70 bg-[#f5d64e]/25 p-3 text-left transition-all hover:shadow-md dark:border-amber-500/25 dark:bg-amber-950/30 dark:hover:border-amber-400/50"
          >
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[#5a4300] dark:text-amber-300">
              <Activity className="h-3.5 w-3.5" />
              Widest Spread
            </div>
            <div className="mt-1 text-sm font-bold text-[#1e242b] dark:text-slate-100">
              {widestSpread.code} · σ {formatNumber(widestSpread.stdDevVal, 1)}%
            </div>
            <div className="truncate text-[11px] text-[#5c6670] dark:text-slate-400">
              {widestSpread.name}
            </div>
          </button>
        )}
      </div>

      {/* Advanced Metrics Table */}
      <div className="overflow-x-auto rounded-2xl border border-[#dfe5d9] bg-white/70 dark:border-white/10 dark:bg-slate-900/40">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#eaeee6] text-[10px] uppercase text-[#5c6670] dark:bg-slate-800/80 dark:text-slate-400">
            <tr>
              <th className="whitespace-nowrap px-3 py-2.5">Subject</th>
              <th className="whitespace-nowrap px-3 py-2.5">Subject Topper</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-right">Total Sum</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-right">Ext (Avg / H–L)</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-right">Int (Avg / H–L)</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-center">Ext − Int</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-right">Std Dev</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-center">75%+</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-center">&lt;40%</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-center">AB</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-center">Grace</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-center">Level</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e6ebe0] dark:divide-slate-800">
            {rows.map((r) => (
              <tr key={r.code} className="hover:bg-[#bcdbfa]/20 dark:hover:bg-white/5">
                <td className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenDrilldown?.({
                        title: `${group} · ${r.code} All Students`,
                        subtitle: r.name,
                        seatNos: r.appearedSeats,
                        context: { type: 'subject', subjectCode: r.code, maxMarks: r.maxMarks },
                      })
                    }
                    className="text-left hover:underline"
                  >
                    <div className="font-mono font-bold text-[#1e242b] dark:text-slate-100">
                      {r.code} <span className="text-[10px] font-normal text-slate-400">(/{r.maxMarks})</span>
                    </div>
                    <div className="max-w-[160px] truncate text-[11px] text-[#5c6670] dark:text-slate-400">
                      {r.name}
                    </div>
                  </button>
                </td>

                <td className="px-3 py-2.5">
                  {r.topper ? (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectStudent(r.topper!.seatNo);
                        onNavigate('profile');
                      }}
                      className="text-left hover:underline"
                    >
                      <div className="max-w-[155px] truncate font-semibold text-[#5880da] dark:text-sky-400">
                        {r.topper.name}
                      </div>
                      <div className="text-[10px] font-medium text-[#5c6670] tabular-nums dark:text-slate-400">
                        {r.topper.score}/{r.maxMarks} ({r.topper.pct.toFixed(1)}%)
                      </div>
                    </button>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>

                <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenDrilldown?.({
                        title: `${group} · ${r.code} Total Marks`,
                        subtitle: `${r.name} · Sum ${r.totalSum.toLocaleString()} / ${r.totalPossible.toLocaleString()}`,
                        seatNos: r.appearedSeats,
                        context: { type: 'subject', subjectCode: r.code, maxMarks: r.maxMarks },
                      })
                    }
                    className="text-right hover:underline"
                  >
                    <div className="font-bold text-[#1e242b] dark:text-slate-100">
                      {r.totalSum.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-[#5c6670] dark:text-slate-400">
                      / {r.totalPossible.toLocaleString()} ({formatPercent(r.overallPct, 1)})
                    </div>
                  </button>
                </td>

                <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenDrilldown?.({
                        title: `${group} · ${r.code} External Marks`,
                        subtitle: `${r.name} · Avg ${formatNumber(r.extAvg, 1)} (High ${r.extHigh ?? '—'} · Low ${r.extLow ?? '—'})`,
                        seatNos: r.extSeats,
                        context: { type: 'ext', subjectCode: r.code, maxMarks: r.maxMarks },
                      })
                    }
                    className="text-right hover:underline"
                  >
                    <div className="font-semibold text-[#1e242b] dark:text-slate-100">
                      {formatNumber(r.extAvg, 1)}
                    </div>
                    <div className="text-[10px] text-[#5c6670] dark:text-slate-400">
                      {r.extHigh ?? '—'} / {r.extLow ?? '—'}
                    </div>
                  </button>
                </td>

                <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenDrilldown?.({
                        title: `${group} · ${r.code} Internal Marks`,
                        subtitle: `${r.name} · Avg ${formatNumber(r.intAvg, 1)} (High ${r.intHigh ?? '—'} · Low ${r.intLow ?? '—'})`,
                        seatNos: r.intSeats,
                        context: { type: 'int', subjectCode: r.code, maxMarks: r.maxMarks },
                      })
                    }
                    className="text-right hover:underline"
                  >
                    <div className="font-semibold text-[#1e242b] dark:text-slate-100">
                      {formatNumber(r.intAvg, 1)}
                    </div>
                    <div className="text-[10px] text-[#5c6670] dark:text-slate-400">
                      {r.intHigh ?? '—'} / {r.intLow ?? '—'}
                    </div>
                  </button>
                </td>

                <td className="whitespace-nowrap px-3 py-2.5 text-center tabular-nums">
                  {r.extIntGapPct === null ? (
                    <span className="text-slate-400">—</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenDrilldown?.({
                          title: `${group} · ${r.code} External vs Internal Gap`,
                          subtitle: `${r.name} · Sorted by Ext − Int`,
                          seatNos: r.gapSeats,
                          context: { type: 'gap', subjectCode: r.code, maxMarks: r.maxMarks },
                        })
                      }
                      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold hover:opacity-80 ${
                        r.extIntGapPct >= 0
                          ? 'bg-[#c9f17e]/70 text-[#1e242b] dark:bg-emerald-900/50 dark:text-emerald-300'
                          : 'bg-[#f5d64e]/70 text-[#1e242b] dark:bg-amber-900/50 dark:text-amber-300'
                      }`}
                    >
                      {r.extIntGapPct >= 0 ? '+' : ''}
                      {r.extIntGapPct.toFixed(1)}%
                    </button>
                  )}
                </td>

                <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums text-[#5c6670] dark:text-slate-300">
                  {r.stdDevVal !== null ? (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenDrilldown?.({
                          title: `${group} · ${r.code} Score Spread (σ ${r.stdDevVal!.toFixed(1)}%)`,
                          subtitle: r.name,
                          seatNos: r.appearedSeats,
                          context: { type: 'subject', subjectCode: r.code, maxMarks: r.maxMarks },
                        })
                      }
                      className="hover:underline"
                    >
                      σ {r.stdDevVal.toFixed(1)}%
                    </button>
                  ) : (
                    '—'
                  )}
                </td>

                <td className="px-3 py-2.5 text-center">
                  {r.distinctionSeats.length > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenDrilldown?.({
                          title: `${group} · ${r.code} Distinction (75%+)`,
                          subtitle: r.name,
                          seatNos: r.distinctionSeats,
                          context: { type: 'subject', subjectCode: r.code, maxMarks: r.maxMarks },
                        })
                      }
                      className="rounded px-1.5 py-0.5 font-bold text-emerald-700 underline hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                    >
                      {r.distinctionSeats.length}
                    </button>
                  ) : (
                    <span className="inline-block px-1.5 py-0.5 text-slate-400">0</span>
                  )}
                </td>

                <td className="px-3 py-2.5 text-center">
                  {r.weakSeats.length > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenDrilldown?.({
                          title: `${group} · ${r.code} Below 40%`,
                          subtitle: r.name,
                          seatNos: r.weakSeats,
                          context: { type: 'subject', subjectCode: r.code, maxMarks: r.maxMarks },
                        })
                      }
                      className="rounded px-1.5 py-0.5 font-bold text-red-600 underline hover:bg-red-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    >
                      {r.weakSeats.length}
                    </button>
                  ) : (
                    <span className="inline-block px-1.5 py-0.5 text-slate-400">0</span>
                  )}
                </td>

                <td className="px-3 py-2.5 text-center">
                  {r.absentSeats.length > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenDrilldown?.({
                          title: `${group} · ${r.code} Absent Students`,
                          subtitle: r.name,
                          seatNos: r.absentSeats,
                          context: { type: 'absent', subjectCode: r.code, maxMarks: r.maxMarks },
                        })
                      }
                      className="rounded px-1.5 py-0.5 font-bold text-amber-700 underline hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/40"
                    >
                      {r.absentSeats.length}
                    </button>
                  ) : (
                    <span className="inline-block px-1.5 py-0.5 text-slate-400">0</span>
                  )}
                </td>

                <td className="px-3 py-2.5 text-center">
                  {r.graceSeats.length > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenDrilldown?.({
                          title: `${group} · ${r.code} Grace Marks`,
                          subtitle: r.name,
                          seatNos: r.graceSeats,
                          context: { type: 'grace', subjectCode: r.code, maxMarks: r.maxMarks },
                        })
                      }
                      className="rounded px-1.5 py-0.5 font-bold text-[#5880da] underline hover:bg-blue-50 dark:text-sky-400 dark:hover:bg-sky-950/40"
                    >
                      {r.graceSeats.length}
                    </button>
                  ) : (
                    <span className="inline-block px-1.5 py-0.5 text-slate-400">0</span>
                  )}
                </td>

                <td className="px-3 py-2.5 text-center">
                  <DifficultyBadge level={r.difficulty} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Score Band Distribution Bars */}
      <div className="mt-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <h4 className="font-bold text-[#1e242b] dark:text-slate-100">Score Band Distribution</h4>
          <div className="flex flex-wrap items-center gap-3 text-[10px] font-medium text-[#5c6670] dark:text-slate-400">
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#b6e865] dark:bg-emerald-400" />75%+</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#5880da] dark:bg-sky-400" />60–74%</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#bcdbfa] dark:bg-indigo-400" />50–59%</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#f5d64e] dark:bg-amber-400" />40–49%</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#ec6b68] dark:bg-rose-400" />&lt;40%</span>
          </div>
        </div>
        <div className="space-y-2">
          {rows.map((r) => {
            const total = Math.max(1, r.appearedCount);
            const segs = [
              { key: 'dist', val: r.bands.distinction, seats: r.bandSeats.distinction, cls: 'bg-[#b6e865] dark:bg-emerald-400', label: '75%+' },
              { key: 'first', val: r.bands.first, seats: r.bandSeats.first, cls: 'bg-[#5880da] dark:bg-sky-400', label: '60–74%' },
              { key: 'second', val: r.bands.second, seats: r.bandSeats.second, cls: 'bg-[#bcdbfa] dark:bg-indigo-400', label: '50–59%' },
              { key: 'pass', val: r.bands.passClass, seats: r.bandSeats.passClass, cls: 'bg-[#f5d64e] dark:bg-amber-400', label: '40–49%' },
              { key: 'low', val: r.bands.below40, seats: r.bandSeats.below40, cls: 'bg-[#ec6b68] dark:bg-rose-400', label: '<40%' },
            ];
            return (
              <div key={r.code} className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    onOpenDrilldown?.({
                      title: `${group} · ${r.code} All Students`,
                      subtitle: r.name,
                      seatNos: r.appearedSeats,
                    })
                  }
                  className="w-10 shrink-0 text-left font-mono text-[11px] font-bold text-[#1e242b] hover:underline dark:text-slate-200"
                >
                  {r.code}
                </button>
                <div className="flex h-3.5 flex-1 overflow-hidden rounded-full bg-[#e2e7dc] dark:bg-slate-800">
                  {segs.map(
                    (seg) =>
                      seg.val > 0 && (
                        <button
                          key={seg.key}
                          type="button"
                          onClick={() =>
                            onOpenDrilldown?.({
                              title: `${group} · ${r.code} (${seg.label})`,
                              subtitle: `${r.name} · ${seg.val} student${seg.val === 1 ? '' : 's'}`,
                              seatNos: seg.seats,
                              context: { type: 'subject', subjectCode: r.code, maxMarks: r.maxMarks },
                            })
                          }
                          style={{ width: `${(seg.val / total) * 100}%` }}
                          className={`${seg.cls} cursor-pointer transition-all hover:opacity-80`}
                          title={`Click to view ${r.code} ${seg.label}: ${seg.val} students (${((seg.val / total) * 100).toFixed(1)}%)`}
                        />
                      ),
                  )}
                </div>
                <div className="w-14 shrink-0 text-right text-[10px] font-semibold tabular-nums text-[#5c6670] dark:text-slate-400">
                  {r.bands.distinction}/{r.appearedCount}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
