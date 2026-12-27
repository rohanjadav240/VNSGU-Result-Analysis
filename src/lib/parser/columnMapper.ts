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

function cleanLabel(s: string): string {
  return s.trim().replace(/\s+/g, ' ');
}

function extractSubjectHeadingName(groupHeading: string): string | null {
  const m = groupHeading.trim().match(/^[A-Za-z0-9]+(?:\s*[:\-]\s*)(.+)$/);
  if (!m) return null;
  const cleaned = m[1].trim();
  return cleaned.length > 0 ? cleaned : null;
}

const STUDENT_FIELD_ALIASES: Record<string, string[]> = {
  'seat no': ['seat no', 'seat', 'seat number', 'roll no', 'roll number'],
  'sp id': ['sp id', 'spid', 'student id', 'enrollment no', 'enrolment no', 'prn'],
  'student name': ['student name', 'name', 'full name', 'candidate name'],
  gender: ['gender', 'sex'],
  group: ['group', 'stream', 'specialization', 'branch', 'programme', 'program'],
  batch: ['batch', 'academic year', 'session', 'year'],
  'exam type': ['exam type', 'exam mode', 'attempt', 'type'],
  result: ['result', 'final result', 'overall result', 'outcome'],
  'sgpa (as printed)': ['sgpa (as printed)', 'sgpa', 'grade point average'],
  ordinance: ['ordinance', 'ord'],
};

function findStudentColIdx(
  studentCol: Map<string, number>,
  headers: ColumnDescriptor[],
  canonicalField: string,
): number | undefined {
  const key = norm(canonicalField);
  const direct = studentCol.get(key);
  if (direct !== undefined) return direct;

  const aliases = STUDENT_FIELD_ALIASES[key] ?? [key];
  for (const alias of aliases) {
    const hit = studentCol.get(alias);
    if (hit !== undefined) return hit;
  }
  for (const alias of aliases) {
    const fallback = headers.find((h) => !extractSubjectCode(h.group) && norm(h.field) === alias);
    if (fallback) {
      studentCol.set(key, fallback.index);
      return fallback.index;
    }
  }
  return undefined;
}

function extractMaxFromHeader(headerField: string): number | null {
  const m = headerField.match(/\((\d+(?:\.\d+)?)\)/);
  if (!m) return null;
  const val = Number(m[1]);
  return Number.isFinite(val) && val > 0 ? val : null;
}

function isReservedGroupHeading(ng: string): boolean {
  return (
    ng === '' ||
    ng === 'student' ||
    ng === 'student data' ||
    ng.startsWith('student') ||
    ng.includes('exam total') ||
    ng.includes('semester') ||
    ng === 'other' ||
    ng === 'analysis'
  );
}

const SUBJECT_SUBFIELDS = new Set([
  'ext th', 'ext pr', 'ext', 'int th', 'int pr', 'int', 'total', 'grade', 'gp', 'status',
]);

function extractSubjectCode(groupHeading: string): SubjectCode | null {
  const g = groupHeading.trim().toUpperCase();
  if (!g) return null;
  // Check longer known codes first so "MN1:" / "MN2:" never match "MN:"
  const ordered = [...ALL_KNOWN_SUBJECT_CODES].sort((a, b) => b.length - a.length);
  for (const code of ordered) {
    if (g === code || g.startsWith(`${code}:`) || g.startsWith(`${code} `) || g.startsWith(`${code}-`)) {
      return code;
    }
  }
  // Dynamic custom subject code like "CS101: Data Structures", "DS201 - Python", "MATH: Algebra"
  const custom = g.match(/^([A-Z0-9][A-Z0-9_]{0,9})(?:\s*[:\-]\s*.+)?$/);
  if (custom && !isReservedGroupHeading(norm(groupHeading))) {
    return custom[1] as SubjectCode;
  }
  return null;
}

