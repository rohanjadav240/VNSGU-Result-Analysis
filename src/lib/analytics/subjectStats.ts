import { getDatasetSubjectCodes, type StudentRecord, type SubjectCode } from '../../types/student';
import { SUBJECT_MAX_MARKS, getSubjectName } from '../../types/schema';
import { fiveNumberSummary, mean, median, stdDev } from './stats';
import { rankSubjectToppers, type RankedStudent } from './ranking';

export interface SubjectStats {
  group: string;
  code: SubjectCode;
  name: string;
  maxMarks: number;
  hasTheoryPractical: boolean;
  totalStudents: number;
  appearedCount: number; // numeric total present
  absentCount: number; // AB in ext/int/total
  passCount: number;
  failCount: number;
  /** Pass % = passCount / totalStudents in this group selection */
  passPercentage: number;
  avgMarks: number | null;
  avgPercentage: number | null;
  medianMarks: number | null;
  stdDevMarks: number | null;
  highestMarks: number | null;
  lowestMarks: number | null;
  avgExt: number | null;
  avgInt: number | null;
  avgExtTh: number | null;
  avgExtPr: number | null;
  avgIntTh: number | null;
  avgIntPr: number | null;
  avgTh: number | null; // extTh + intTh
  avgPr: number | null; // extPr + intPr
  avgGp: number | null;
  gradeDistribution: Record<string, number>;
  fiveNumPct: [number, number, number, number, number] | null;
  top10: RankedStudent[];
}

/**
 * Compute subject statistics STRICTLY within a single group so
 * Data Science and General subjects sharing the same code are never averaged together.
 */
export function computeSubjectStatsForGroup(
  students: StudentRecord[],
  group: string,
  code: SubjectCode,
): SubjectStats {
  const groupStudents = students.filter((s) => s.group === group);
  const maxMarks = groupStudents[0]?.subjects[code]?.maxMarks ?? SUBJECT_MAX_MARKS[code] ?? 100;
  const hasTHPR = groupStudents[0]?.subjects[code]?.hasTheoryPractical ?? ['MJ1', 'MJ2', 'MJ3', 'MN1'].includes(code);

  const totals: number[] = [];
  const pcts: number[] = [];
  const exts: number[] = [];
  const ints: number[] = [];
  const extThs: number[] = [];
  const extPrs: number[] = [];
  const intThs: number[] = [];
  const intPrs: number[] = [];
  const thSums: number[] = [];
  const prSums: number[] = [];
  const gps: number[] = [];
  const gradeDistribution: Record<string, number> = {};

  let passCount = 0;
  let failCount = 0;
  let absentCount = 0;

  for (const s of groupStudents) {
    const subj = s.subjects[code];
    if (!subj) continue;
    const statusUpper = subj.status.trim().toUpperCase();
    if (statusUpper === 'PASS') passCount++;
    else if (statusUpper === 'FAIL') failCount++;

    if (
      subj.total.code === 'AB' ||
      subj.ext.code === 'AB' ||
      subj.int.code === 'AB' ||
      subj.extTh?.code === 'AB' ||
      subj.extPr?.code === 'AB'
    ) {
      absentCount++;
    }

    if (subj.total.num !== null) {
      totals.push(subj.total.num);
      pcts.push((subj.total.num / maxMarks) * 100);
    }
    if (subj.ext.num !== null) exts.push(subj.ext.num);
    if (subj.int.num !== null) ints.push(subj.int.num);
    if (subj.extTh?.num !== null && subj.extTh?.num !== undefined) extThs.push(subj.extTh.num);
    if (subj.extPr?.num !== null && subj.extPr?.num !== undefined) extPrs.push(subj.extPr.num);
    if (subj.intTh?.num !== null && subj.intTh?.num !== undefined) intThs.push(subj.intTh.num);
    if (subj.intPr?.num !== null && subj.intPr?.num !== undefined) intPrs.push(subj.intPr.num);

    if (hasTHPR) {
      const thParts = [subj.extTh?.num, subj.intTh?.num].filter((v): v is number => v !== null && v !== undefined);
      if (thParts.length === 2) thSums.push(thParts[0] + thParts[1]);
      const prParts = [subj.extPr?.num, subj.intPr?.num].filter((v): v is number => v !== null && v !== undefined);
      if (prParts.length === 2) prSums.push(prParts[0] + prParts[1]);
    }

    if (subj.gp.num !== null) gps.push(subj.gp.num);

    const gKey = subj.grade.trim() || 'Blank';
    gradeDistribution[gKey] = (gradeDistribution[gKey] ?? 0) + 1;
  }

  const resolvedName =
    groupStudents[0]?.subjects[code]?.name ?? getSubjectName(group, code);

  return {
    group,
    code,
    name: resolvedName,
    maxMarks,
    hasTheoryPractical: hasTHPR,
    totalStudents: groupStudents.length,
    appearedCount: totals.length,
    absentCount,
    passCount,
    failCount,
    passPercentage: groupStudents.length > 0 ? (passCount / groupStudents.length) * 100 : 0,
    avgMarks: mean(totals),
    avgPercentage: mean(pcts),
    medianMarks: median(totals),
    stdDevMarks: stdDev(totals),
    highestMarks: totals.length > 0 ? Math.max(...totals) : null,
    lowestMarks: totals.length > 0 ? Math.min(...totals) : null,
    avgExt: mean(exts),
    avgInt: mean(ints),
    avgExtTh: mean(extThs),
    avgExtPr: mean(extPrs),
    avgIntTh: mean(intThs),
    avgIntPr: mean(intPrs),
    avgTh: mean(thSums),
    avgPr: mean(prSums),
    avgGp: mean(gps),
    gradeDistribution,
    fiveNumPct: fiveNumberSummary(pcts),
    top10: rankSubjectToppers(students, group, code, 10),
  };
}

export function computeAllSubjectStats(students: StudentRecord[], group: string): SubjectStats[] {
  const groupStudents = students.filter((s) => s.group === group);
  const codes = getDatasetSubjectCodes(groupStudents.length > 0 ? groupStudents : students);
  return codes.map((code) => computeSubjectStatsForGroup(students, group, code));
}
