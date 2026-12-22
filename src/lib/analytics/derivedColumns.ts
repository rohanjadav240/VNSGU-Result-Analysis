import type { StudentRecord } from '../../types/student';
import { EXAM_EXT_MAX, EXAM_INT_MAX } from '../../types/schema';

export function getExternalPct(student: StudentRecord): number | null {
  return student.externalTotal.num !== null
    ? (student.externalTotal.num / EXAM_EXT_MAX) * 100
    : null;
}

export function getInternalPct(student: StudentRecord): number | null {
  return student.internalTotal.num !== null
    ? (student.internalTotal.num / EXAM_INT_MAX) * 100
    : null;
}

export function getBacklogCount(student: StudentRecord): number {
  return student.failedSubjects.length;
}

export function getPerformanceTier(student: StudentRecord): string {
  if (student.result !== 'PASS') return student.result || '';
  const pct = student.percentage;
  if (pct === null) return 'PASS';
  if (pct >= 75) return 'Distinction';
  if (pct >= 60) return 'First Class';
  if (pct >= 50) return 'Second Class';
  return 'Pass Class';
}

export function getPrevSemAvgSgpa(student: StudentRecord): number | null {
  const populated = student.semesters
    .filter((s) => s.sgpaRaw.trim() !== '')
    .sort((a, b) => a.semester - b.semester);
  if (populated.length < 2) return null;
  const latestSem = populated[populated.length - 1].semester;
  const prevNums = populated
    .filter((s) => s.semester < latestSem && s.sgpaNum !== null)
    .map((s) => s.sgpaNum as number);
  if (prevNums.length === 0) return null;
  return prevNums.reduce((sum, v) => sum + v, 0) / prevNums.length;
}

export function getSgpaDelta(student: StudentRecord): number | null {
  if (student.sgpaNum === null) return null;
  const populated = student.semesters
    .filter((s) => s.sgpaRaw.trim() !== '')
    .sort((a, b) => a.semester - b.semester);
  if (populated.length < 2) return null;
  const latestSem = populated[populated.length - 1].semester;
  const prevNumeric = populated
    .filter((s) => s.semester < latestSem && s.sgpaNum !== null)
    .sort((a, b) => b.semester - a.semester)[0];
  if (!prevNumeric || prevNumeric.sgpaNum === null) return null;
  return student.sgpaNum - prevNumeric.sgpaNum;
}

export function hasGraceMarks(student: StudentRecord): boolean {
  return student.graceMarks.trim() !== '';
}

export function getEstimatedCgpa(student: StudentRecord): number | null {
  const nums = student.semesters
    .map((s) => s.sgpaNum)
    .filter((v): v is number => v !== null && v !== undefined);
  if (nums.length === 0) return null;
  return nums.reduce((sum, v) => sum + v, 0) / nums.length;
}

export function getPeakSgpa(student: StudentRecord): number | null {
  const nums = student.semesters
    .map((s) => s.sgpaNum)
    .filter((v): v is number => v !== null && v !== undefined);
  if (nums.length === 0) return null;
  return Math.max(...nums);
}

export type SgpaTrajectory = 'Rising' | 'Falling' | 'Stable' | 'Mixed' | 'N/A';

export function getSgpaTrajectory(student: StudentRecord): SgpaTrajectory {
  const nums = student.semesters
    .filter((s) => s.sgpaNum !== null)
    .sort((a, b) => a.semester - b.semester)
    .map((s) => s.sgpaNum as number);
  if (nums.length < 2) return 'N/A';
  let ups = 0;
  let downs = 0;
  for (let i = 1; i < nums.length; i++) {
    const diff = nums[i] - nums[i - 1];
    if (diff > 0.001) ups++;
    else if (diff < -0.001) downs++;
  }
  if (ups > 0 && downs === 0) return 'Rising';
  if (downs > 0 && ups === 0) return 'Falling';
  if (ups === 0 && downs === 0) return 'Stable';
  return 'Mixed';
}

export interface CohortProgressStats {
  comparableCount: number;
  increasedCount: number;
  decreasedCount: number;
  unchangedCount: number;
  avgDelta: number | null;
  avgCgpa: number | null;
  highestCgpa: number | null;
  lowestCgpa: number | null;
  consistentlyRisingCount: number;
  consistentlyFallingCount: number;
  distinctionCount: number;
  firstClassCount: number;
  withGraceCount: number;
  withOrdinanceCount: number;
  biggestImprover: { student: StudentRecord; delta: number } | null;
  biggestDrop: { student: StudentRecord; delta: number } | null;
}

export function computeCohortProgressStats(students: StudentRecord[]): CohortProgressStats {
  let increasedCount = 0;
  let decreasedCount = 0;
  let unchangedCount = 0;
  let consistentlyRisingCount = 0;
  let consistentlyFallingCount = 0;
  let distinctionCount = 0;
  let firstClassCount = 0;
  let withGraceCount = 0;
  let withOrdinanceCount = 0;
  const deltas: number[] = [];
  const cgpas: number[] = [];
  let biggestImprover: { student: StudentRecord; delta: number } | null = null;
  let biggestDrop: { student: StudentRecord; delta: number } | null = null;

  for (const s of students) {
    const d = getSgpaDelta(s);
    if (d !== null) {
      deltas.push(d);
      if (d > 0.001) increasedCount++;
      else if (d < -0.001) decreasedCount++;
      else unchangedCount++;

      if (!biggestImprover || d > biggestImprover.delta) {
        biggestImprover = { student: s, delta: d };
      }
      if (!biggestDrop || d < biggestDrop.delta) {
        biggestDrop = { student: s, delta: d };
      }
    }

    const cgpa = getEstimatedCgpa(s);
    if (cgpa !== null) cgpas.push(cgpa);

    const traj = getSgpaTrajectory(s);
    if (traj === 'Rising') consistentlyRisingCount++;
    else if (traj === 'Falling') consistentlyFallingCount++;

    const tier = getPerformanceTier(s);
    if (tier === 'Distinction') distinctionCount++;
    else if (tier === 'First Class') firstClassCount++;

    if (hasGraceMarks(s)) withGraceCount++;
    if (s.ordinance.trim() !== '') withOrdinanceCount++;
  }

  return {
    comparableCount: deltas.length,
    increasedCount,
    decreasedCount,
    unchangedCount,
    avgDelta: deltas.length > 0 ? deltas.reduce((a, b) => a + b, 0) / deltas.length : null,
    avgCgpa: cgpas.length > 0 ? cgpas.reduce((a, b) => a + b, 0) / cgpas.length : null,
    highestCgpa: cgpas.length > 0 ? Math.max(...cgpas) : null,
    lowestCgpa: cgpas.length > 0 ? Math.min(...cgpas) : null,
    consistentlyRisingCount,
    consistentlyFallingCount,
    distinctionCount,
    firstClassCount,
    withGraceCount,
    withOrdinanceCount,
    biggestImprover: biggestImprover && biggestImprover.delta > 0 ? biggestImprover : null,
    biggestDrop: biggestDrop && biggestDrop.delta < 0 ? biggestDrop : null,
  };
}
