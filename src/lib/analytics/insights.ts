import type { StudentRecord } from '../../types/student';
import type { SubjectStats } from './subjectStats';
import { computeOverviewStats, formatNumber, formatPercent, mean, pearsonCorrelation } from './stats';

export function insightResultDonut(students: StudentRecord[]): string {
  const s = computeOverviewStats(students);
  if (s.total === 0) return 'No students match the current selection.';
  return `${formatPercent(s.passPercentage)} passed (${s.passCount} of ${s.total}); ${s.failCount} failed, ${s.absentCount} absent, and ${s.withdrawnCount} withdrawn.`;
}

export function insightSgpaHistogram(students: StudentRecord[]): string {
  const s = computeOverviewStats(students);
  if (s.avgSgpa === null) return 'No numeric SGPA values available for passed students in this selection.';
  const topBracket = students.filter((st) => st.result === 'PASS' && st.sgpaNum !== null && st.sgpaNum >= 8).length;
  return `Average SGPA is ${formatNumber(s.avgSgpa)} (median ${formatNumber(s.medianSgpa)}, range ${formatNumber(s.lowestSgpa)}–${formatNumber(s.highestSgpa)}). ${topBracket} students scored 8.0 or above.`;
}

export function insightGradeDistribution(subjectStats: SubjectStats[]): string {
  if (subjectStats.length === 0) return 'Select a group to view grade distributions.';
  let totalTop = 0;
  let totalGrades = 0;
  for (const ss of subjectStats) {
    for (const [g, count] of Object.entries(ss.gradeDistribution)) {
      totalGrades += count;
      if (g === 'O' || g === 'A+' || g === 'A') totalTop += count;
    }
  }
  const pct = totalGrades > 0 ? (totalTop / totalGrades) * 100 : 0;
  return `Across ${subjectStats.length} subjects in ${subjectStats[0].group}, ${formatPercent(pct, 1)} of all grades are A, A+, or O.`;
}

export function insightSubjectPassPct(subjectStats: SubjectStats[]): string {
  if (subjectStats.length === 0) return 'No subject data available.';
  const sorted = [...subjectStats].sort((a, b) => a.passPercentage - b.passPercentage);
  const lowest = sorted[0];
  const highest = sorted[sorted.length - 1];
  return `Highest pass rate is in ${highest.name} (${formatPercent(highest.passPercentage)}), while ${lowest.name} has the lowest (${formatPercent(lowest.passPercentage)}).`;
}

export function insightSubjectAvg(subjectStats: SubjectStats[]): string {
  const valid = subjectStats.filter((ss) => ss.avgPercentage !== null);
  if (valid.length === 0) return 'No numeric subject averages available.';
  const sorted = [...valid].sort((a, b) => (b.avgPercentage ?? 0) - (a.avgPercentage ?? 0));
  return `${sorted[0].name} leads with an average of ${formatPercent(sorted[0].avgPercentage, 1)}; ${sorted[sorted.length - 1].name} averages ${formatPercent(sorted[sorted.length - 1].avgPercentage, 1)}.`;
}

export function insightInternalVsExternal(students: StudentRecord[]): string {
  const exts: number[] = [];
  const ints: number[] = [];
  for (const s of students) {
    if (s.externalTotal.num !== null && s.internalTotal.num !== null) {
      exts.push(s.externalTotal.num);
      ints.push(s.internalTotal.num);
    }
  }
  if (exts.length < 2) return 'Not enough paired internal and external totals to analyze correlation.';
  const r = pearsonCorrelation(ints, exts);
  const avgInt = mean(ints)!;
  const avgExt = mean(exts)!;
  const diff = avgInt - avgExt;
  const higher = diff >= 0 ? 'internal' : 'external';
  return `Average internal total (${formatNumber(avgInt, 1)}) is ${formatNumber(Math.abs(diff), 1)} marks ${higher === 'internal' ? 'higher' : 'lower'} than external (${formatNumber(avgExt, 1)}); correlation r = ${formatNumber(r, 2)}.`;
}

