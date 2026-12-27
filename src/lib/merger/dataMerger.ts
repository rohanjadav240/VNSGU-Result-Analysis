import ExcelJS from 'exceljs';
import type { ParsedDataset, RawCellValue, StudentRecord, SubjectCode, SubjectMark } from '../../types/student';
import { getDatasetSubjectCodes } from '../../types/student';
import { parseCsvText } from '../parser/csvParser';
import { parsePdfFile } from '../parser/pdfParser';

export type MatchMode = 'exact' | 'case_insensitive' | 'normalized' | 'token_sorted' | 'fuzzy';
export type JoinType = 'left' | 'inner' | 'right' | 'full' | 'append';
export type ConflictPolicy = 'keep_base' | 'overwrite' | 'fill_blank' | 'keep_both';

export interface JoinRule {
  id: string;
  baseKey: string;
  secondaryKey: string;
  mode: MatchMode;
  /** Used only when mode === 'fuzzy' (0.50 to 0.99). */
  fuzzyThreshold: number;
}

export interface TabularSheetMeta {
  name: string;
  hidden: boolean;
  rowCount: number;
  colCount: number;
  /** Raw matrix (0-based rows, 0-based cols) of sanitized strings. */
  rawRows: string[][];
  suggestedHeaderRow: number; // 0-based index
}

export interface TabularWorkbook {
  fileName: string;
  fileType: 'xlsx' | 'csv' | 'pdf';
  sheets: TabularSheetMeta[];
}

export interface ExtractedSheetTable {
  headers: string[];
  rows: Array<Record<string, string>>;
  skippedDividers: number;
  skippedBlanks: number;
}

export interface CandidateMatch {
  index: number; // row index in target table (base student index or secondary row index)
  label: string;
  subLabel: string;
  score: number; // 0..1
  reason: string;
}

export interface MatchedPair {
  baseIndex: number; // index into baseStudents array
  secIndex: number; // index into secondaryRows array
  ruleId: string;
  ruleLabel: string;
  score: number;
  baseKeyVal: string;
  secKeyVal: string;
  /** Name similarity (0..1) when a name column is available on both sides. */
  nameSim?: number | null;
  /** True when matched by ID (e.g. SPID) but the two names look suspiciously different. */
  hasNameConflict?: boolean;
  isManual?: boolean;
}

export type UnmatchedBaseReason =
  | 'WITHDRAWN'
  | 'ATKT_OR_OLD_BATCH'
  | 'FAIL_BACKLOG'
  | 'ABSENT'
  | 'REGULAR_MISSING';

export interface UnmatchedBaseEntry {
  baseIndex: number;
  suggestions: CandidateMatch[];
  reason: UnmatchedBaseReason;
  reasonLabel: string;
}

export function classifyUnmatchedBaseStudent(
  stu: StudentRecord,
  dominantBatch: string,
): { reason: UnmatchedBaseReason; reasonLabel: string } {
  const res = String(stu.result ?? '').toUpperCase();
  const examType = (stu.examType ?? '').toUpperCase();
  if (res === 'WITHDRAWN') {
    return { reason: 'WITHDRAWN', reasonLabel: 'Withdrawn' };
  }
  const isOldBatch = Boolean(dominantBatch && stu.batch && stu.batch !== dominantBatch);
  if (isOldBatch || /\b(ATKT|AT\.K\.T|REPEATER|EXTERNAL|EX-?STUDENT)\b/.test(examType)) {
    const detail = isOldBatch ? stu.batch : stu.examType;
    return { reason: 'ATKT_OR_OLD_BATCH', reasonLabel: `ATKT / Old Batch (${detail})` };
  }
  if (res === 'ABSENT') {
    return { reason: 'ABSENT', reasonLabel: 'Absent' };
  }
  if (res === 'FAIL' || (stu.sgpaFailedCount ?? 0) > 0 || stu.failedSubjects.length > 0) {
    const fCount = stu.sgpaFailedCount ?? stu.failedSubjects.length;
    return {
      reason: 'FAIL_BACKLOG',
      reasonLabel: fCount > 0 ? `Fail / Backlog (F-${fCount})` : 'Fail / Backlog',
    };
  }
  return { reason: 'REGULAR_MISSING', reasonLabel: 'Regular — Check Manually' };
}

export interface UnmatchedSecondaryEntry {
  secIndex: number;
  suggestions: CandidateMatch[];
}

export interface DuplicateKeyGroup {
  source: 'base' | 'secondary';
  keyValue: string;
  entries: Array<{
    index: number;
    label: string;
    subLabel: string;
  }>;
}

export interface MergePreview {
  matched: MatchedPair[];
  unmatchedBase: UnmatchedBaseEntry[];
  unmatchedSecondary: UnmatchedSecondaryEntry[];
  duplicateBaseCount: number;
  duplicateSecondaryCount: number;
  duplicateKeys: DuplicateKeyGroup[];
}

export type BaseUnmatchedAction =
  | { type: 'keep_as_is' }
  | { type: 'keep_as_atkt' }
  | { type: 'keep_as_withdrawn' }
  | { type: 'skip' }
  | { type: 'manual_link'; secIndex: number };

export type SecondaryUnmatchedAction =
  | { type: 'skip' }
  | { type: 'add_new' }
  | { type: 'manual_link'; baseIndex: number };

export interface MergeConfig {
  joinType: JoinType;
  rules: JoinRule[];
  conflictPolicy: ConflictPolicy;
  selectedColumns: string[];
  /** Prefix added to attached columns when conflictPolicy === 'keep_both' or always if non-empty. */
  columnPrefix: string;
}

const EXCEL_ERROR_RE = /^(?:#(?:N\/A|NAME\?|VALUE!|REF!|DIV\/0!|NUM!|NULL!|CALC!|SPILL!)\*?|ERR:\d+\*?)$/i;
const DIVIDER_ROW_RE = /^(?:DIV(?:ISION)?[\s\-_]*\d+|DIV[\s\-_]*[A-Z]|SEC(?:TION)?[\s\-_]*[A-Z0-9]+|BATCH[\s\-_]*\d+|GROUP[\s\-_]*[A-Z0-9]+)$/i;

/** Base student keys available for joining. */
export const BUILTIN_BASE_KEYS: Array<{ value: string; label: string }> = [
  { value: 'spId', label: 'SP ID' },
  { value: 'seatNo', label: 'Seat No' },
  { value: 'name', label: 'Student Name' },
  { value: 'group', label: 'Group' },
  { value: 'batch', label: 'Batch' },
  { value: 'gender', label: 'Gender' },
  { value: 'result', label: 'Result' },
];

export function sanitizeCellValue(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return '';
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if ('error' in obj) return '';
    if ('result' in obj) return sanitizeCellValue(obj.result);
    if ('richText' in obj && Array.isArray(obj.richText)) {
      return sanitizeCellValue(obj.richText.map((rt) => (rt as { text?: string }).text ?? '').join(''));
    }
    if ('text' in obj) return sanitizeCellValue(obj.text);
    return '';
  }
  const str = String(raw)
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!str || EXCEL_ERROR_RE.test(str)) return '';
  return str;
}

