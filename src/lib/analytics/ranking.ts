import type { StudentRecord, SubjectCode } from '../../types/student';

export interface RankedStudent {
  rank: number;
  student: StudentRecord;
  /** Primary metric value (SGPA for overall/group/gender, marks/pct for subject) */
  score: number;
  /** Secondary tie-breaker (examTotal for overall/group/gender) */
  tieBreaker: number;
}

/**
 * Dense ranking (1, 1, 2, 3) for passed students only,
 * ordered by SGPA descending, then Exam Total descending.
 */
export function rankPassedStudents(students: StudentRecord[], limit?: number): RankedStudent[] {
  const passed = students
    .filter((s) => s.result.toUpperCase() === 'PASS' && s.sgpaNum !== null)
    .sort((a, b) => {
      const sgpaDiff = (b.sgpaNum ?? -1) - (a.sgpaNum ?? -1);
      if (sgpaDiff !== 0) return sgpaDiff;
      return (b.examTotal.num ?? -1) - (a.examTotal.num ?? -1);
    });

  const ranked: RankedStudent[] = [];
  let currentRank = 0;
  for (let i = 0; i < passed.length; i++) {
    const s = passed[i];
    const score = s.sgpaNum ?? 0;
    const tie = s.examTotal.num ?? 0;
    const prev = ranked[i - 1];
    if (!prev || prev.score !== score) {
      currentRank += 1;
    }
    ranked.push({ rank: currentRank, student: s, score, tieBreaker: tie });
  }

  return limit !== undefined ? ranked.slice(0, limit) : ranked;
}

/**
 * Returns a Map<seatNo, rank> for O(1) rank lookup across the full dataset or a group.
 */
export function buildRankMap(students: StudentRecord[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const r of rankPassedStudents(students)) {
    map.set(r.student.seatNo, r.rank);
  }
  return map;
}

/**
 * Top students in a specific subject for a specific group (never mixes DS & General!).
 * Uses dense ranking (1, 1, 2, 3) by numeric total marks descending, then overall SGPA descending.
 */
export function rankSubjectToppers(
  students: StudentRecord[],
  group: string,
  code: SubjectCode,
  limit = 10,
): RankedStudent[] {
  const eligible = students
    .filter((s) => s.group === group && s.subjects[code]?.total.num !== null && s.subjects[code]?.total.num !== undefined)
    .sort((a, b) => {
      const tDiff = (b.subjects[code]?.total.num ?? -1) - (a.subjects[code]?.total.num ?? -1);
      if (tDiff !== 0) return tDiff;
      const gDiff = (b.sgpaNum ?? -1) - (a.sgpaNum ?? -1);
      if (gDiff !== 0) return gDiff;
      return (b.examTotal.num ?? -1) - (a.examTotal.num ?? -1);
    });

  const ranked: RankedStudent[] = [];
  let currentRank = 0;
  for (let i = 0; i < eligible.length; i++) {
    const s = eligible[i];
    const score = s.subjects[code]?.total.num ?? 0;
    const tie = s.examTotal.num ?? 0;
    const prev = ranked[i - 1];
    if (!prev || prev.score !== score) {
      currentRank += 1;
    }
    ranked.push({ rank: currentRank, student: s, score, tieBreaker: tie });
  }

  return ranked.slice(0, limit);
}
