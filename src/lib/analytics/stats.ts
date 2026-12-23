import { getDatasetSubjectCodes, type StudentRecord, type SubjectCode } from '../../types/student';
import type { GlobalFilters } from '../../types/filters';

export interface OverviewStats {
  total: number;
  passCount: number;
  failCount: number;
  /** Official Result === 'ABSENT' count (used by Result donut / official totals). */
  absentCount: number;
  /** Students who are ABSENT overall OR have AB in any subject/component. */
  absentAnyCount: number;
  withdrawnCount: number;
  otherCount: number;
  /** Pass % = PASS / total students in the current selection (0 when empty). */
  passPercentage: number;
  avgSgpa: number | null;
  medianSgpa: number | null;
  highestSgpa: number | null;
  lowestSgpa: number | null;
  avgPercentage: number | null;
  avgTotal: number | null;
  topper: StudentRecord | null;
  groupCounts: Record<string, number>;
  genderCounts: Record<string, number>;
}

/**
 * Returns a list of subject/component labels where the student has an AB (absent) entry,
 * e.g. ["MJ1 Ext PR", "MN2 Ext"]. Empty when the student has no AB marks.
 */
export function getAbsentSubjectComponents(s: StudentRecord): string[] {
  const hits: string[] = [];
  for (const code of getDatasetSubjectCodes([s])) {
    const sub = s.subjects[code];
    if (!sub) continue;
    const checks: Array<[string, { raw: string; code: string | null } | null]> = [
      ['Ext TH', sub.extTh],
      ['Ext PR', sub.extPr],
      ['Ext', sub.ext],
      ['Int TH', sub.intTh],
      ['Int PR', sub.intPr],
      ['Int', sub.int],
    ];
    let foundComp = false;
    for (const [label, cell] of checks) {
      if (!cell) continue;
      if (cell.code === 'AB' || cell.raw.trim().toUpperCase() === 'AB') {
        hits.push(`${code} ${label}`);
        foundComp = true;
      }
    }
    if (
      !foundComp &&
      (sub.total.code === 'AB' ||
        sub.total.raw.trim().toUpperCase() === 'AB' ||
        sub.grade.trim().toUpperCase() === 'AB' ||
        sub.status.trim().toUpperCase() === 'ABSENT')
    ) {
      hits.push(code);
    }
  }
  return hits;
}

/**
 * True when the student's official result is ABSENT OR they have AB in any subject/component.
 */
export function isAbsentInAnySubject(s: StudentRecord): boolean {
  if (s.result.trim().toUpperCase() === 'ABSENT') return true;
  if (s.result.trim().toUpperCase() === 'WITHDRAWN') return false;
  return getAbsentSubjectComponents(s).length > 0;
}

/**
 * Compact absent summary for tables/badges:
 * - If absent in all subjects -> label "All"
 * - Otherwise -> count of distinct subjects with AB (e.g. "1", "2", "5")
 */
export function getAbsentSubjectSummary(s: StudentRecord): {
  label: string;
  subjectCount: number;
  totalSubjects: number;
  isAll: boolean;
  components: string[];
  subjects: string[];
} {
  const codes = getDatasetSubjectCodes([s]);
  const totalSubjects = codes.length;
  const components = getAbsentSubjectComponents(s);
  const subjectSet = new Set<string>();
  for (const c of components) {
    const code = c.split(' ')[0];
    if (code) subjectSet.add(code);
  }
  const subjects = Array.from(subjectSet);
  const subjectCount = subjects.length;
  const isAll = totalSubjects > 0 && subjectCount >= totalSubjects;
  return {
    label: isAll ? 'All' : String(subjectCount),
    subjectCount,
    totalSubjects,
    isAll,
    components,
    subjects,
  };
}