/** Detect the most likely header row index (0-based) within the top 15 rows. */
export function detectHeaderRowIndex(rawRows: string[][]): number {
  const limit = Math.min(rawRows.length, 15);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < limit; i++) {
    const row = rawRows[i] ?? [];
    const nonEmpty = row.map((c) => c.trim()).filter(Boolean);
    if (nonEmpty.length < 2) continue;
    const unique = new Set(nonEmpty.map((c) => c.toUpperCase()));
    // Prefer rows with many unique cells and typical header keywords
    const keywordBonus = nonEmpty.reduce((acc, c) => {
      if (/\b(NAME|SPID|SP\s*ID|SEAT|ID|ROLL|ENROLL|PHONE|EMAIL|GENDER|CATEGORY|ABC|BIRTH|DOB|BLOOD|ADDRESS)\b/i.test(c)) {
        return acc + 2;
      }
      return acc;
    }, 0);
    // Penalize rows that are almost entirely repeated (merged title banner)
    const uniquenessRatio = unique.size / nonEmpty.length;
    const score = unique.size * uniquenessRatio * 2 + keywordBonus;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/** Deduplicate header labels cleanly, e.g. ["BLOOD GROUP", "BLOOD GROUP"] -> ["BLOOD GROUP", "BLOOD GROUP (2)"]. */
export function deduplicateHeaders(rawHeaders: string[]): string[] {
  const seen = new Map<string, number>();
  return rawHeaders.map((h, idx) => {
    const base = h.trim() || `Column ${idx + 1}`;
    const key = base.toUpperCase();
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    return count === 1 ? base : `${base} (${count})`;
  });
}

export function extractTableFromSheet(
  rawRows: string[][],
  headerRowIndex: number,
  options?: { skipDividerRows?: boolean; cleanFormulaErrors?: boolean; captureDividerAsColumn?: boolean },
): ExtractedSheetTable {
  const skipDividers = options?.skipDividerRows ?? true;
  const captureDivision = options?.captureDividerAsColumn ?? true;
  const headerSlice = rawRows[headerRowIndex] ?? [];
  // Determine last non-empty header column
  let lastCol = -1;
  for (let c = 0; c < headerSlice.length; c++) {
    if ((headerSlice[c] ?? '').trim() !== '') lastCol = c;
  }
  // Also include columns that have data in subsequent rows
  for (let r = headerRowIndex + 1; r < rawRows.length; r++) {
    const row = rawRows[r] ?? [];
    for (let c = row.length - 1; c > lastCol; c--) {
      if ((row[c] ?? '').trim() !== '') {
        lastCol = c;
        break;
      }
    }
  }

  const trimmedHeaders = Array.from({ length: Math.max(0, lastCol + 1) }, (_, c) =>
    (headerSlice[c] ?? '').trim(),
  );
  const headers = deduplicateHeaders(trimmedHeaders);
  const existingDivCol = headers.find((h) => /^(?:DIV(?:ISION)?|SEC(?:TION)?)$/i.test(h.trim()));
  const rows: Array<Record<string, string>> = [];
  let skippedDividers = 0;
  let skippedBlanks = 0;
  let currentDivision = '';
  let foundAnyDivider = false;

  for (let r = headerRowIndex + 1; r < rawRows.length; r++) {
    const rawRow = rawRows[r] ?? [];
    const nonEmptyCells: string[] = [];
    for (let c = 0; c < headers.length; c++) {
      const val = (rawRow[c] ?? '').trim();
      if (val) nonEmptyCells.push(val);
    }
    if (nonEmptyCells.length === 0) {
      skippedBlanks++;
      continue;
    }
    if (nonEmptyCells.length === 1 && DIVIDER_ROW_RE.test(nonEmptyCells[0])) {
      if (captureDivision) {
        currentDivision = nonEmptyCells[0].toUpperCase().replace(/\s+/g, ' ').trim();
        foundAnyDivider = true;
      }
      if (skipDividers) {
        skippedDividers++;
        continue;
      }
    }
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      const rawVal = (rawRow[c] ?? '').trim();
      obj[headers[c]] = options?.cleanFormulaErrors !== false && EXCEL_ERROR_RE.test(rawVal) ? '' : rawVal;
    }
    if (captureDivision && !existingDivCol) {
      obj.DIVISION = currentDivision;
    }
    rows.push(obj);
  }

  const finalHeaders =
    captureDivision && foundAnyDivider && !existingDivCol ? [...headers, 'DIVISION'] : headers;
  if (!(captureDivision && foundAnyDivider && !existingDivCol)) {
    for (const row of rows) {
      delete row.DIVISION;
    }
  }

  return { headers: finalHeaders, rows, skippedDividers, skippedBlanks };
}

/** Load an .xlsx, .csv, or .pdf file into a TabularWorkbook for connecting/merging. */
export async function loadTabularFile(file: File): Promise<TabularWorkbook> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.csv') || file.type === 'text/csv') {
    const text = await file.text();
    const matrix = parseCsvText(text).map((row) => row.map((c) => sanitizeCellValue(c)));
    const maxCols = matrix.reduce((m, r) => Math.max(m, r.length), 0);
    return {
      fileName: file.name,
      fileType: 'csv',
      sheets: [
        {
          name: 'CSV Data',
          hidden: false,
          rowCount: matrix.length,
          colCount: maxCols,
          rawRows: matrix,
          suggestedHeaderRow: detectHeaderRowIndex(matrix),
        },
      ],
    };
  }

  if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
    const parsed = await parsePdfFile(file);
    const subjectCodes = getDatasetSubjectCodes(parsed.students);
    const headers = [
      'Seat No',
      'SP ID',
      'Student Name',
      'Gender',
      'Group',
      'Batch',
      'Result',
      'SGPA',
      'External Total',
      'Internal Total',
      'Exam Total',
      'Percentage',
      'Ordinance',
      'Grace Marks',
      'Failed Subjects',
      ...subjectCodes.map((c) => `${c} Total`),
    ];
    const rows: string[][] = [headers];
    for (const s of parsed.students) {
      rows.push([
        s.seatNo,
        s.spId,
        s.name,
        s.gender,
        s.group,
        s.batch,
        String(s.result),
        s.sgpaRaw,
        s.externalTotal.raw,
        s.internalTotal.raw,
        s.examTotal.raw,
        s.percentage !== null ? s.percentage.toFixed(2) : '',
        s.ordinance,
        s.graceMarks,
        s.failedSubjectsRaw,
        ...subjectCodes.map((c) => s.subjects[c]?.total.raw ?? ''),
      ]);
    }
    return {
      fileName: file.name,
      fileType: 'pdf',
      sheets: [
        {
          name: parsed.summary.sheetName || 'PDF Result',
          hidden: false,
          rowCount: rows.length,
          colCount: headers.length,
          rawRows: rows,
          suggestedHeaderRow: 0,
        },
      ],
    };
  }

  // Excel (.xlsx)
  const buffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const sheets: TabularSheetMeta[] = workbook.worksheets.map((ws) => {
    const rawRows: string[][] = [];
    let maxCols = 0;
    ws.eachRow({ includeEmpty: true }, (row, rowNumber) => {
      // Ensure array index aligns with 1-based rowNumber
      while (rawRows.length < rowNumber - 1) rawRows.push([]);
      const vals = Array.isArray(row.values) ? row.values.slice(1) : [];
      const sanitized = vals.map((v) => sanitizeCellValue(v));
      if (sanitized.length > maxCols) maxCols = sanitized.length;
      rawRows.push(sanitized);
    });
    return {
      name: ws.name,
      hidden: ws.state !== 'visible',
      rowCount: rawRows.length,
      colCount: maxCols,
      rawRows,
      suggestedHeaderRow: detectHeaderRowIndex(rawRows),
    };
  });

  return {
    fileName: file.name,
    fileType: 'xlsx',
    sheets,
  };
}

