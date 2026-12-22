import { getDatasetSubjectCodes, type StudentRecord, type SubjectCode } from '../../types/student';
import { SUBJECT_MAX_MARKS } from '../../types/schema';

export interface NearFailEntry {
  student: StudentRecord;
  code: SubjectCode;
  subjectName: string;
  marks: number;
  maxMarks: number;
  /** Standard passing threshold assumed for proximity check (36% of max: 36/100 or 18/50). */
  threshold: number;
  margin: number; // marks - threshold (0..3)
  status: string;
  graceMarks: string;
}

export interface FallingSgpaEntry {
  student: StudentRecord;
  validSemesters: Array<{ semester: number; sgpa: number }>;
  drop: number; // earliest/peak - latest (positive = falling)
  latestSgpa: number;
  previousSgpa: number;
  trend: 'Consecutive drop' | 'Overall decline';
}

export interface FailedSubjectSummary {
  group: string;
  code: SubjectCode;
  subjectName: string;
  failCount: number;
  students: StudentRecord[];
}

/**
 * Passing threshold used solely for "within 3 marks of failing" proximity alerts.
 * (Actual PASS/FAIL status always comes verbatim from the uploaded file.)
 */
function getPassThreshold(maxMarks: number): number {
  return maxMarks === 50 ? 18 : 36;
}

export function getBacklogStudents(students: StudentRecord[]): StudentRecord[] {
  return students
    .filter((s) => s.result.toUpperCase() === 'FAIL' || s.failedSubjects.length > 0)
    .sort((a, b) => b.failedSubjects.length - a.failedSubjects.length || a.name.localeCompare(b.name));
}

export function getFailedSubjectBreakdown(students: StudentRecord[]): FailedSubjectSummary[] {
  const map = new Map<string, FailedSubjectSummary>();
  const codes = getDatasetSubjectCodes(students);
  for (const s of students) {
    for (const code of codes) {
      const subj = s.subjects[code];
      if (!subj) continue;
      if (subj.status.trim().toUpperCase() === 'FAIL') {
        const key = `${s.group}::${code}`;
        let entry = map.get(key);
        if (!entry) {
          entry = {
            group: s.group,
            code,
            subjectName: subj.name,
            failCount: 0,
            students: [],
          };
          map.set(key, entry);
        }
        entry.failCount++;
        entry.students.push(s);
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => b.failCount - a.failCount);
}

/**
 * Passed subjects where total marks are within `withinMarks` (default 3) above the pass threshold,
 * or where grace marks were applied on a borderline score.
 */
export function getNearFailEntries(students: StudentRecord[], withinMarks = 3): NearFailEntry[] {
  const entries: NearFailEntry[] = [];
  const codes = getDatasetSubjectCodes(students);
  for (const s of students) {
    for (const code of codes) {
      const subj = s.subjects[code];
      if (!subj) continue;
      if (subj.status.trim().toUpperCase() !== 'PASS' || subj.total.num === null) continue;
      const maxMarks = subj.maxMarks ?? SUBJECT_MAX_MARKS[code] ?? 100;
      const threshold = getPassThreshold(maxMarks);
      const margin = subj.total.num - threshold;
      if (margin >= 0 && margin <= withinMarks) {
        entries.push({
          student: s,
          code,
          subjectName: subj.name,
          marks: subj.total.num,
          maxMarks,
          threshold,
          margin,
          status: subj.status,
          graceMarks: s.graceMarks,
        });
      }
    }
  }
  return entries.sort((a, b) => a.margin - b.margin || a.student.name.localeCompare(b.student.name));
}

/**
 * Students whose numeric SGPA is falling across semesters:
 * - Either the last two numeric semesters show a drop,
 * - Or the last three numeric semesters are strictly decreasing ("Consecutive drop").
 */
export function getFallingSgpaStudents(students: StudentRecord[]): FallingSgpaEntry[] {
  const results: FallingSgpaEntry[] = [];

  for (const s of students) {
    const valid = s.semesters
      .filter((sem) => sem.sgpaNum !== null)
      .map((sem) => ({ semester: sem.semester, sgpa: sem.sgpaNum! }));
    if (valid.length < 2) continue;

    const latest = valid[valid.length - 1];
    const prev = valid[valid.length - 2];

    const isConsecutive3 =
      valid.length >= 3 &&
      valid[valid.length - 1].sgpa < valid[valid.length - 2].sgpa &&
      valid[valid.length - 2].sgpa < valid[valid.length - 3].sgpa;

    const isLatestDrop = latest.sgpa < prev.sgpa;
    const peak = Math.max(...valid.map((v) => v.sgpa));

    if (isConsecutive3 || isLatestDrop) {
      results.push({
        student: s,
        validSemesters: valid,
        drop: Number((peak - latest.sgpa).toFixed(2)),
        latestSgpa: latest.sgpa,
        previousSgpa: prev.sgpa,
        trend: isConsecutive3 ? 'Consecutive drop' : 'Overall decline',
      });
    }
  }

  return results.sort((a, b) => b.drop - a.drop);
}

/**
 * Weak subjects for a single student: failed subjects first, then lowest % subjects (< 60%).
 */
export function getWeakSubjectsForStudent(student: StudentRecord) {
  return getDatasetSubjectCodes([student])
    .map((code) => student.subjects[code])
    .filter((subj): subj is NonNullable<typeof subj> => Boolean(subj))
    .filter((subj) => {
      if (subj.status.trim().toUpperCase() === 'FAIL') return true;
      if (subj.total.code === 'AB') return true;
      return subj.percentage !== null && subj.percentage < 60;
    })
    .sort((a, b) => {
      const aFail = a.status.trim().toUpperCase() === 'FAIL' ? 0 : 1;
      const bFail = b.status.trim().toUpperCase() === 'FAIL' ? 0 : 1;
      if (aFail !== bFail) return aFail - bFail;
      return (a.percentage ?? -1) - (b.percentage ?? -1);
    });
}