export function applyGlobalFilters(students: StudentRecord[], filters: GlobalFilters): StudentRecord[] {
  const q = filters.search.trim().toLowerCase();
  const sgpaMinVal = filters.sgpaMin !== '' ? Number(filters.sgpaMin) : null;
  const sgpaMaxVal = filters.sgpaMax !== '' ? Number(filters.sgpaMax) : null;
  const pctMinVal = filters.pctMin !== '' ? Number(filters.pctMin) : null;
  const pctMaxVal = filters.pctMax !== '' ? Number(filters.pctMax) : null;

  return students.filter((s) => {
    if (filters.groups.length > 0 && !filters.groups.includes(s.group)) return false;
    if (filters.genders.length > 0 && !filters.genders.includes(s.gender)) return false;
    if (filters.results.length > 0) {
      const matchesOfficial = filters.results.includes(s.result);
      const matchesAbsentSubj = filters.results.includes('ABSENT') && isAbsentInAnySubject(s);
      if (!matchesOfficial && !matchesAbsentSubj) return false;
    }
    if (filters.batches.length > 0 && !filters.batches.includes(s.batch)) return false;

    if (q) {
      const hit =
        s.name.toLowerCase().includes(q) ||
        s.seatNo.toLowerCase().includes(q) ||
        s.spId.toLowerCase().includes(q);
      if (!hit) return false;
    }

    if (sgpaMinVal !== null && Number.isFinite(sgpaMinVal)) {
      if (s.sgpaNum === null || s.sgpaNum < sgpaMinVal) return false;
    }
    if (sgpaMaxVal !== null && Number.isFinite(sgpaMaxVal)) {
      if (s.sgpaNum === null || s.sgpaNum > sgpaMaxVal) return false;
    }

    if (pctMinVal !== null && Number.isFinite(pctMinVal)) {
      if (s.percentage === null || s.percentage < pctMinVal) return false;
    }
    if (pctMaxVal !== null && Number.isFinite(pctMaxVal)) {
      if (s.percentage === null || s.percentage > pctMaxVal) return false;
    }

    if (filters.backlogCounts.length > 0) {
      const cnt = s.failedSubjects.length;
      const bucket = cnt >= 3 ? '3+' : String(cnt);
      if (!filters.backlogCounts.includes(bucket)) return false;
    }

    if (filters.failedSubjects.length > 0) {
      const hasAny = filters.failedSubjects.some((fs) => s.failedSubjects.includes(fs));
      if (!hasAny) return false;
    }

    if (filters.graceFilter === 'with' && !s.graceMarks.trim()) return false;
    if (filters.graceFilter === 'without' && s.graceMarks.trim()) return false;

    if (filters.ordinanceFilter === 'with' && !s.ordinance.trim()) return false;
    if (filters.ordinanceFilter === 'without' && s.ordinance.trim()) return false;

    if (filters.gradeFilter.length > 0) {
      const codesToCheck: SubjectCode[] =
        filters.gradeSubject === 'ANY'
          ? getDatasetSubjectCodes([s])
          : [filters.gradeSubject as SubjectCode];
      const matchesGrade = codesToCheck.some((c) => {
        const sub = s.subjects[c];
        return sub && filters.gradeFilter.includes(sub.grade.trim().toUpperCase());
      });
      if (!matchesGrade) return false;
    }

    return true;
  });
}

export function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

export function fiveNumberSummary(values: number[]): [number, number, number, number, number] | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return [
    sorted[0],
    quantile(sorted, 0.25),
    quantile(sorted, 0.5),
    quantile(sorted, 0.75),
    sorted[sorted.length - 1],
  ];
}

export function stdDev(values: number[]): number | null {
  if (values.length < 2) return null;
  const avg = mean(values)!;
  const variance = values.reduce((acc, v) => acc + (v - avg) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

/**
 * Pearson correlation coefficient between two paired numeric arrays.
 * Returns null if fewer than 2 valid pairs or zero variance.
 */
export function pearsonCorrelation(xs: number[], ys: number[]): number | null {
  if (xs.length !== ys.length || xs.length < 2) return null;
  const mx = mean(xs)!;
  const my = mean(ys)!;
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < xs.length; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const denom = Math.sqrt(dx2 * dy2);
  if (denom === 0) return null;
  return num / denom;
}

export function computeOverviewStats(students: StudentRecord[]): OverviewStats {
  const total = students.length;
  let passCount = 0;
  let failCount = 0;
  let absentCount = 0;
  let absentAnyCount = 0;
  let withdrawnCount = 0;
  let otherCount = 0;

  const sgpas: number[] = [];
  const percentages: number[] = [];
  const totals: number[] = [];
  const groupCounts: Record<string, number> = {};
  const genderCounts: Record<string, number> = {};

  for (const s of students) {
    const r = s.result.toUpperCase();
    if (r === 'PASS') passCount++;
    else if (r === 'FAIL') failCount++;
    else if (r === 'ABSENT') absentCount++;
    else if (r === 'WITHDRAWN') withdrawnCount++;
    else otherCount++;

    if (isAbsentInAnySubject(s)) absentAnyCount++;

    if (r === 'PASS' && s.sgpaNum !== null) sgpas.push(s.sgpaNum);
    if (s.percentage !== null) percentages.push(s.percentage);
    if (s.examTotal.num !== null) totals.push(s.examTotal.num);

    groupCounts[s.group] = (groupCounts[s.group] ?? 0) + 1;
    genderCounts[s.gender] = (genderCounts[s.gender] ?? 0) + 1;
  }

  const passedRanked = students
    .filter((s) => s.result.toUpperCase() === 'PASS' && s.sgpaNum !== null)
    .sort((a, b) => {
      const sgpaDiff = (b.sgpaNum ?? -1) - (a.sgpaNum ?? -1);
      if (sgpaDiff !== 0) return sgpaDiff;
      return (b.examTotal.num ?? -1) - (a.examTotal.num ?? -1);
    });

  return {
    total,
    passCount,
    failCount,
    absentCount,
    absentAnyCount,
    withdrawnCount,
    otherCount,
    passPercentage: total > 0 ? (passCount / total) * 100 : 0,
    avgSgpa: mean(sgpas),
    medianSgpa: median(sgpas),
    highestSgpa: sgpas.length > 0 ? Math.max(...sgpas) : null,
    lowestSgpa: sgpas.length > 0 ? Math.min(...sgpas) : null,
    avgPercentage: mean(percentages),
    avgTotal: mean(totals),
    topper: passedRanked[0] ?? null,
    groupCounts,
    genderCounts,
  };
}

export function formatNumber(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return val.toFixed(digits);
}

export function formatPercent(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val.toFixed(digits)}%`;
}