/** Normalize value for comparison according to MatchMode. */
export function normalizeForMatch(value: string, mode: MatchMode): string {
  const trimmed = (value ?? '').replace(/\s+/g, ' ').trim();
  if (!trimmed) return '';
  if (mode === 'exact') return trimmed;
  if (mode === 'case_insensitive') return trimmed.toLowerCase();
  if (mode === 'normalized') {
    return trimmed.toLowerCase().replace(/[^a-z0-9]/g, '');
  }
  // token_sorted & fuzzy share token normalization
  const tokens = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .sort();
  return tokens.join(' ');
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

/** Computes similarity in [0, 1] combining token-sorted Levenshtein, token Jaccard, and space-stripped comparison. */
export function computeSimilarity(a: string, b: string): number {
  const na = normalizeForMatch(a, 'token_sorted');
  const nb = normalizeForMatch(b, 'token_sorted');
  if (!na || !nb) return 0;
  if (na === nb) return 1;

  // Handle joined/split names like "Trushank Kumar Rajesh Bhai" vs "TRUSHANKKUMAR RAJESHBHAI"
  const flatA = normalizeForMatch(a, 'normalized');
  const flatB = normalizeForMatch(b, 'normalized');
  if (flatA && flatB && flatA === flatB) return 1;

  const flatMax = Math.max(flatA.length, flatB.length);
  const flatSim = flatMax > 0 ? 1 - levenshtein(flatA, flatB) / flatMax : 0;

  const maxLen = Math.max(na.length, nb.length);
  const levSim = 1 - levenshtein(na, nb) / maxLen;

  const setA = new Set(na.split(' '));
  const setB = new Set(nb.split(' '));
  let inter = 0;
  for (const t of setA) if (setB.has(t)) inter++;
  const union = setA.size + setB.size - inter;
  const jaccard = union > 0 ? inter / union : 0;

  return Math.max(levSim, flatSim, jaccard * 0.92 + levSim * 0.08);
}

export function getBaseFieldValue(student: StudentRecord, key: string): string {
  switch (key) {
    case 'spId':
      return student.spId;
    case 'seatNo':
      return student.seatNo;
    case 'name':
      return student.name;
    case 'group':
      return student.group;
    case 'batch':
      return student.batch;
    case 'gender':
      return student.gender;
    case 'result':
      return String(student.result);
    default:
      return student.extraFields?.[key] ?? '';
  }
}

export function getAvailableBaseKeys(_students: StudentRecord[], extraColumns?: string[]): Array<{ value: string; label: string }> {
  const extras = extraColumns ?? [];
  const base = [...BUILTIN_BASE_KEYS];
  const existing = new Set(base.map((b) => b.value));
  for (const col of extras) {
    if (!existing.has(col)) {
      base.push({ value: col, label: `${col} (extra)` });
    }
  }
  return base;
}

export function suggestDefaultRules(secondaryHeaders: string[]): JoinRule[] {
  const rules: JoinRule[] = [];
  const findHeader = (re: RegExp) => secondaryHeaders.find((h) => re.test(h.trim()));

  const spIdCol = findHeader(/^(?:SP\s*ID|SPID|SPDID|UNI(?:VERSITY)?\s*ID)$/i);
  const seatCol = findHeader(/^(?:SEAT\s*NO\.?|SEAT|ROLL\s*NO\.?)$/i);
  const nameCol = findHeader(/^(?:STUDENT\s*NAME|FULL\s*NAME|NAME)$/i);

  // Rule #1: Normalized SP ID (any duplicate SPIDs automatically cascade to Rule #2 -> Rule #3)
  if (spIdCol) {
    rules.push({
      id: 'rule-spid',
      baseKey: 'spId',
      secondaryKey: spIdCol,
      mode: 'normalized',
      fuzzyThreshold: 0.85,
    });
  }

  if (seatCol) {
    rules.push({
      id: 'rule-seat',
      baseKey: 'seatNo',
      secondaryKey: seatCol,
      mode: 'normalized',
      fuzzyThreshold: 0.85,
    });
  }

  // Rule #2: Token-order insensitive Student Name
  if (nameCol) {
    rules.push({
      id: 'rule-name-token',
      baseKey: 'name',
      secondaryKey: nameCol,
      mode: 'token_sorted',
      fuzzyThreshold: 0.82,
    });
  }

  // Rule #3: Fuzzy Student Name fallback (82% threshold)
  if (nameCol) {
    rules.push({
      id: 'rule-name-fuzzy',
      baseKey: 'name',
      secondaryKey: nameCol,
      mode: 'fuzzy',
      fuzzyThreshold: 0.82,
    });
  }

  if (rules.length === 0 && secondaryHeaders.length > 0) {
    rules.push({
      id: 'rule-custom-1',
      baseKey: 'spId',
      secondaryKey: secondaryHeaders[0],
      mode: 'normalized',
      fuzzyThreshold: 0.8,
    });
  }

  return rules;
}

export function getRuleLabel(rule: JoinRule): string {
  const modeLabels: Record<MatchMode, string> = {
    exact: 'Exact',
    case_insensitive: 'Case-insensitive',
    normalized: 'Normalized',
    token_sorted: 'Token-order',
    fuzzy: `Fuzzy ≥${Math.round(rule.fuzzyThreshold * 100)}%`,
  };
  return `${rule.baseKey} ↔ ${rule.secondaryKey} (${modeLabels[rule.mode]})`;
}

export function computeMergePreview(
  baseStudents: StudentRecord[],
  secondaryRows: Array<Record<string, string>>,
  rules: JoinRule[],
  keyOverrides?: {
    base?: Record<number, Record<string, string>>;
    secondary?: Record<number, Record<string, string>>;
  },
): MergePreview {
  const matchedBase = new Set<number>();
  const matchedSec = new Set<number>();
  const matched: MatchedPair[] = [];

  const getBaseVal = (idx: number, key: string) =>
    keyOverrides?.base?.[idx]?.[key] ?? getBaseFieldValue(baseStudents[idx], key);
  const getSecVal = (idx: number, key: string) =>
    keyOverrides?.secondary?.[idx]?.[key] ?? (secondaryRows[idx]?.[key] ?? '');

  // Helper to pick best name column in secondary rows for tie-breaking & candidate suggestions
  const sampleSecKeys = secondaryRows[0] ? Object.keys(secondaryRows[0]) : [];
  const secNameCol =
    rules.find((r) => r.baseKey === 'name')?.secondaryKey ??
    sampleSecKeys.find((k) => /NAME/i.test(k)) ??
    sampleSecKeys[0] ??
    '';
  const secIdCol =
    rules.find((r) => r.baseKey === 'spId')?.secondaryKey ??
    sampleSecKeys.find((k) => /SP\s*ID|SPID|ID|SEAT|ROLL/i.test(k)) ??
    '';
  const secDivCol = sampleSecKeys.find((k) => /^(?:DIV(?:ISION)?|SEC(?:TION)?)$/i.test(k.trim())) ?? '';

  // Run ordered fallback rules.
  // If a rule encounters a duplicate key on either side and another rule follows it,
  // defer that duplicate to the next rule (Rule 1 -> Rule 2 -> Rule 3).
  const activeRules = rules.filter((r) => r.baseKey && r.secondaryKey);
  for (let rIdx = 0; rIdx < activeRules.length; rIdx++) {
    const rule = activeRules[rIdx];
    const hasNextRule = rIdx < activeRules.length - 1;
    const ruleLabel = getRuleLabel(rule);

    if (rule.mode !== 'fuzzy') {
      const baseIndexMap = new Map<string, number[]>();
      for (let i = 0; i < baseStudents.length; i++) {
        if (matchedBase.has(i)) continue;
        const norm = normalizeForMatch(getBaseVal(i, rule.baseKey), rule.mode);
        if (!norm) continue;
        const list = baseIndexMap.get(norm);
        if (list) list.push(i);
        else baseIndexMap.set(norm, [i]);
      }

      const secIndexMap = new Map<string, number[]>();
      for (let j = 0; j < secondaryRows.length; j++) {
        if (matchedSec.has(j)) continue;
        const norm = normalizeForMatch(getSecVal(j, rule.secondaryKey), rule.mode);
        if (!norm) continue;
        const list = secIndexMap.get(norm);
        if (list) list.push(j);
        else secIndexMap.set(norm, [j]);
      }

      for (let i = 0; i < baseStudents.length; i++) {
        if (matchedBase.has(i)) continue;
        const rawB = getBaseVal(i, rule.baseKey);
        const norm = normalizeForMatch(rawB, rule.mode);
        if (!norm) continue;
        const baseDupes = baseIndexMap.get(norm)?.filter((idx) => !matchedBase.has(idx)) ?? [];
        const candidates = secIndexMap.get(norm)?.filter((c) => !matchedSec.has(c)) ?? [];
        if (candidates.length === 0) continue;

        const isDuplicate = baseDupes.length > 1 || candidates.length > 1;
        // Defer duplicates to Rule 2 / Rule 3 when fallback rules remain
        if (isDuplicate && hasNextRule) {
          continue;
        }

        let pick = candidates[0];
        let matchScore = 1;
        let nameSim: number | null = null;
        let hasNameConflict = false;

        if (rule.baseKey !== 'name' && secNameCol) {
          const baseName = baseStudents[i].name ?? '';
          const ranked = candidates
            .map((c) => ({
              idx: c,
              sim: baseName ? computeSimilarity(baseName, secondaryRows[c]?.[secNameCol] ?? '') : 0,
            }))
            .sort((a, b) => b.sim - a.sim);
          pick = ranked[0].idx;
          nameSim = ranked[0].sim;
          // Flag suspiciously different names visually in the Matched tab (still follows Rule 1 strictly)
          if (baseName && secondaryRows[pick]?.[secNameCol] && nameSim < 0.72) {
            hasNameConflict = true;
          }
          if (isDuplicate) {
            matchScore = nameSim;
          }
        } else if (rule.baseKey === 'name') {
          nameSim = 1;
        }

        matchedBase.add(i);
        matchedSec.add(pick);
        matched.push({
          baseIndex: i,
          secIndex: pick,
          ruleId: rule.id,
          ruleLabel: isDuplicate && rule.baseKey !== 'name' ? `${ruleLabel} (name tie-break)` : ruleLabel,
          score: matchScore,
          baseKeyVal: rawB,
          secKeyVal: getSecVal(pick, rule.secondaryKey),
          nameSim,
          hasNameConflict,
        });
      }
    } else {
      // Fuzzy pass: greedy best-first above threshold
      const pairs: Array<{ i: number; j: number; score: number }> = [];
      for (let i = 0; i < baseStudents.length; i++) {
        if (matchedBase.has(i)) continue;
        const bVal = getBaseVal(i, rule.baseKey);
        if (!bVal) continue;
        for (let j = 0; j < secondaryRows.length; j++) {
          if (matchedSec.has(j)) continue;
          const sVal = getSecVal(j, rule.secondaryKey);
          if (!sVal) continue;
          const score = computeSimilarity(bVal, sVal);
          if (score >= rule.fuzzyThreshold) {
            pairs.push({ i, j, score });
          }
        }
      }
      pairs.sort((a, b) => b.score - a.score);
      for (const p of pairs) {
        if (matchedBase.has(p.i) || matchedSec.has(p.j)) continue;
        matchedBase.add(p.i);
        matchedSec.add(p.j);
        matched.push({
          baseIndex: p.i,
          secIndex: p.j,
          ruleId: rule.id,
          ruleLabel,
          score: p.score,
          baseKeyVal: getBaseVal(p.i, rule.baseKey),
          secKeyVal: getSecVal(p.j, rule.secondaryKey),
          nameSim: rule.baseKey === 'name' ? p.score : null,
          hasNameConflict: false,
        });
      }
    }
  }

  // Only report duplicate keys that remain UNRESOLVED after running Rule 1 -> Rule 2 -> Rule 3.
  // If a duplicate found in Rule 1 was cleanly resolved by Rule 2 or Rule 3, it is removed from duplicateKeys.
  let duplicateBaseCount = 0;
  let duplicateSecondaryCount = 0;
  const duplicateKeys: DuplicateKeyGroup[] = [];
  if (activeRules.length > 0) {
    const r0 = activeRules[0];
    const bGroups = new Map<string, number[]>();
    const sGroups = new Map<string, number[]>();
    for (let i = 0; i < baseStudents.length; i++) {
      if (matchedBase.has(i)) continue;
      const k = normalizeForMatch(getBaseVal(i, r0.baseKey), 'normalized');
      if (!k) continue;
      const list = bGroups.get(k);
      if (list) list.push(i);
      else bGroups.set(k, [i]);
    }
    for (let j = 0; j < secondaryRows.length; j++) {
      if (matchedSec.has(j)) continue;
      const k = normalizeForMatch(getSecVal(j, r0.secondaryKey), 'normalized');
      if (!k) continue;
      const list = sGroups.get(k);
      if (list) list.push(j);
      else sGroups.set(k, [j]);
    }
    for (const [k, indices] of bGroups.entries()) {
      if (indices.length > 1) {
        duplicateBaseCount += indices.length - 1;
        duplicateKeys.push({
          source: 'base',
          keyValue: getBaseVal(indices[0], r0.baseKey) || k,
          entries: indices.map((idx) => ({
            index: idx,
            label: baseStudents[idx].name || `Row ${idx + 1}`,
            subLabel: `Seat ${baseStudents[idx].seatNo || '—'} · ${baseStudents[idx].group || '—'}`,
          })),
        });
      }
    }
    for (const [k, indices] of sGroups.entries()) {
      if (indices.length > 1) {
        duplicateSecondaryCount += indices.length - 1;
        duplicateKeys.push({
          source: 'secondary',
          keyValue: getSecVal(indices[0], r0.secondaryKey) || k,
          entries: indices.map((idx) => {
            const row = secondaryRows[idx];
            const divPart = secDivCol && row[secDivCol] ? ` · ${row[secDivCol]}` : '';
            return {
              index: idx,
              label: secNameCol ? row[secNameCol] || `Row ${idx + 1}` : `Row ${idx + 1}`,
              subLabel: `Row #${idx + 1}${divPart}`,
            };
          }),
        });
      }
    }
  }

  // Suggest top 3 unmatched candidates for each unmatched base row
  const unmatchedBaseIndices: number[] = [];
  for (let i = 0; i < baseStudents.length; i++) {
    if (!matchedBase.has(i)) unmatchedBaseIndices.push(i);
  }
  const unmatchedSecIndices: number[] = [];
  for (let j = 0; j < secondaryRows.length; j++) {
    if (!matchedSec.has(j)) unmatchedSecIndices.push(j);
  }

  // Determine the most common batch in the base dataset so old-batch/ATKT students stand out automatically
  const batchCounts = new Map<string, number>();
  for (const s of baseStudents) {
    if (s.batch) batchCounts.set(s.batch, (batchCounts.get(s.batch) ?? 0) + 1);
  }
  let dominantBatch = '';
  let maxBatchCount = 0;
  for (const [b, cnt] of batchCounts.entries()) {
    if (cnt > maxBatchCount) {
      dominantBatch = b;
      maxBatchCount = cnt;
    }
  }

  const unmatchedBase: UnmatchedBaseEntry[] = unmatchedBaseIndices.map((i) => {
    const stu = baseStudents[i];
    const { reason, reasonLabel } = classifyUnmatchedBaseStudent(stu, dominantBatch);
    const scored: CandidateMatch[] = [];
    for (const j of unmatchedSecIndices) {
      const row = secondaryRows[j];
      const nameSim = secNameCol ? computeSimilarity(stu.name, row[secNameCol] ?? '') : 0;
      const idVal = secIdCol ? row[secIdCol] ?? '' : '';
      const idMatch =
        idVal && stu.spId && normalizeForMatch(idVal, 'normalized') === normalizeForMatch(stu.spId, 'normalized')
          ? 1
          : 0;
      const score = Math.max(nameSim, idMatch);
      if (score >= 0.45) {
        scored.push({
          index: j,
          label: secNameCol ? row[secNameCol] || `Row ${j + 1}` : `Row ${j + 1}`,
          subLabel: secIdCol ? `${secIdCol}: ${idVal || '—'}` : `Row #${j + 1}`,
          score,
          reason: idMatch === 1 ? 'Exact ID' : `${Math.round(nameSim * 100)}% name match`,
        });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    return { baseIndex: i, suggestions: scored.slice(0, 3), reason, reasonLabel };
  });

  const unmatchedSecondary: UnmatchedSecondaryEntry[] = unmatchedSecIndices.map((j) => {
    const row = secondaryRows[j];
    const secName = secNameCol ? row[secNameCol] ?? '' : '';
    const secId = secIdCol ? row[secIdCol] ?? '' : '';
    const scored: CandidateMatch[] = [];
    for (const i of unmatchedBaseIndices) {
      const stu = baseStudents[i];
      const nameSim = secName ? computeSimilarity(stu.name, secName) : 0;
      const idMatch =
        secId && stu.spId && normalizeForMatch(secId, 'normalized') === normalizeForMatch(stu.spId, 'normalized')
          ? 1
          : 0;
      const score = Math.max(nameSim, idMatch);
      if (score >= 0.45) {
        scored.push({
          index: i,
          label: stu.name || stu.seatNo,
          subLabel: `Seat ${stu.seatNo || '—'} · SP ID ${stu.spId || '—'}`,
          score,
          reason: idMatch === 1 ? 'Exact ID' : `${Math.round(nameSim * 100)}% name match`,
        });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    return { secIndex: j, suggestions: scored.slice(0, 3) };
  });

  return {
    matched,
    unmatchedBase,
    unmatchedSecondary,
    duplicateBaseCount,
    duplicateSecondaryCount,
    duplicateKeys,
  };
}

function makeBlankRawCell(): RawCellValue {
  return { raw: '', num: null, code: null };
}

function createPlaceholderStudentFromSecondary(
  rowIndex: number,
  secRow: Record<string, string>,
  subjectCodes: SubjectCode[],
  attachedCols: string[],
): StudentRecord {
  const findCol = (re: RegExp) => Object.keys(secRow).find((k) => re.test(k.trim()));
  const seatCol = findCol(/^(?:SEAT\s*NO\.?|SEAT|ID|ROLL\s*NO\.?)$/i);
  const spIdCol = findCol(/^(?:SP\s*ID|SPID|SPDID)$/i);
  const nameCol = findCol(/^(?:STUDENT\s*NAME|FULL\s*NAME|NAME)$/i);
  const genderCol = findCol(/^(?:GENDER|SEX)$/i);
  const groupCol = findCol(/^(?:GROUP|STREAM|BRANCH|SPECIALIZATION)$/i);
  const batchCol = findCol(/^(?:BATCH|YEAR)$/i);

  const subjects = {} as Record<SubjectCode, SubjectMark>;
  for (const code of subjectCodes) {
    subjects[code] = {
      code,
      name: code,
      maxMarks: code === 'SEC' ? 50 : 100,
      hasTheoryPractical: false,
      extTh: null,
      extPr: null,
      ext: makeBlankRawCell(),
      intTh: null,
      intPr: null,
      int: makeBlankRawCell(),
      total: makeBlankRawCell(),
      percentage: null,
      grade: '',
      gp: makeBlankRawCell(),
      status: '',
    };
  }

  const extraFields: Record<string, string> = {};
  for (const col of attachedCols) {
    extraFields[col] = secRow[col] ?? '';
  }

  const rawGender = genderCol ? (secRow[genderCol] ?? '').trim() : '';
  const normGender = rawGender
    ? rawGender.toUpperCase().startsWith('F')
      ? 'Female'
      : rawGender.toUpperCase().startsWith('M')
        ? 'Male'
        : rawGender
    : '';

  return {
    rowIndex,
    seatNo: (seatCol ? secRow[seatCol] : '') || `NEW-${rowIndex + 1}`,
    spId: spIdCol ? secRow[spIdCol] : '',
    name: (nameCol ? secRow[nameCol] : '') || `Record ${rowIndex + 1}`,
    gender: normGender,
    group: (groupCol ? secRow[groupCol] : '') || 'Connected',
    batch: (batchCol ? secRow[batchCol] : '') || '',
    examType: 'Connected',
    result: 'PASS',
    sgpaRaw: '',
    sgpaNum: null,
    sgpaFailedCount: null,
    ordinance: '',
    subjects,
    externalTotal: makeBlankRawCell(),
    internalTotal: makeBlankRawCell(),
    examTotal: makeBlankRawCell(),
    percentage: null,
    semesters: [],
    failedSubjectsRaw: '',
    failedSubjects: [],
    graceMarks: '',
    pdfPage: '',
    extraFields,
  };
}

function attachSecondaryFields(
  student: StudentRecord,
  secRow: Record<string, string>,
  config: MergeConfig,
  existingCols: Set<string>,
  connectedTag: string,
): { student: StudentRecord; addedColNames: string[] } {
  const nextExtra: Record<string, string> = { ...(student.extraFields ?? {}) };
  const addedColNames: string[] = [];

  for (const col of config.selectedColumns) {
    const incomingVal = (secRow[col] ?? '').trim();
    const baseName = config.columnPrefix ? `${config.columnPrefix}${col}` : col;

    // Determine target field name
    const existsInExtra = existingCols.has(baseName) || baseName in nextExtra;
    const isCoreField = ['seatNo', 'spId', 'name', 'gender', 'group', 'batch', 'result'].includes(baseName);

    let targetName = baseName;
    if (config.conflictPolicy === 'keep_both' && (existsInExtra || isCoreField)) {
      targetName = `${baseName} (${connectedTag})`;
    }

    const currentVal = nextExtra[targetName] ?? '';
    if (config.conflictPolicy === 'keep_base' && currentVal) {
      // Keep existing non-empty value
    } else if (config.conflictPolicy === 'fill_blank') {
      if (!currentVal && incomingVal) nextExtra[targetName] = incomingVal;
      else if (!(targetName in nextExtra)) nextExtra[targetName] = currentVal;
    } else {
      // overwrite or keep_both (targetName is already suffixed)
      nextExtra[targetName] = incomingVal;
    }

    addedColNames.push(targetName);
  }

  return {
    student: { ...student, extraFields: nextExtra },
    addedColNames,
  };
}

function recountSummary(baseDataset: ParsedDataset, students: StudentRecord[], extraColumns: string[], connectedFileName: string) {
  const resultCounts: Record<string, number> = {};
  const groupCounts: Record<string, number> = {};
  const genderCounts: Record<string, number> = {};
  const batchSet = new Set<string>();

  for (const s of students) {
    const res = String(s.result || 'UNKNOWN');
    resultCounts[res] = (resultCounts[res] ?? 0) + 1;
    if (s.group) groupCounts[s.group] = (groupCounts[s.group] ?? 0) + 1;
    if (s.gender) genderCounts[s.gender] = (genderCounts[s.gender] ?? 0) + 1;
    if (s.batch) batchSet.add(s.batch);
  }

  return {
    ...baseDataset.summary,
    fileName: `${baseDataset.summary.fileName} + ${connectedFileName}`,
    totalRows: students.length,
    totalColumns: baseDataset.summary.totalColumns + extraColumns.length,
    extraColumns,
    parsedAt: new Date().toISOString(),
    resultCounts,
    groupCounts,
    genderCounts,
    batches: Array.from(batchSet).sort(),
  };
}

/**
 * Applies join type, conflict resolution, and per-record unmatched decisions
 * to produce a new ParsedDataset ready to replace the live dataset or export.
 */
export function applyMergeDecisions(params: {
  baseDataset: ParsedDataset;
  secondaryRows: Array<Record<string, string>>;
  connectedFileName: string;
  preview: MergePreview;
  config: MergeConfig;
  baseDecisions?: Record<number, BaseUnmatchedAction>;
  secondaryDecisions?: Record<number, SecondaryUnmatchedAction>;
}): ParsedDataset {
  const { baseDataset, secondaryRows, connectedFileName, preview, config } = params;
  const baseDecisions = params.baseDecisions ?? {};
  const secondaryDecisions = params.secondaryDecisions ?? {};

  const existingExtraCols = baseDataset.summary.extraColumns ?? [];
  const existingExtraSet = new Set(existingExtraCols);
  const connectedTag = connectedFileName.replace(/\.(xlsx|xls|csv|pdf)$/i, '').slice(0, 20) || 'Connected';
  const subjectCodes = baseDataset.summary.subjectCodes ?? getDatasetSubjectCodes(baseDataset.students);

  // Build effective base -> secondary map (auto-matched + manual links)
  const baseToSec = new Map<number, number>();
  const usedSec = new Set<number>();
  for (const m of preview.matched) {
    baseToSec.set(m.baseIndex, m.secIndex);
    usedSec.add(m.secIndex);
  }

  // Apply manual links from base side
  for (const entry of preview.unmatchedBase) {
    const decision = baseDecisions[entry.baseIndex];
    if (decision?.type === 'manual_link' && !usedSec.has(decision.secIndex)) {
      baseToSec.set(entry.baseIndex, decision.secIndex);
      usedSec.add(decision.secIndex);
    }
  }
  // Apply manual links from secondary side
  for (const entry of preview.unmatchedSecondary) {
    const decision = secondaryDecisions[entry.secIndex];
    if (decision?.type === 'manual_link' && !baseToSec.has(decision.baseIndex) && !usedSec.has(entry.secIndex)) {
      baseToSec.set(decision.baseIndex, entry.secIndex);
      usedSec.add(entry.secIndex);
    }
  }

  const nextStudents: StudentRecord[] = [];
  const newColNamesSet = new Set<string>(existingExtraCols);

  const includeBaseRow = (baseIdx: number) => {
    const stu = baseDataset.students[baseIdx];
    const secIdx = baseToSec.get(baseIdx);
    if (secIdx !== undefined) {
      const { student, addedColNames } = attachSecondaryFields(
        stu,
        secondaryRows[secIdx],
        config,
        existingExtraSet,
        connectedTag,
      );
      addedColNames.forEach((c) => newColNamesSet.add(c));
      nextStudents.push({ ...student, rowIndex: nextStudents.length });
      return;
    }

    // Unmatched base row
    const decision = baseDecisions[baseIdx];
    if (decision?.type === 'skip') return;
    if (config.joinType === 'inner' || config.joinType === 'right') {
      if (
        decision?.type !== 'keep_as_is' &&
        decision?.type !== 'keep_as_atkt' &&
        decision?.type !== 'keep_as_withdrawn'
      ) {
        return;
      }
    }
    // Keep as-is / ATKT / Withdrawn (ensure extra column keys exist as '' for table consistency)
    const nextExtra: Record<string, string> = { ...(stu.extraFields ?? {}) };
    for (const col of config.selectedColumns) {
      const name = config.columnPrefix ? `${config.columnPrefix}${col}` : col;
      if (!(name in nextExtra)) nextExtra[name] = '';
      newColNamesSet.add(name);
    }

    let nextResult = stu.result;
    if (decision?.type === 'keep_as_atkt') {
      const divColName = Array.from(newColNamesSet).find((c) => /^(?:.*_)?(?:DIV(?:ISION)?|SEC(?:TION)?)$/i.test(c.trim()));
      if (divColName) nextExtra[divColName] = 'ATKT';
      else {
        nextExtra.DIVISION = 'ATKT';
        newColNamesSet.add('DIVISION');
      }
      nextExtra['MATCH STATUS'] = 'ATKT';
      newColNamesSet.add('MATCH STATUS');
    } else if (decision?.type === 'keep_as_withdrawn') {
      const divColName = Array.from(newColNamesSet).find((c) => /^(?:.*_)?(?:DIV(?:ISION)?|SEC(?:TION)?)$/i.test(c.trim()));
      if (divColName) nextExtra[divColName] = 'WITHDRAWN';
      else {
        nextExtra.DIVISION = 'WITHDRAWN';
        newColNamesSet.add('DIVISION');
      }
      nextExtra['MATCH STATUS'] = 'WITHDRAWN';
      newColNamesSet.add('MATCH STATUS');
      nextResult = 'WITHDRAWN';
    }

    nextStudents.push({ ...stu, result: nextResult, extraFields: nextExtra, rowIndex: nextStudents.length });
  };

  for (let i = 0; i < baseDataset.students.length; i++) {
    if (config.joinType === 'append') {
      includeBaseRow(i);
    } else {
      includeBaseRow(i);
    }
  }

  // Handle unmatched secondary rows
  for (let j = 0; j < secondaryRows.length; j++) {
    if (usedSec.has(j) && config.joinType !== 'append') continue;
    const decision = secondaryDecisions[j];
    const shouldAdd =
      config.joinType === 'append' ||
      config.joinType === 'right' ||
      config.joinType === 'full'
        ? decision?.type !== 'skip'
        : decision?.type === 'add_new';

    if (!shouldAdd) continue;

    const targetColNames = config.selectedColumns.map((col) =>
      config.columnPrefix ? `${config.columnPrefix}${col}` : col,
    );
    targetColNames.forEach((c) => newColNamesSet.add(c));
    const placeholder = createPlaceholderStudentFromSecondary(
      nextStudents.length,
      secondaryRows[j],
      subjectCodes,
      config.selectedColumns,
    );
    if (config.columnPrefix) {
      const prefixed: Record<string, string> = {};
      for (const col of config.selectedColumns) {
        prefixed[`${config.columnPrefix}${col}`] = secondaryRows[j][col] ?? '';
      }
      placeholder.extraFields = prefixed;
    }
    nextStudents.push(placeholder);
  }

  const finalExtraCols = Array.from(newColNamesSet);
  return {
    students: nextStudents,
    summary: recountSummary(baseDataset, nextStudents, finalExtraCols, connectedFileName),
    headers: baseDataset.headers,
  };
}

function csvEscape(v: string): string {
  const s = v ?? '';
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function triggerTextDownload(content: string, fileName: string, mime = 'text/csv;charset=utf-8;') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

/** Export a merged ParsedDataset (core fields + extra connected columns) to CSV. */
export function exportMergedDatasetCsv(dataset: ParsedDataset, fileName = 'combined_result_data.csv') {
  const extraCols = dataset.summary.extraColumns ?? [];
  const coreHeaders = [
    'Seat No',
    'SP ID',
    'Student Name',
    'Gender',
    'Group',
    'Batch',
    'Result',
    'SGPA',
    'External Total',
    'Internal Total',
    'Exam Total',
    'Percentage',
    'Ordinance',
    'Grace Marks',
    'Failed Subjects',
  ];
  const headers = [...coreHeaders, ...extraCols];
  const lines = [headers.map(csvEscape).join(',')];

  for (const s of dataset.students) {
    const coreVals = [
      s.seatNo,
      s.spId,
      s.name,
      s.gender,
      s.group,
      s.batch,
      String(s.result),
      s.sgpaRaw,
      s.externalTotal.raw,
      s.internalTotal.raw,
      s.examTotal.raw,
      s.percentage !== null ? s.percentage.toFixed(2) : '',
      s.ordinance,
      s.graceMarks,
      s.failedSubjectsRaw,
    ];
    const extraVals = extraCols.map((c) => s.extraFields?.[c] ?? '');
    lines.push([...coreVals, ...extraVals].map(csvEscape).join(','));
  }

  triggerTextDownload(lines.join('\r\n'), fileName);
}

import { computeConnectedAnalytics } from './connectedAnalytics';

/** Export a merged ParsedDataset to a professionally styled Excel (.xlsx) workbook with a Summary sheet. */
export async function exportMergedDatasetExcel(dataset: ParsedDataset, fileName = 'combined_result_data.xlsx') {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Result Analyzer';
  wb.created = new Date();

  const extraCols = dataset.summary.extraColumns ?? [];
  const coreHeaders = [
    'Seat No',
    'SP ID',
    'Student Name',
    'Gender',
    'Group',
    'Batch',
    'Result',
    'SGPA',
    'External Total',
    'Internal Total',
    'Exam Total',
    'Percentage',
    'Ordinance',
    'Grace Marks',
    'Failed Subjects',
  ];
  const headers = [...coreHeaders, ...extraCols];
  const totalCols = headers.length;
  const students = dataset.students;
  const passedCount = students.filter((s) => String(s.result).toUpperCase() === 'PASS').length;
  const failedCount = students.filter((s) => String(s.result).toUpperCase() === 'FAIL').length;
  const passPct = students.length > 0 ? ((passedCount / students.length) * 100).toFixed(1) : '0.0';

  const ws = wb.addWorksheet('Combined Data', {
    views: [{ state: 'frozen', xSplit: 3, ySplit: 4 }],
  });

  // Row 1: Branded Title Banner
  ws.mergeCells(1, 1, 1, totalCols);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = 'Combined Student Result Report';
  titleCell.font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E242B' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 30;

  // Row 2: Subtitle / Metadata Bar
  ws.mergeCells(2, 1, 2, totalCols);
  const metaCell = ws.getCell(2, 1);
  metaCell.value = `Total: ${students.length} students   |   Passed: ${passedCount} (${passPct}%)   |   Failed: ${failedCount}   |   Extra Columns: ${extraCols.length}   |   Generated: ${new Date().toLocaleDateString()}`;
  metaCell.font = { size: 9.5, color: { argb: 'FF334155' } };
  metaCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF2FF' } };
  metaCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(2).height = 20;

  // Row 3: Blank spacer
  ws.getRow(3).height = 6;

  // Row 4: Styled Header Row
  const headerRow = ws.addRow(headers);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, size: 9.5, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF5880DA' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF4169C4' } },
      bottom: { style: 'medium', color: { argb: 'FF1E242B' } },
      left: { style: 'thin', color: { argb: 'FF6B91E4' } },
      right: { style: 'thin', color: { argb: 'FF6B91E4' } },
    };
  });

  ws.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: 4 + students.length, column: totalCols },
  };

  // Columns whose values should be stored as text (@) so Excel never uses scientific notation
  const textColIndexes = new Set<number>([1, 2]);
  extraCols.forEach((col, i) => {
    if (/(?:ID|ENROLL|ABC|PHONE|MOBILE|CONTACT|AADHAR|NO\.?)/i.test(col)) {
      textColIndexes.add(coreHeaders.length + i + 1);
    }
  });

  const thinBorder = {
    top: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
    bottom: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
    left: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
    right: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
  };

  const maxLens = headers.map((h) => h.length);

  students.forEach((s, rIdx) => {
    const vals: Array<string | number> = [
      s.seatNo,
      s.spId,
      s.name,
      s.gender,
      s.group,
      s.batch,
      String(s.result),
      s.sgpaRaw,
      s.externalTotal.raw,
      s.internalTotal.raw,
      s.examTotal.raw,
      s.percentage !== null ? Number(s.percentage.toFixed(2)) : '',
      s.ordinance,
      s.graceMarks,
      s.failedSubjectsRaw,
      ...extraCols.map((c) => s.extraFields?.[c] ?? ''),
    ];
    const row = ws.addRow(vals);
    row.height = 19;
    const isAlt = rIdx % 2 === 1;
    const resultUpper = String(s.result).toUpperCase();

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const strVal = String(vals[colNumber - 1] ?? '');
      if (strVal.length > maxLens[colNumber - 1]) maxLens[colNumber - 1] = strVal.length;

      cell.font = { size: 9.5, color: { argb: 'FF1E293B' } };
      cell.border = thinBorder;
      cell.alignment = {
        vertical: 'middle',
        horizontal:
          colNumber === 3 || colNumber === 15
            ? 'left'
            : colNumber >= 8 && colNumber <= 12
              ? 'right'
              : 'center',
      };
      if (isAlt) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
      if (textColIndexes.has(colNumber)) {
        cell.numFmt = '@';
      }
      if (colNumber === 12 && typeof vals[colNumber - 1] === 'number') {
        cell.numFmt = '0.00"%"';
      }
      // Color-coded Result cell
      if (colNumber === 7) {
        if (resultUpper === 'PASS') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
          cell.font = { bold: true, size: 9, color: { argb: 'FF166534' } };
        } else if (resultUpper === 'FAIL') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
          cell.font = { bold: true, size: 9, color: { argb: 'FF991B1B' } };
        } else if (resultUpper === 'ATKT') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0E7FF' } };
          cell.font = { bold: true, size: 9, color: { argb: 'FF3730A3' } };
        } else if (resultUpper === 'ABSENT' || resultUpper === 'WITHDRAWN') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
          cell.font = { bold: true, size: 9, color: { argb: 'FF92400E' } };
        }
      }
    });
  });

  // Auto-fit column widths cleanly
  maxLens.forEach((len, idx) => {
    ws.getColumn(idx + 1).width = Math.max(10, Math.min(38, len + 3));
  });

  // Sheet 2: Executive Summary Sheet
  const analytics = computeConnectedAnalytics(students, extraCols);
  const sumWs = wb.addWorksheet('Summary');
  sumWs.mergeCells(1, 1, 1, 9);
  const sTitle = sumWs.getCell(1, 1);
  sTitle.value = 'Result & Connected Data Summary';
  sTitle.font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
  sTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E242B' } };
  sTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sumWs.getRow(1).height = 28;

  const addSummarySection = (
    sectionTitle: string,
    rows: Array<{ label: string; count: number; passed: number; failed: number; passRate: number; avgSgpa: number | null; avgPct: number | null; topperName: string; topperScore: string }>,
  ) => {
    if (rows.length === 0) return;
    sumWs.addRow([]);
    const stRow = sumWs.addRow([sectionTitle]);
    sumWs.mergeCells(stRow.number, 1, stRow.number, 9);
    stRow.getCell(1).font = { bold: true, size: 11, color: { argb: 'FF1E242B' } };
    stRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    stRow.height = 22;

    const hRow = sumWs.addRow(['Segment', 'Students', 'Passed', 'Failed', 'Pass %', 'Avg SGPA', 'Avg %', 'Topper', 'Top Score']);
    hRow.height = 20;
    hRow.eachCell((c) => {
      c.font = { bold: true, size: 9.5, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF5880DA' } };
      c.alignment = { vertical: 'middle', horizontal: 'center' };
    });

    for (const r of rows) {
      const dr = sumWs.addRow([
        r.label,
        r.count,
        r.passed,
        r.failed,
        Number(r.passRate.toFixed(1)),
        r.avgSgpa !== null ? Number(r.avgSgpa.toFixed(2)) : '',
        r.avgPct !== null ? Number(r.avgPct.toFixed(1)) : '',
        r.topperName,
        r.topperScore,
      ]);
      dr.eachCell({ includeEmpty: true }, (c, colNum) => {
        c.font = { size: 9.5 };
        c.border = thinBorder;
        c.alignment = { vertical: 'middle', horizontal: colNum === 1 || colNum === 8 ? 'left' : 'center' };
        if (colNum === 5 || colNum === 7) c.numFmt = '0.0"%"';
      });
    }
  };

  addSummarySection('Overall Breakdown', [
    {
      label: 'All Students',
      count: students.length,
      passed: passedCount,
      failed: failedCount,
      passRate: students.length > 0 ? (passedCount / students.length) * 100 : 0,
      avgSgpa: (() => {
        const vals = students.map((x) => x.sgpaNum).filter((v): v is number => v !== null);
        return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
      })(),
      avgPct: (() => {
        const vals = students.map((x) => x.percentage).filter((v): v is number => v !== null);
        return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
      })(),
      topperName: '—',
      topperScore: '—',
    },
  ]);
  if (analytics.divisionStats.length > 0) addSummarySection(`Division-wise (${analytics.detectedDivisionCol})`, analytics.divisionStats);
  addSummarySection('Gender-wise', analytics.genderStats);
  if (analytics.categoryStats.length > 0) addSummarySection(`Category-wise (${analytics.detectedCategoryCol})`, analytics.categoryStats);

  [18, 11, 10, 10, 11, 11, 10, 32, 14].forEach((w, i) => {
    sumWs.getColumn(i + 1).width = w;
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

/** Export unmatched records report as CSV. */
export function exportUnmatchedReportCsv(
  baseStudents: StudentRecord[],
  secondaryRows: Array<Record<string, string>>,
  secondaryHeaders: string[],
  preview: MergePreview,
  fileName = 'unmatched_records_report.csv',
) {
  const lines: string[] = [];
  lines.push(['Source', 'Key / ID', 'Name', 'Top Suggestion', 'Match Score', 'Details'].map(csvEscape).join(','));

  for (const entry of preview.unmatchedBase) {
    const s = baseStudents[entry.baseIndex];
    const top = entry.suggestions[0];
    lines.push(
      [
        'Base Dataset',
        s.spId || s.seatNo,
        s.name,
        top ? `${top.label} (${top.subLabel})` : 'None',
        top ? `${Math.round(top.score * 100)}%` : '—',
        `Seat: ${s.seatNo} | Group: ${s.group} | Result: ${s.result}`,
      ]
        .map(csvEscape)
        .join(','),
    );
  }

  const nameCol = secondaryHeaders.find((h) => /NAME/i.test(h)) ?? secondaryHeaders[0] ?? '';
  const idCol = secondaryHeaders.find((h) => /SP\s*ID|SPID|ID|SEAT|ROLL/i.test(h)) ?? '';
  for (const entry of preview.unmatchedSecondary) {
    const row = secondaryRows[entry.secIndex];
    const top = entry.suggestions[0];
    lines.push(
      [
        'Connected File',
        idCol ? row[idCol] ?? '' : '',
        nameCol ? row[nameCol] ?? '' : '',
        top ? `${top.label} (${top.subLabel})` : 'None',
        top ? `${Math.round(top.score * 100)}%` : '—',
        secondaryHeaders.slice(0, 5).map((h) => `${h}: ${row[h] ?? ''}`).join(' | '),
      ]
        .map(csvEscape)
        .join(','),
    );
  }

  triggerTextDownload(lines.join('\r\n'), fileName);
}
