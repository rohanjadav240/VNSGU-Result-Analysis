import {
  ALL_KNOWN_SUBJECT_CODES,
  SEM4_SUBJECT_CODES,
  SUBJECT_CODES,
  TH_PR_SUBJECT_CODES,
  type ParsedDataset,
  type SemesterEntry,
  type StudentRecord,
  type SubjectCode,
  type SubjectMark,
  type ValidationIssue,
  type ValidationSummary,
} from '../../types/student';
import {
  EXAM_TOTAL_MAX,
  REQUIRED_EXAM_TOTAL_FIELDS,
  REQUIRED_OTHER_FIELDS,
  REQUIRED_SIMPLE_SUBJECT_FIELDS,
  REQUIRED_STUDENT_FIELDS,
  REQUIRED_TH_PR_SUBJECT_FIELDS,
  SUBJECT_MAX_MARKS,
  getSubjectName,
} from '../../types/schema';
import { cellToString, parseFailedSubjects, parseRawCell, parseSgpa } from './valueParser';

export interface ColumnDescriptor {
  index: number;
  group: string;
  field: string;
}

function norm(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

function extractSubjectCode(groupHeading: string): SubjectCode | null {
  const g = groupHeading.trim().toUpperCase();
  // Check longer codes first so "MN1:" / "MN2:" never match "MN:"
  const ordered = [...ALL_KNOWN_SUBJECT_CODES].sort((a, b) => b.length - a.length);
  for (const code of ordered) {
    if (g === code || g.startsWith(`${code}:`) || g.startsWith(`${code} `) || g.startsWith(`${code}-`)) {
      return code;
    }
  }
  return null;
}

/**
 * Forward-fill row-1 headings so merged cells (which may be blank in CSV exports
 * or unmerged columns) propagate their group heading rightward.
 */
export function normalizeGroupRow(row1: string[], maxLen: number): string[] {
  const out: string[] = [];
  let current = '';
  for (let i = 0; i < maxLen; i++) {
    const val = (row1[i] ?? '').trim();
    if (val !== '') {
      current = val;
    }
    out.push(current);
  }
  return out;
}

/**
 * Build student records & validation summary from a 2D array of rows:
 * - row 0 = group headings (row 1 in Excel)
 * - row 1 = field names (row 2 in Excel)
 * - row 2+ = data rows (row 3+ in Excel)
 */
export function mapRowsToDataset(
  rows: unknown[][],
  meta: { fileName: string; sheetName: string; fileType: 'xlsx' | 'csv' | 'pdf' },
): ParsedDataset {
  const issues: ValidationIssue[] = [];
  const missingColumns: string[] = [];

  if (rows.length < 2) {
    return {
      students: [],
      headers: [],
      summary: {
        ...meta,
        totalRows: 0,
        totalColumns: rows[0]?.length ?? 0,
        valid: false,
        hasSem6: false,
        hasPdfPage: false,
        missingColumns: ['Header rows (row 1 group headings and row 2 field names)'],
        issues: [
          {
            severity: 'error',
            message: 'File must contain at least two header rows (group headings in row 1, field names in row 2) plus data rows.',
          },
        ],
        parsedAt: new Date().toISOString(),
        resultCounts: {},
        groupCounts: {},
        genderCounts: {},
        batches: [],
      },
    };
  }

  const rawRow1 = rows[0].map((c) => cellToString(c));
  const rawRow2 = rows[1].map((c) => cellToString(c));
  const maxCols = Math.max(rawRow1.length, rawRow2.length);
  const groupRow = normalizeGroupRow(rawRow1, maxCols);

  const headers: ColumnDescriptor[] = [];
  for (let i = 0; i < maxCols; i++) {
    headers.push({
      index: i,
      group: groupRow[i],
      field: rawRow2[i] ?? '',
    });
  }

  // Helper maps for fast, unambiguous lookup by (group + field)
  const studentCol = new Map<string, number>();
  const subjectCol = new Map<string, number>(); // key: `${code}::${normField}`
  const examTotalCol = new Map<string, number>();
  const semesterCol = new Map<string, number>(); // key: `sem${n}::seat|sgpa`
  const otherCol = new Map<string, number>();

  for (const h of headers) {
    const ng = norm(h.group);
    const nf = norm(h.field);
    if (!nf) continue;

    // 1. Check subject codes first (MJ1..SEC)
    const subjCode = extractSubjectCode(h.group);
    if (subjCode) {
      subjectCol.set(`${subjCode}::${nf}`, h.index);
      continue;
    }

    // 2. Student info (accepts "Student" or "Student Data" or anything in cols 0..9 before subjects)
    if (ng === 'student' || ng === 'student data' || ng.startsWith('student')) {
      studentCol.set(nf, h.index);
      continue;
    }

    // 3. Exam Total
    if (ng.includes('exam total') || nf === 'external (275)' || nf === 'internal (275)' || nf === 'total (550)') {
      examTotalCol.set(nf, h.index);
      continue;
    }

    // 4. Semester History
    if (ng.includes('semester') || /^sem\s*\d+\s*(seat|sgpa)$/i.test(h.field)) {
      const m = h.field.match(/^sem\s*(\d+)\s*(seat|sgpa)$/i);
      if (m) {
        semesterCol.set(`sem${m[1]}::${m[2].toLowerCase()}`, h.index);
      }
      continue;
    }

    // 5. Other
    if (ng === 'other' || nf === 'failed subjects' || nf === 'grace marks' || nf === 'pdf page') {
      otherCol.set(nf, h.index);
      continue;
    }
  }

  // Validate required columns
  for (const f of REQUIRED_STUDENT_FIELDS) {
    if (!studentCol.has(norm(f))) {
      // Fallback: check exact field name anywhere outside subjects
      const fallback = headers.find((h) => !extractSubjectCode(h.group) && norm(h.field) === norm(f));
      if (fallback) {
        studentCol.set(norm(f), fallback.index);
      } else {
        missingColumns.push(`Student > ${f}`);
      }
    }
  }

  // Auto-detect whether this file uses the 7-subject Sem 4 schema or 6-subject Sem 5 schema
  const detectedCodes = new Set<SubjectCode>();
  for (const h of headers) {
    const code = extractSubjectCode(h.group);
    if (code) detectedCodes.add(code);
  }
  const isSem4 = detectedCodes.has('AEC') || detectedCodes.has('VAC') || (detectedCodes.has('MN') && !detectedCodes.has('MN1'));
  const activeSubjectCodes: SubjectCode[] = isSem4 ? SEM4_SUBJECT_CODES : SUBJECT_CODES;
  const activeLayout: 'sem4' | 'sem5' = isSem4 ? 'sem4' : 'sem5';

  for (const code of activeSubjectCodes) {
    const reqFields = TH_PR_SUBJECT_CODES.includes(code)
      ? REQUIRED_TH_PR_SUBJECT_FIELDS
      : REQUIRED_SIMPLE_SUBJECT_FIELDS;
    for (const f of reqFields) {
      if (!subjectCol.has(`${code}::${norm(f)}`)) {
        missingColumns.push(`${code} > ${f}`);
      }
    }
  }

  for (const f of REQUIRED_EXAM_TOTAL_FIELDS) {
    if (!examTotalCol.has(norm(f))) {
      const fallback = headers.find((h) => norm(h.field) === norm(f));
      if (fallback) {
        examTotalCol.set(norm(f), fallback.index);
      } else {
        missingColumns.push(`Exam Total > ${f}`);
      }
    }
  }

  const requiredMaxSem = isSem4 ? 4 : 5;
  for (let sem = 1; sem <= requiredMaxSem; sem++) {
    if (!semesterCol.has(`sem${sem}::seat`)) missingColumns.push(`Semester History > Sem ${sem} Seat`);
    if (!semesterCol.has(`sem${sem}::sgpa`)) missingColumns.push(`Semester History > Sem ${sem} SGPA`);
  }

  const hasSem5 = semesterCol.has('sem5::seat') || semesterCol.has('sem5::sgpa');
  const hasSem6 = semesterCol.has('sem6::seat') || semesterCol.has('sem6::sgpa');
  const hasPdfPage = otherCol.has('pdf page');

  for (const f of REQUIRED_OTHER_FIELDS) {
    if (!otherCol.has(norm(f))) {
      missingColumns.push(`Other > ${f}`);
    }
  }

  if (missingColumns.length > 0) {
    issues.push({
      severity: 'error',
      message: `Missing required columns: ${missingColumns.join(', ')}`,
    });
  }

  if (!hasSem6) {
    issues.push({
      severity: 'warning',
      message: 'Optional columns Sem 6 Seat / Sem 6 SGPA are not present in this file (showing Sem 1–5 history).',
    });
  }
  if (!hasPdfPage) {
    issues.push({
      severity: 'warning',
      message: 'Optional column "PDF Page" is not present in this file.',
    });
  }

  const students: StudentRecord[] = [];
  const resultCounts: Record<string, number> = {};
  const groupCounts: Record<string, number> = {};
  const genderCounts: Record<string, number> = {};
  const batchSet = new Set<string>();

  const getCell = (row: unknown[], idx: number | undefined): unknown =>
    idx === undefined ? '' : row[idx];

  for (let r = 2; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.every((c) => cellToString(c) === '')) continue;

    const seatNo = cellToString(getCell(row, studentCol.get(norm('Seat No'))));
    const spId = cellToString(getCell(row, studentCol.get(norm('SP ID'))));
    const name = cellToString(getCell(row, studentCol.get(norm('Student Name'))));

    // Skip accidental trailing empty/summary rows with no identifiers
    if (!seatNo && !spId && !name) continue;

    const gender = cellToString(getCell(row, studentCol.get(norm('Gender'))));
    const group = cellToString(getCell(row, studentCol.get(norm('Group'))));
    const batch = cellToString(getCell(row, studentCol.get(norm('Batch'))));
    const examType = cellToString(getCell(row, studentCol.get(norm('Exam Type'))));
    const resultRaw = cellToString(getCell(row, studentCol.get(norm('Result')))).toUpperCase();
    const sgpaParsed = parseSgpa(getCell(row, studentCol.get(norm('SGPA (as printed)'))));
    const ordinance = cellToString(getCell(row, studentCol.get(norm('Ordinance'))));

    // Only passed students carry a numeric SGPA for stats/ranking
    const isPassed = resultRaw === 'PASS';
    const sgpaNum = isPassed ? sgpaParsed.num : null;

    const subjects = {} as Record<SubjectCode, SubjectMark>;
    for (const code of activeSubjectCodes) {
      const hasTHPR = TH_PR_SUBJECT_CODES.includes(code);
      const maxMarks = SUBJECT_MAX_MARKS[code];
      const total = parseRawCell(getCell(row, subjectCol.get(`${code}::total`)));
      const percentage = total.num !== null ? (total.num / maxMarks) * 100 : null;

      subjects[code] = {
        code,
        name: getSubjectName(group, code, activeLayout),
        maxMarks,
        hasTheoryPractical: hasTHPR,
        extTh: hasTHPR ? parseRawCell(getCell(row, subjectCol.get(`${code}::ext th`))) : null,
        extPr: hasTHPR ? parseRawCell(getCell(row, subjectCol.get(`${code}::ext pr`))) : null,
        ext: parseRawCell(getCell(row, subjectCol.get(`${code}::ext`))),
        intTh: hasTHPR ? parseRawCell(getCell(row, subjectCol.get(`${code}::int th`))) : null,
        intPr: hasTHPR ? parseRawCell(getCell(row, subjectCol.get(`${code}::int pr`))) : null,
        int: parseRawCell(getCell(row, subjectCol.get(`${code}::int`))),
        total,
        percentage,
        grade: cellToString(getCell(row, subjectCol.get(`${code}::grade`))),
        gp: parseRawCell(getCell(row, subjectCol.get(`${code}::gp`))),
        status: cellToString(getCell(row, subjectCol.get(`${code}::status`))),
      };
    }

    const externalTotal = parseRawCell(getCell(row, examTotalCol.get(norm('External (275)'))));
    const internalTotal = parseRawCell(getCell(row, examTotalCol.get(norm('Internal (275)'))));
    const examTotal = parseRawCell(getCell(row, examTotalCol.get(norm('Total (550)'))));
    // Always recalculate percentage from Total / 550 (ignore cached formula value)
    const percentage = examTotal.num !== null ? (examTotal.num / EXAM_TOTAL_MAX) * 100 : null;

    const maxSem = hasSem6 ? 6 : hasSem5 ? 5 : 4;
    const semesters: SemesterEntry[] = [];
    for (let s = 1; s <= maxSem; s++) {
      const sSeat = cellToString(getCell(row, semesterCol.get(`sem${s}::seat`)));
      const sSgpa = parseSgpa(getCell(row, semesterCol.get(`sem${s}::sgpa`)));
      semesters.push({
        semester: s,
        seatNo: sSeat,
        sgpaRaw: sSgpa.raw,
        sgpaNum: sSgpa.num,
        failedCountFromSgpa: sSgpa.failedCount,
      });
    }

    const failedSubjectsRaw = cellToString(getCell(row, otherCol.get('failed subjects')));
    const failedSubjects = parseFailedSubjects(failedSubjectsRaw);
    const graceMarks = cellToString(getCell(row, otherCol.get('grace marks')));
    const pdfPage = hasPdfPage ? cellToString(getCell(row, otherCol.get('pdf page'))) : '';

    resultCounts[resultRaw || 'UNKNOWN'] = (resultCounts[resultRaw || 'UNKNOWN'] ?? 0) + 1;
    groupCounts[group || 'Unknown'] = (groupCounts[group || 'Unknown'] ?? 0) + 1;
    genderCounts[gender || 'Unknown'] = (genderCounts[gender || 'Unknown'] ?? 0) + 1;
    if (batch) batchSet.add(batch);

    students.push({
      rowIndex: r - 2,
      seatNo,
      spId,
      name,
      gender,
      group,
      batch,
      examType,
      result: resultRaw,
      sgpaRaw: sgpaParsed.raw,
      sgpaNum,
      sgpaFailedCount: sgpaParsed.failedCount,
      ordinance,
      subjects,
      externalTotal,
      internalTotal,
      examTotal,
      percentage,
      semesters,
      failedSubjectsRaw,
      failedSubjects,
      graceMarks,
      pdfPage,
    });
  }

  const valid = missingColumns.length === 0 && students.length > 0;
  if (students.length === 0) {
    issues.push({
      severity: 'error',
      message: 'No student records found starting at row 3.',
    });
  }

  const summary: ValidationSummary = {
    ...meta,
    totalRows: students.length,
    totalColumns: maxCols,
    valid,
    hasSem6,
    hasPdfPage,
    subjectCodes: activeSubjectCodes,
    semesterLabel: isSem4 ? 'Sem 4' : 'Sem 5',
    missingColumns,
    issues,
    parsedAt: new Date().toISOString(),
    resultCounts,
    groupCounts,
    genderCounts,
    batches: Array.from(batchSet).sort(),
  };

  return { students, summary, headers };
}