export function insightTheoryVsPractical(subjectStats: SubjectStats[]): string {
  const thpr = subjectStats.filter((ss) => ss.hasTheoryPractical && ss.avgTh !== null && ss.avgPr !== null);
  if (thpr.length === 0) return 'No theory/practical split data available for this selection.';
  const avgTh = mean(thpr.map((s) => s.avgTh!))!;
  const avgPr = mean(thpr.map((s) => s.avgPr!))!;
  const diff = avgPr - avgTh;
  return `Across TH/PR subjects, average practical score is ${formatNumber(avgPr, 1)} vs theory ${formatNumber(avgTh, 1)} (${diff >= 0 ? '+' : ''}${formatNumber(diff, 1)} marks difference).`;
}

export function insightBoxplot(subjectStats: SubjectStats[]): string {
  const valid = subjectStats.filter((ss) => ss.fiveNumPct !== null);
  if (valid.length === 0) return 'No numeric subject distributions to summarize.';
  const widest = [...valid].sort((a, b) => {
    const iqrA = a.fiveNumPct![3] - a.fiveNumPct![1];
    const iqrB = b.fiveNumPct![3] - b.fiveNumPct![1];
    return iqrB - iqrA;
  })[0];
  return `${widest.name} shows the widest middle spread (IQR: ${formatPercent(widest.fiveNumPct![1], 0)}–${formatPercent(widest.fiveNumPct![3], 0)}).`;
}

export function insightSemesterTrend(students: StudentRecord[]): string {
  const maxSem = students[0]?.semesters.length ?? 5;
  const avgs: Array<{ sem: number; avg: number }> = [];
  for (let s = 1; s <= maxSem; s++) {
    const vals = students
      .map((st) => st.semesters.find((x) => x.semester === s)?.sgpaNum)
      .filter((v): v is number => v !== null && v !== undefined);
    if (vals.length > 0) avgs.push({ sem: s, avg: mean(vals)! });
  }
  if (avgs.length < 2) return 'Insufficient semester history for trend analysis.';
  const first = avgs[0];
  const last = avgs[avgs.length - 1];
  const delta = last.avg - first.avg;
  const direction = delta >= 0 ? 'upward' : 'downward';
  return `Cohort mean SGPA moved ${direction} from ${formatNumber(first.avg)} in Sem ${first.sem} to ${formatNumber(last.avg)} in Sem ${last.sem} (${delta >= 0 ? '+' : ''}${formatNumber(delta)}).`;
}

export function insightGroupComparison(students: StudentRecord[]): string {
  const groups = Array.from(new Set(students.map((s) => s.group))).filter(Boolean);
  if (groups.length < 2) return 'Filter currently includes only one group; clear Group filter to compare Data Science vs General.';
  const summaries = groups.map((g) => {
    const st = computeOverviewStats(students.filter((s) => s.group === g));
    return { g, pass: st.passPercentage, sgpa: st.avgSgpa };
  });
  summaries.sort((a, b) => (b.sgpa ?? -1) - (a.sgpa ?? -1));
  return `${summaries[0].g} averages ${formatNumber(summaries[0].sgpa)} SGPA (${formatPercent(summaries[0].pass)} pass) vs ${summaries[1].g} at ${formatNumber(summaries[1].sgpa)} SGPA (${formatPercent(summaries[1].pass)} pass).`;
}

export function insightGenderComparison(students: StudentRecord[]): string {
  const genders = Array.from(new Set(students.map((s) => s.gender))).filter(Boolean);
  if (genders.length < 2) return 'Filter currently includes only one gender; clear Gender filter to compare.';
  const summaries = genders.map((g) => {
    const st = computeOverviewStats(students.filter((s) => s.gender === g));
    return { g, pass: st.passPercentage, sgpa: st.avgSgpa };
  });
  summaries.sort((a, b) => (b.sgpa ?? -1) - (a.sgpa ?? -1));
  return `${summaries[0].g} students average ${formatNumber(summaries[0].sgpa)} SGPA (${formatPercent(summaries[0].pass)} pass) vs ${summaries[1].g} at ${formatNumber(summaries[1].sgpa)} SGPA (${formatPercent(summaries[1].pass)} pass).`;
}

export function insightCorrelationHeatmap(labels: string[], matrix: Array<[number, number, number]>): string {
  let best = { i: 0, j: 0, r: -2 };
  for (const [i, j, r] of matrix) {
    if (i < j && r > best.r) best = { i, j, r };
  }
  if (best.r < -1) return 'Not enough paired numeric scores to compute subject correlations.';
  return `Strongest positive correlation is between ${labels[best.i]} and ${labels[best.j]} (r = ${formatNumber(best.r, 2)}).`;
}
