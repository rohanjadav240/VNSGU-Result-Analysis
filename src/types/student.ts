export type ResultStatus = 'PASS' | 'FAIL' | 'ABSENT' | 'WITHDRAWN' | 'ATKT';
export type GroupName = 'Data Science' | 'General' | string;
export type SubjectCode =
  | 'MJ1'
  | 'MJ2'
  | 'MJ3'
  | 'MN1'
  | 'MN2'
  | 'MN'
  | 'MDC'
  | 'AEC'
  | 'SEC'
  | 'VAC'
  | (string & {});

export const SUBJECT_CODES: SubjectCode[] = ['MJ1', 'MJ2', 'MJ3', 'MN1', 'MN2', 'SEC'];
export const SEM2_SUBJECT_CODES: SubjectCode[] = ['MJ1', 'MJ2', 'MN', 'MDC', 'AEC', 'SEC', 'VAC'];
export const SEM4_SUBJECT_CODES: SubjectCode[] = ['MJ1', 'MJ2', 'MJ3', 'MN', 'AEC', 'SEC', 'VAC'];
export const ALL_KNOWN_SUBJECT_CODES: SubjectCode[] = ['MJ1', 'MJ2', 'MJ3', 'MN1', 'MN2', 'MN', 'MDC', 'AEC', 'SEC', 'VAC'];
export const TH_PR_SUBJECT_CODES: SubjectCode[] = ['MJ1', 'MJ2', 'MJ3', 'MN1'];

/**
 * Return the active ordered subject codes present in a loaded dataset.
 * Scans across students so groups with slightly different subjects are all included.
 * Falls back to the default 6-subject Sem 5 list when empty.
 */
export function getDatasetSubjectCodes(students: Array<{ subjects: Partial<Record<SubjectCode, SubjectMark>> }>): SubjectCode[] {
  if (!students || students.length === 0) return SUBJECT_CODES;
  const seen = new Set<SubjectCode>();
  const sampleLimit = Math.min(students.length, 50);
  for (let i = 0; i < sampleLimit; i++) {
    for (const k of Object.keys(students[i].subjects) as SubjectCode[]) {
      if (!seen.has(k)) seen.add(k);
    }
  }
  return seen.size > 0 ? Array.from(seen) : SUBJECT_CODES;
}

/**
 * Preserves verbatim cell content while providing a numeric value only when
 * the cell truly represents a number (never turning AB/ZR/NE/blank into 0).
 */
export interface RawCellValue {
  /** Verbatim text representation ('' for blank). */
  raw: string;
  /** Parsed numeric value, or null for AB, ZR, NE, blank, or non-numeric strings. */
  num: number | null;
  /** True when the cell holds AB (absent), ZR (zero), or NE (not eligible/entered). */
  code: 'AB' | 'ZR' | 'NE' | null;
}

export interface SubjectMark {
  code: SubjectCode;
  name: string;
  maxMarks: number; // 50 for SEC, 100 for others
  hasTheoryPractical: boolean;
  extTh: RawCellValue | null;
  extPr: RawCellValue | null;
  ext: RawCellValue;
  intTh: RawCellValue | null;
  intPr: RawCellValue | null;
  int: RawCellValue;
  total: RawCellValue;
  /** Percentage of maxMarks (total.num / maxMarks * 100), or null if total is non-numeric. */
  percentage: number | null;
  grade: string;
  gp: RawCellValue;
  status: string;
}

export interface SemesterEntry {
  semester: number; // 1..6
  seatNo: string;
  sgpaRaw: string;
  sgpaNum: number | null; // null for "F-2", blank, etc.
  failedCountFromSgpa: number | null; // parsed from "F-n"
}

export interface StudentRecord {
  /** Zero-based row index from uploaded file */
  rowIndex: number;
  seatNo: string;
  spId: string;
  name: string;
  gender: string;
  group: GroupName;
  batch: string;
  examType: string;
  result: ResultStatus | string;
  sgpaRaw: string;
  /** Numeric SGPA only for passed students with valid numeric SGPA */
  sgpaNum: number | null;
  /** Parsed fail count when sgpaRaw matches F-n */
  sgpaFailedCount: number | null;
  ordinance: string;
  subjects: Record<SubjectCode, SubjectMark>;
  externalTotal: RawCellValue;
  internalTotal: RawCellValue;
  examTotal: RawCellValue;
  /** Recalculated strictly as Total / 550 * 100 (or null when Total is non-numeric). */
  percentage: number | null;
  semesters: SemesterEntry[];
  failedSubjectsRaw: string;
  failedSubjects: string[];
  graceMarks: string;
  pdfPage: string;
  /** Optional extra columns attached from connected/merged files (e.g. Phone, Category, ABC ID, Enrollment No). */
  extraFields?: Record<string, string>;
}

export interface ValidationIssue {
  severity: 'error' | 'warning';
  message: string;
}

export interface ValidationSummary {
  fileName: string;
  sheetName: string;
  fileType: 'xlsx' | 'csv' | 'pdf';
  totalRows: number;
  totalColumns: number;
  valid: boolean;
  hasSem6: boolean;
  hasPdfPage: boolean;
  subjectCodes?: SubjectCode[];
  semesterLabel?: string;
  /** Ordered list of extra column names attached via Connect / Merge Files. */
  extraColumns?: string[];
  missingColumns: string[];
  issues: ValidationIssue[];
  parsedAt: string;
  resultCounts: Record<string, number>;
  groupCounts: Record<string, number>;
  genderCounts: Record<string, number>;
  batches: string[];
}

export interface ParsedDataset {
  students: StudentRecord[];
  summary: ValidationSummary;
  /** Raw headers discovered (row1 + row2) for diagnostics */
  headers: Array<{ index: number; group: string; field: string }>;
}