function isSubjectHeaderDescriptor(h: ColumnDescriptor): boolean {
  const ng = norm(h.group);
  if (isReservedGroupHeading(ng)) return false;
  const nf = norm(h.field).replace(/\s*\(\d+(?:\.\d+)?\)\s*$/, '').trim();
  return SUBJECT_SUBFIELDS.has(nf);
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

  // Pre-scan: identify which group headings actually hold subject mark columns
  const verifiedSubjectGroups = new Set<string>();
  for (const h of headers) {
    if (isSubjectHeaderDescriptor(h)) {
      verifiedSubjectGroups.add(h.group);
    }
  }

  for (const h of headers) {
    const ng = norm(h.group);
    const nf = norm(h.field);
    if (!nf) continue;

    // 1. Check subject columns (both known codes MJ1..VAC and custom codes like CS101, MATH, etc.)
    if (verifiedSubjectGroups.has(h.group)) {
      const subjCode = extractSubjectCode(h.group);
      if (subjCode) {
        // Normalize "total (50)" -> "total" so dynamic denominators map seamlessly
        const baseField = nf.replace(/\s*\(\d+(?:\.\d+)?\)\s*$/, '').trim();
        subjectCol.set(`${subjCode}::${baseField}`, h.index);
        continue;
      }
    }

    // 2. Student info (accepts "Student" or "Student Data" or anything in cols 0..9 before subjects)
    if (ng === 'student' || ng === 'student data' || ng.startsWith('student')) {
      studentCol.set(nf, h.index);
      continue;
    }

    // 3. Exam Total (supports dynamic denominators like Total (550), Total (600), Total (500))
    if (
      ng.includes('exam total') ||
      /^external\s*(?:\(\d+\))?$/i.test(nf) ||
      /^internal\s*(?:\(\d+\))?$/i.test(nf) ||
      /^total\s*(?:\(\d+\))?$/i.test(nf)
    ) {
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

  // Validate required student columns (with smart alias resolution)
  for (const f of REQUIRED_STUDENT_FIELDS) {
    const found = findStudentColIdx(studentCol, headers, f);
    if (found !== undefined) {
      studentCol.set(norm(f), found);
    } else {
      missingColumns.push(`Student > ${f}`);
    }
  }

  // Auto-detect subject codes, names, TH/PR shape, and max marks directly from the uploaded headers
  const headingNameByCode = new Map<SubjectCode, string>();
  const headingMaxByCode = new Map<SubjectCode, number>();
  const detectedCodeOrder: SubjectCode[] = [];
  const detectedCodeSet = new Set<SubjectCode>();

  for (const h of headers) {
    if (!verifiedSubjectGroups.has(h.group)) continue;
    const code = extractSubjectCode(h.group);
    if (!code) continue;
    if (!detectedCodeSet.has(code)) {
      detectedCodeSet.add(code);
      detectedCodeOrder.push(code);
    }
    if (!headingNameByCode.has(code)) {
      const label = extractSubjectHeadingName(h.group);
      if (label) headingNameByCode.set(code, label);
    }
    const maxInField = extractMaxFromHeader(h.field);
    const baseField = norm(h.field).replace(/\s*\(\d+(?:\.\d+)?\)\s*$/, '').trim();
    if (baseField === 'total' && maxInField !== null) {
      headingMaxByCode.set(code, maxInField);
    } else if (!headingMaxByCode.has(code)) {
      const maxInGroup = extractMaxFromHeader(h.group);
      if (maxInGroup !== null) headingMaxByCode.set(code, maxInGroup);
    }
  }

  const isSem4 =
    detectedCodeSet.has('AEC') ||
    detectedCodeSet.has('VAC') ||
    (detectedCodeSet.has('MN') && !detectedCodeSet.has('MN1'));
  const hasKnownStandardCodes =
    detectedCodeOrder.length > 0 &&
    detectedCodeOrder.every((c) => ALL_KNOWN_SUBJECT_CODES.includes(c));
  const activeSubjectCodes: SubjectCode[] =
    detectedCodeOrder.length > 0
      ? detectedCodeOrder
      : isSem4
        ? SEM4_SUBJECT_CODES
        : SUBJECT_CODES;
  const activeLayout: 'sem4' | 'sem5' = isSem4 ? 'sem4' : 'sem5';

  // Detect per-subject whether it uses Ext TH/PR & Int TH/PR columns directly from the file
  const subjectHasThPr = new Map<SubjectCode, boolean>();
  for (const code of activeSubjectCodes) {
    const hasThPrCols =
      subjectCol.has(`${code}::ext th`) ||
      subjectCol.has(`${code}::ext pr`) ||
      subjectCol.has(`${code}::int th`) ||
      subjectCol.has(`${code}::int pr`);
    subjectHasThPr.set(code, hasThPrCols || (detectedCodeOrder.length === 0 && TH_PR_SUBJECT_CODES.includes(code)));
  }

  // Detect dynamic Exam Total columns & denominator (supports 550, 600, 500, 300, etc.)
  const resolveExamTotalKey = (prefix: 'external' | 'internal' | 'total'): { idx: number | undefined; max: number | null } => {
    const re = new RegExp(`^${prefix}\\s*(?:\\((\\d+)\\))?$`, 'i');
    for (const [k, idx] of examTotalCol.entries()) {
      if (re.test(k)) {
        return { idx, max: extractMaxFromHeader(k) };
      }
    }
    const fallback = headers.find((h) => !verifiedSubjectGroups.has(h.group) && re.test(norm(h.field)));
    if (fallback) {
      examTotalCol.set(norm(fallback.field), fallback.index);
      return { idx: fallback.index, max: extractMaxFromHeader(fallback.field) };
    }
    return { idx: undefined, max: null };
  };

  const extTotalMeta = resolveExamTotalKey('external');
  const intTotalMeta = resolveExamTotalKey('internal');
  const grandTotalMeta = resolveExamTotalKey('total');

  // Pre-scan observed max totals per custom subject (to infer 50 vs 100 when header omits max marks)
  const inferredMaxByCode = new Map<SubjectCode, number>();
  for (const code of activeSubjectCodes) {
    if (headingMaxByCode.has(code)) {
      inferredMaxByCode.set(code, headingMaxByCode.get(code)!);
      continue;
    }
    const presetMax = (SUBJECT_MAX_MARKS as Record<string, number | undefined>)[code];
    if (presetMax !== undefined) {
      inferredMaxByCode.set(code, presetMax);
      continue;
    }
    let observedMax = 0;
    const tIdx = subjectCol.get(`${code}::total`);
    if (tIdx !== undefined) {
      for (let r = 2; r < rows.length; r++) {
        const cell = parseRawCell(rows[r]?.[tIdx]);
        if (cell.num !== null && cell.num > observedMax) observedMax = cell.num;
      }
    }
    inferredMaxByCode.set(code, observedMax > 0 && observedMax <= 50 ? 50 : 100);
  }

  const sumSubjectMax = activeSubjectCodes.reduce(
    (acc, c) => acc + (inferredMaxByCode.get(c) ?? 100),
    0,
  );
  const detectedExamTotalMax =
    grandTotalMeta.max ??
    (hasKnownStandardCodes ? EXAM_TOTAL_MAX : sumSubjectMax > 0 ? sumSubjectMax : EXAM_TOTAL_MAX);

  for (const code of activeSubjectCodes) {
    const reqFields = subjectHasThPr.get(code)
      ? REQUIRED_TH_PR_SUBJECT_FIELDS
      : REQUIRED_SIMPLE_SUBJECT_FIELDS;
    for (const f of reqFields) {
      if (!subjectCol.has(`${code}::${norm(f)}`)) {
        missingColumns.push(`${code} > ${f}`);
      }
    }
  }

  for (const f of REQUIRED_EXAM_TOTAL_FIELDS) {
    const nf = norm(f);
    if (nf.startsWith('external') && extTotalMeta.idx !== undefined) continue;
    if (nf.startsWith('internal') && intTotalMeta.idx !== undefined) continue;
    if (nf.startsWith('total') && grandTotalMeta.idx !== undefined) continue;
    if (!examTotalCol.has(nf)) {
      const fallback = headers.find((h) => norm(h.field) === nf);
      if (fallback) {
        examTotalCol.set(nf, fallback.index);
      } else {
        missingColumns.push(`Exam Total > ${f}`);
      }
    }
  }

  // Auto-detect maximum semester number actually present in Semester History headers
  let detectedMaxSem = 0;
  for (const k of semesterCol.keys()) {
    const sm = k.match(/^sem(\d+)::/);
    if (sm) detectedMaxSem = Math.max(detectedMaxSem, Number(sm[1]));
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

    const gender = cleanLabel(cellToString(getCell(row, studentCol.get(norm('Gender')))));
    const group = cleanLabel(cellToString(getCell(row, studentCol.get(norm('Group')))));
    const batch = cleanLabel(cellToString(getCell(row, studentCol.get(norm('Batch')))));
    const examType = cleanLabel(cellToString(getCell(row, studentCol.get(norm('Exam Type')))));
    const resultRaw = cleanLabel(cellToString(getCell(row, studentCol.get(norm('Result'))))).toUpperCase();
    const sgpaParsed = parseSgpa(getCell(row, studentCol.get(norm('SGPA (as printed)'))));
    const ordinance = cellToString(getCell(row, studentCol.get(norm('Ordinance'))));

    // Only passed students carry a numeric SGPA for stats/ranking
    const isPassed = resultRaw === 'PASS';
    const sgpaNum = isPassed ? sgpaParsed.num : null;

    const subjects = {} as Record<SubjectCode, SubjectMark>;
    for (const code of activeSubjectCodes) {
      const hasTHPR = subjectHasThPr.get(code) ?? false;
      const maxMarks = inferredMaxByCode.get(code) ?? 100;
      const total = parseRawCell(getCell(row, subjectCol.get(`${code}::total`)));
      const percentage = total.num !== null ? (total.num / maxMarks) * 100 : null;
      const presetName = getSubjectName(group, code, activeLayout);
      const resolvedName =
        presetName !== code ? presetName : headingNameByCode.get(code) ?? code;

      subjects[code] = {
        code,
        name: resolvedName,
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

    const externalTotal = parseRawCell(getCell(row, extTotalMeta.idx ?? examTotalCol.get(norm('External (275)'))));
    const internalTotal = parseRawCell(getCell(row, intTotalMeta.idx ?? examTotalCol.get(norm('Internal (275)'))));
    const examTotal = parseRawCell(getCell(row, grandTotalMeta.idx ?? examTotalCol.get(norm('Total (550)'))));
    // Always recalculate percentage from Total / detectedMax (default 550)
    const percentage = examTotal.num !== null ? (examTotal.num / detectedExamTotalMax) * 100 : null;

    const maxSem = detectedMaxSem > 0 ? detectedMaxSem : hasSem6 ? 6 : hasSem5 ? 5 : 0;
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
