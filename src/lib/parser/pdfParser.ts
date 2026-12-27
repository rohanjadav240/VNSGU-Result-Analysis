import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  SEM2_SUBJECT_CODES,
  SEM4_SUBJECT_CODES,
  SUBJECT_CODES,
  TH_PR_SUBJECT_CODES,
  type ParsedDataset,
  type SubjectCode,
  type ValidationIssue,
} from '../../types/student';
import { getSubjectName } from '../../types/schema';
import { mapRowsToDataset } from './columnMapper';
import { parseRawCell } from './valueParser';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export type PdfLayoutKind = 'sem2' | 'sem4' | 'sem5';

export interface PdfWord {
  text: string;
  x0: number;
  x1: number;
  top: number;
}

interface PdfLayoutConfig {
  kind: PdfLayoutKind;
  subjectCodes: SubjectCode[];
  thPrCodes: SubjectCode[];
  simpleCodes: SubjectCode[];
  colMap: Partial<Record<SubjectCode, { th?: number; pr?: number; tot: number }>>;
  examTotalCol: number;
  maxColIdx: number;
  colStep: number;
  gridMaxX: number;
  specMaxX: number;
  examTypeMinX: number;
  summaryMinX: number;
  summaryMaxX: number;
  histMinX: number;
  histNumMaxX: number;
  defaultMaxSem: number;
}

const PDF_LAYOUTS: Record<PdfLayoutKind, PdfLayoutConfig> = {
  sem5: {
    kind: 'sem5',
    subjectCodes: SUBJECT_CODES,
    thPrCodes: ['MJ1', 'MJ2', 'MJ3', 'MN1'],
    simpleCodes: ['MN2', 'SEC'],
    colMap: {
      MJ1: { th: 0, pr: 1, tot: 2 },
      MJ2: { th: 3, pr: 4, tot: 5 },
      MJ3: { th: 6, pr: 7, tot: 8 },
      MN1: { th: 9, pr: 10, tot: 11 },
      MN2: { tot: 12 },
      SEC: { tot: 13 },
    },
    examTotalCol: 14,
    maxColIdx: 14,
    colStep: 44.18,
    gridMaxX: 775,
    specMaxX: 1110,
    examTypeMinX: 1100,
    summaryMinX: 1105,
    summaryMaxX: 1175,
    histMinX: 1175,
    histNumMaxX: 1188,
    defaultMaxSem: 5,
  },
  sem4: {
    kind: 'sem4',
    subjectCodes: SEM4_SUBJECT_CODES,
    thPrCodes: ['MJ1', 'MJ2', 'MJ3'],
    simpleCodes: ['MN', 'AEC', 'SEC', 'VAC'],
    colMap: {
      MJ1: { th: 0, pr: 1, tot: 2 },
      MJ2: { th: 3, pr: 4, tot: 5 },
      MJ3: { th: 6, pr: 7, tot: 8 },
      MN: { tot: 9 },
      AEC: { tot: 10 },
      SEC: { tot: 11 },
      VAC: { tot: 12 },
    },
    examTotalCol: 13,
    maxColIdx: 13,
    colStep: 54.0,
    gridMaxX: 870,
    specMaxX: 1005,
    examTypeMinX: 1000,
    summaryMinX: 995,
    summaryMaxX: 1070,
    histMinX: 1070,
    histNumMaxX: 1082,
    defaultMaxSem: 4,
  },
  sem2: {
    kind: 'sem2',
    subjectCodes: SEM2_SUBJECT_CODES,
    thPrCodes: ['MJ1', 'MJ2'],
    simpleCodes: ['MN', 'MDC', 'AEC', 'SEC', 'VAC'],
    colMap: {
      MJ1: { th: 0, pr: 1, tot: 2 },
      MJ2: { th: 3, pr: 4, tot: 5 },
      MN: { tot: 6 },
      MDC: { tot: 7 },
      AEC: { tot: 8 },
      SEC: { tot: 9 },
      VAC: { tot: 10 },
    },
    examTotalCol: 11,
    maxColIdx: 11,
    colStep: 54.0,
    gridMaxX: 760,
    specMaxX: 1005,
    examTypeMinX: 1000,
    summaryMinX: 995,
    summaryMaxX: 1070,
    histMinX: 1070,
    histNumMaxX: 1082,
    defaultMaxSem: 2,
  },
};

/**
 * Detect whether a VNSGU NCF-NEP ledger page uses the Sem 2 layout
 * (MJ1, MJ2, MN, MDC, AEC, SEC, VAC; Exam Total at col 11), the 7-subject
 * Sem 4 layout (MJ1, MJ2, MJ3, MN, AEC, SEC, VAC; Exam Total at col 13),
 * or the 6-subject Sem 5 layout (MJ1, MJ2, MJ3, MN1, MN2, SEC; Exam Total at col 14).
 */
export function detectPdfLayout(words: PdfWord[]): PdfLayoutKind {
  const headerTexts = words
    .filter((w) => w.top < 260 && w.x0 > 95 && w.x0 < 780)
    .map((w) => w.text.toUpperCase());

  if (headerTexts.some((t) => t.startsWith('MDC'))) {
    return 'sem2';
  }
  const hasMj3 = headerTexts.some((t) => /^MJ-?3/.test(t));
  if (!hasMj3 && headerTexts.some((t) => /^MJ-?2/.test(t)) && headerTexts.some((t) => t.startsWith('AEC') || t.startsWith('VAC'))) {
    return 'sem2';
  }

  const upperTexts = words
    .filter((w) => w.top < 260 && w.x0 > 450 && w.x0 < 780)
    .map((w) => w.text.toUpperCase());

  if (upperTexts.some((t) => t.startsWith('AEC') || t.startsWith('VAC'))) {
    return 'sem4';
  }
  if (upperTexts.some((t) => t.startsWith('MN1') || t.startsWith('MN2'))) {
    return 'sem5';
  }

  // Fallback: inspect where the word "TOTAL" sits inside the EXAM TOTAL header band
  const examTotalHeader = words.find(
    (w) => w.top < 220 && w.x0 > 650 && w.x0 < 760 && w.text.toUpperCase() === 'TOTAL',
  );
  if (examTotalHeader) {
    const colIdx = Math.floor((examTotalHeader.x0 - 103) / 44.18);
    if (colIdx === 13) return 'sem4';
    if (colIdx === 14) return 'sem5';
  }

  return 'sem5';
}

/**
 * Clean a single cell token extracted from the PDF marks grid:
 * - Preserves AB, ZR, NE verbatim.
 * - Handles asterisk grace marks like "18*" -> numeric 18 + graceNote "18*".
 * - Handles split ordinance sums like "11+ 7" / "33+ 7" ->
 *   - sumNum: base + bonus (used for Ext/Int cells)
 *   - baseNum: base only (used for Total cell in CSV schema)
 *   - graceNote: formatted as "11+ 7"
 * - Handles carried-forward PART marks like "(44)" -> numeric 44 without parens.
 */
export function parsePdfMarkTokens(
  tokens: string[],
  options?: { preferBaseForPlus?: boolean },
): {
  raw: string;
  num: number | null;
  code: 'AB' | 'ZR' | 'NE' | null;
  graceNote: string | null;
} {
  const joined = tokens.join(' ').trim();
  if (!joined) {
    return { raw: '', num: null, code: null, graceNote: null };
  }

  const upper = joined.toUpperCase();
  if (upper === 'AB' || upper === 'ZR' || upper === 'NE') {
    return { raw: upper, num: null, code: upper as 'AB' | 'ZR' | 'NE', graceNote: null };
  }

  // Split grace mark like "11+ 7", "11+7", "33+ 7", "14+ 4", "34+ 8"
  const plusMatch = joined.match(/^\(?(\d+)\)?\s*\+\s*(\d+)\*?$/);
  if (plusMatch) {
    const base = Number(plusMatch[1]);
    const bonus = Number(plusMatch[2]);
    const value = options?.preferBaseForPlus ? base : base + bonus;
    const note = `${plusMatch[1]}+ ${plusMatch[2]}`;
    return {
      raw: String(value),
      num: value,
      code: null,
      graceNote: note,
    };
  }

  // Asterisk grace mark like "18*"
  if (joined.endsWith('*')) {
    const clean = joined.slice(0, -1).replace(/[()]/g, '').trim();
    const num = Number(clean);
    if (Number.isFinite(num) && clean !== '') {
      return { raw: String(num), num, code: null, graceNote: `${clean}*` };
    }
  }

  // Parenthesized carried-forward PART mark like "(44)"
  const parenMatch = joined.match(/^\((\d+(?:\.\d+)?)\)$/);
  if (parenMatch) {
    return { raw: parenMatch[1], num: Number(parenMatch[1]), code: null, graceNote: null };
  }

  // Plain numeric or fallback
  const fallback = parseRawCell(joined);
  return { ...fallback, graceNote: null };
}

/**
 * Parse a VNSGU GL GP CR cell token list (e.g. ["A+", "9", "4"] or ["P", "4"] or ["F", "0"]).
 *
 * Exact VNSGU CSV rule:
 * - For WITHDRAWN students: Status is blank ("").
 * - Otherwise: Status is "Pass" ONLY when a CR (credits) token is present (3 tokens)
 *   and Grade is not F / AB / NE. If CR is missing (2 tokens like "P 4" or "C 5"),
 *   the student failed that component/subject -> "Fail".
 */
export function parseGlGpCr(
  tokens: string[],
  studentResult?: string,
): {
  grade: string;
  gpRaw: string;
  credits: string;
  status: string;
} {
  if (tokens.length === 0) {
    return { grade: '', gpRaw: '', credits: '', status: '' };
  }
  const grade = tokens[0].trim();
  const gpRaw = tokens[1]?.trim() ?? '';
  const credits = tokens[2]?.trim() ?? '';
  const gUpper = grade.toUpperCase();

  if (studentResult === 'WITHDRAWN') {
    return { grade, gpRaw, credits, status: '' };
  }

  let status = '';
  if (gUpper === 'F') status = 'Fail';
  else if (gUpper === 'AB') status = 'Absent';
  else if (gUpper === 'NE') status = 'NE';
  else if (credits !== '') {
    status = 'Pass';
  } else if (gpRaw !== '') {
    status = 'Fail';
  }
  return { grade, gpRaw, credits, status };
}

/**
 * Normalize raw PDF result text to canonical schema values.
 */
export function normalizePdfResult(raw: string): string {
  const upper = raw.trim().toUpperCase();
  if (upper.includes('WITHDRAWN')) return 'WITHDRAWN';
  if (upper.includes('PASS')) return 'PASS';
  if (upper.includes('FAIL')) return 'FAIL';
  if (upper.includes('ABSENT')) return 'ABSENT';
  return upper || 'UNKNOWN';
}

function formatExamType(raw: string): string {
  const upper = raw.trim().toUpperCase();
  if (upper === 'WHOLE') return 'Whole';
  if (upper === 'PART') return 'Part';
  return raw.trim();
}

/**
 * Split a pdfjs text item into individual whitespace-separated PdfWords with
 * approximate horizontal positions so multi-token rows align cleanly to the
 * VNSGU marks grid.
 */
function textItemsToWords(items: Array<Record<string, unknown>>, pageHeight: number): PdfWord[] {
  const words: PdfWord[] = [];
  for (const item of items) {
    const str = String(item.str ?? '');
    if (!str.trim()) continue;
    const transform = item.transform as number[] | undefined;
    const width = Number(item.width ?? 0);
    if (!transform || transform.length < 6) continue;

    const xStart = transform[4];
    const top = pageHeight - transform[5];
    const totalLen = str.length || 1;

    const re = /\S+/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(str)) !== null) {
      const token = m[0];
      const frac0 = m.index / totalLen;
      const frac1 = (m.index + token.length) / totalLen;
      words.push({
        text: token,
        x0: xStart + width * frac0,
        x1: xStart + width * frac1,
        top,
      });
    }
  }
  return words;
}

/**
 * Build the exact 2-row CSV header for either the Sem 5 (6-subject) or Sem 4 (7-subject) schema.
 */
export function buildCsvHeaders(
  includeSem6: boolean,
  includePdfPage: boolean,
  layout: PdfLayoutKind = 'sem5',
  maxSem?: number,
): [string[], string[]] {
  const cfg = PDF_LAYOUTS[layout];
  const groupRow: string[] = [
    'Student', '', '', 'Student Data', '', '', '', '', '', '',
  ];
  const fieldRow: string[] = [
    'Seat No', 'SP ID', 'Student Name', 'Gender', 'Group', 'Batch', 'Exam Type', 'Result', 'SGPA (as printed)', 'Ordinance',
  ];

  const pushSubjectHeaders = (code: SubjectCode, hasThPr: boolean) => {
    const dsName = getSubjectName('Data Science', code, layout);
    const genName = getSubjectName('General', code, layout);
    const heading = dsName === genName ? `${code}: ${dsName}` : `${code}: ${dsName} / ${genName}`;
    if (hasThPr) {
      groupRow.push(heading, '', '', '', '', '', '', '', '', '');
      fieldRow.push('Ext TH', 'Ext PR', 'Ext', 'Int TH', 'Int PR', 'Int', 'Total', 'Grade', 'GP', 'Status');
    } else {
      groupRow.push(heading, '', '', '', '', '');
      fieldRow.push('Ext', 'Int', 'Total', 'Grade', 'GP', 'Status');
    }
  };

  for (const code of cfg.subjectCodes) {
    pushSubjectHeaders(code, cfg.thPrCodes.includes(code));
  }

  groupRow.push('Exam Total', '', '', '');
  fieldRow.push('External (275)', 'Internal (275)', 'Total (550)', 'Percentage');

  const finalMaxSem = maxSem ?? (includeSem6 ? 6 : cfg.defaultMaxSem);
  for (let s = 1; s <= finalMaxSem; s++) {
    groupRow.push(s === 1 ? 'Semester History' : '', '');
    fieldRow.push(`Sem ${s} Seat`, `Sem ${s} SGPA`);
  }

  groupRow.push('Other', '');
  fieldRow.push('Failed Subjects', 'Grace Marks');

  if (includePdfPage) {
    groupRow.push('');
    fieldRow.push('PDF Page');
  }

  return [groupRow, fieldRow];
}

function escapeCsvCell(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Convert a ParsedDataset back to clean CSV text matching the exact 2-header-row schema
 * (ending at Failed Subjects, Grace Marks — no PDF Page or extra trailing columns).
 */
export function parsedDatasetToCsv(dataset: ParsedDataset): string {
  const activeCodes =
    dataset.summary.subjectCodes && dataset.summary.subjectCodes.length > 0
      ? dataset.summary.subjectCodes
      : dataset.students[0]
        ? (Object.keys(dataset.students[0].subjects) as SubjectCode[])
        : SUBJECT_CODES;
  const layout: PdfLayoutKind = activeCodes.includes('MDC')
    ? 'sem2'
    : activeCodes.includes('AEC') || activeCodes.includes('VAC') || (activeCodes.includes('MN') && !activeCodes.includes('MN1'))
      ? 'sem4'
      : 'sem5';

  const maxSem = dataset.summary.hasSem6
    ? 6
    : Math.max(
        PDF_LAYOUTS[layout].defaultMaxSem,
        ...dataset.students.map((st) => st.semesters.length),
      );

  const [groupRow, fieldRow] = buildCsvHeaders(maxSem >= 6, false, layout, maxSem);

  const lines: string[] = [
    groupRow.map(escapeCsvCell).join(','),
    fieldRow.map(escapeCsvCell).join(','),
  ];

  for (const st of dataset.students) {
    const row: string[] = [
      st.seatNo,
      st.spId,
      st.name,
      st.gender,
      st.group,
      st.batch,
      st.examType,
      st.result,
      st.sgpaRaw,
      st.ordinance,
    ];

    for (const code of activeCodes) {
      const sub = st.subjects[code];
      if (!sub) {
        row.push(...(TH_PR_SUBJECT_CODES.includes(code) && layout === 'sem5' ? Array(10).fill('') : Array(6).fill('')));
        continue;
      }
      if (sub.hasTheoryPractical) {
        row.push(
          sub.extTh?.raw ?? '',
          sub.extPr?.raw ?? '',
          sub.ext.raw,
          sub.intTh?.raw ?? '',
          sub.intPr?.raw ?? '',
          sub.int.raw,
          sub.total.raw,
          sub.grade,
          sub.gp.raw,
          sub.status,
        );
      } else {
        row.push(sub.ext.raw, sub.int.raw, sub.total.raw, sub.grade, sub.gp.raw, sub.status);
      }
    }

    const pctStr = st.percentage !== null ? `${st.percentage.toFixed(2)}%` : '';
    row.push(st.externalTotal.raw, st.internalTotal.raw, st.examTotal.raw, pctStr);

    for (let sem = 1; sem <= maxSem; sem++) {
      const entry = st.semesters.find((e) => e.semester === sem);
      row.push(entry?.seatNo ?? '', entry?.sgpaRaw ?? '');
    }

    row.push(st.failedSubjectsRaw, st.graceMarks);

    lines.push(row.map(escapeCsvCell).join(','));
  }

  return lines.join('\r\n');
}

interface ExtractedRawRow {
  prefixValues: string[]; // student + subjects + exam total
  semMap: Record<number, { seat: string; sgpa: string }>;
  failedSubjects: string;
  graceMarks: string;
  pdfPage: string;
  maxSem: number;
}

/**
 * Extract raw CSV-ready rows from a single PDF page using the exact unscaled
 * VNSGU SSRS ledger coordinate grid (1296 x 841.68pt).
 */
export function extractRawRowsFromPage(
  words: PdfWord[],
  pageNumber: number,
  includePdfPage: boolean,
  layout?: PdfLayoutKind,
): ExtractedRawRow[] {
  const effectiveLayout = layout ?? detectPdfLayout(words);
  const cfg = PDF_LAYOUTS[effectiveLayout];

  const anchors = words
    .filter(
      (w) =>
        w.x0 > 50 &&
        w.x0 < 75 &&
        /^\d{4,5}$/.test(w.text) &&
        words.some(
          (v) =>
            Math.abs(v.top - w.top) < 3.5 &&
            v.x0 > 120 &&
            v.x0 < 155 &&
            /^\d{8,}$/.test(v.text),
        ),
    )
    .sort((a, b) => a.top - b.top);

  if (anchors.length === 0) return [];

  const headerStops = words
    .filter((w) => /^MJ-?1-/.test(w.text) && w.x0 < 120)
    .map((w) => w.top);
  const stops = [...headerStops, ...anchors.map((a) => a.top), 100000].sort((a, b) => a - b);

  // Dynamically locate the right-hand summary column ("Result" / "EXAM TYPE")
  // so VNSGU PDFs of ANY width (Sem 1–6) extract Result, Ordinance, SGPA, and
  // Semester History accurately without hard-coded X offsets.
  const resultHeaderWord = words.find(
    (w) => w.top < 260 && w.x0 > 850 && w.text.toUpperCase() === 'RESULT',
  );
  const examTypeHeaderWord = words.find(
    (w) => w.top < 120 && w.x0 > 850 && w.text.toUpperCase() === 'EXAM',
  );
  const summaryAnchorX = resultHeaderWord?.x0 ?? examTypeHeaderWord?.x0 ?? null;
  const effSpecMaxX = summaryAnchorX ? summaryAnchorX - 8 : cfg.specMaxX;
  const effExamTypeMinX = summaryAnchorX ? summaryAnchorX - 12 : cfg.examTypeMinX;
  const effSummaryMinX = summaryAnchorX ? summaryAnchorX - 15 : cfg.summaryMinX;
  const effSummaryMaxX = summaryAnchorX ? summaryAnchorX + 57 : cfg.summaryMaxX;
  const effHistMinX = summaryAnchorX ? summaryAnchorX + 57 : cfg.histMinX;
  const effHistNumMaxX = effHistMinX + 13;

  // Detect true grid column step for this page from the first EXT data/header row.
  // Sem 5 & Sem 3 use colStep = 44.18 (1296pt page); Sem 4 uses colStep = 54.0 (1190.88pt page).
  const isWidePage = summaryAnchorX !== null && summaryAnchorX > 1060;
  const effColStep =
    effectiveLayout === 'sem4' && isWidePage ? 44.18 : cfg.colStep;
  const effGridMaxX =
    effectiveLayout === 'sem4' && isWidePage ? 825 : cfg.gridMaxX;
  const effMaxColIdx =
    effectiveLayout === 'sem4' && isWidePage ? 15 : cfg.maxColIdx;

  const results: ExtractedRawRow[] = [];

  for (const a of anchors) {
    const t = a.top;
    const end = stops.find((s) => s > t + 5) ?? 100000;
    const B = words.filter((w) => w.top >= t - 2.5 && w.top < end - 2);
    const head = B.filter((w) => Math.abs(w.top - t) < 3.5).sort((x, y) => x.x0 - y.x0);

    const seatNo = a.text.trim();
    const spId =
      head.find((w) => w.x0 > 120 && w.x0 < 155 && /^\d+$/.test(w.text))?.text ?? '';
    const genderRaw =
      head.find((w) => w.x0 > 195 && w.x0 < 225)?.text?.toUpperCase() ?? '';
    const gender = genderRaw === 'M' ? 'Male' : genderRaw === 'F' ? 'Female' : genderRaw;

    let name = head
      .filter((w) => w.x0 > 265 && w.x0 < 530)
      .map((w) => w.text)
      .join(' ')
      .trim();

    const batchToken = head.find((w) => w.x0 > 530 && w.x0 < 690 && /\d{4}-\d{2}/.test(w.text));
    const batchMatch = batchToken?.text.match(/(\d{4}-\d{2})/);
    const batch = batchMatch ? batchMatch[1] : '';

    const findRowLabel = (prefixes: string[]) =>
      B.find((w) => w.x0 < 75 && prefixes.some((p) => w.text === p || w.text.startsWith(p + ' ')));

    const extLabel = findRowLabel(['EXT']);
    const intLabel = findRowLabel(['INT']);
    const totLabel = findRowLabel(['TOTAL']);
    const glLabel = findRowLabel(['GL']);

    if (!extLabel || !intLabel || !totLabel) continue;
    const ey = extLabel.top;

    // Capture multi-line specialization text between anchor row and EXT row
    const specText = B.filter(
      (w) => w.x0 > 850 && w.x0 < effSpecMaxX && w.top >= t - 2.5 && w.top < ey - 2,
    )
      .sort((u, v) => u.top - v.top || u.x0 - v.x0)
      .map((w) => w.text)
      .join(' ')
      .toUpperCase();
    const group = specText.includes('ARTIFICIAL')
      ? 'AI & Data Analytics'
      : specText.includes('DATA')
        ? 'Data Science'
        : 'General';
    const examTypeRaw = head.find((w) => w.x0 > effExamTypeMinX)?.text ?? 'WHOLE';
    const examType = formatExamType(examTypeRaw);

    // Append wrapped student name lines between anchor row and EXT row (e.g. Seat 8458, 8818)
    const extraNameWords = B.filter(
      (w) => w.x0 > 265 && w.x0 < 530 && w.top > t + 4 && w.top < ey - 2,
    ).sort((u, v) => u.top - v.top || u.x0 - v.x0);
    if (extraNameWords.length > 0) {
      name = `${name} ${extraNameWords.map((w) => w.text).join(' ')}`.trim();
    }

    const extractGridRow = (labelTop: number): Record<number, string[]> => {
      const cells: Record<number, string[]> = {};
      const rowWords = B.filter(
        (w) => Math.abs(w.top - labelTop) < 4.5 && w.x0 > 95 && w.x0 < effGridMaxX,
      ).sort((u, v) => u.x0 - v.x0);
      for (const w of rowWords) {
        const idx = Math.floor((w.x0 - 103) / effColStep);
        if (idx >= 0 && idx <= effMaxColIdx) {
          (cells[idx] ??= []).push(w.text);
        }
      }
      return cells;
    };

    const extCells = extractGridRow(extLabel.top);
    const intCells = extractGridRow(intLabel.top);
    const totCells = extractGridRow(totLabel.top);
    const glCells = glLabel ? extractGridRow(glLabel.top) : {};

    // Right summary block (dynamically anchored to page's Result / EXAM TYPE column)
    const rightWords = B.filter((w) => w.x0 > effSummaryMinX && w.x0 < effSummaryMaxX);
    const atY = (offset: number) =>
      rightWords
        .filter((w) => Math.abs(w.top - (ey + offset)) < 4)
        .sort((u, v) => u.x0 - v.x0)
        .map((w) => w.text)
        .join(' ')
        .trim();

    const resultRaw =
      atY(10.9) ||
      rightWords
        .filter((w) => w.top >= ey + 6.5 && w.top <= ey + 16)
        .sort((u, v) => u.x0 - v.x0)
        .map((w) => w.text)
        .join(' ');
    const ordRaw = atY(19.9);

    let result = normalizePdfResult(resultRaw);
    let ordinance = ordRaw === '-' ? '' : ordRaw;
    let sgpaTextRaw = atY(28.9);

    // Handle wrapped "FORM" / "WITHDRAWN" across Result & Ordinance lines
    if (result === 'FORM' && ordRaw.toUpperCase().includes('WITHDRAWN')) {
      result = 'WITHDRAWN';
      ordinance = '';
      const shiftedSgpa = atY(37.9);
      if (sgpaTextRaw === '-' || !sgpaTextRaw) sgpaTextRaw = shiftedSgpa;
    }

    const sgpaRaw = sgpaTextRaw === '-' ? '' : sgpaTextRaw;

    // Semester history (dynamically anchored right of summary column)
    const histWords = B.filter((w) => w.x0 >= effHistMinX);
    const semStarts = histWords
      .filter((w) => w.x0 < effHistNumMaxX && /^[1-6]/.test(w.text))
      .sort((u, v) => u.top - v.top);

    const semMap: Record<number, { seat: string; sgpa: string }> = {};
    let maxSem = cfg.defaultMaxSem;
    for (const sWord of semStarts) {
      const lineStr = histWords
        .filter((w) => Math.abs(w.top - sWord.top) < 4)
        .sort((u, v) => u.x0 - v.x0)
        .map((w) => w.text)
        .join(' ');
      const parts = lineStr
        .split('-')
        .map((p) => p.trim())
        .filter(Boolean);
      const semNo = Number(parts[0]);
      if (semNo >= 1 && semNo <= 6) {
        if (semNo > maxSem) maxSem = semNo;
        const sSeat = parts[1] ?? '';
        const sSgpa = parts.slice(2).join('-').trim();
        semMap[semNo] = { seat: sSeat, sgpa: sSgpa };
      }
    }

    const graceNotes: string[] = [];
    const failedSubjects: string[] = [];
    const isWithdrawn = result === 'WITHDRAWN';
    const subjectValues: string[] = [];

    // On mixed Sem 3 pages (e.g. Page 11), AI & Data Analytics uses 16 cols (MDC TH/PR/Tot at 9,10,11; Exam Total at 15)
    // while Data Science & General use 14 cols (single MDC at 9; Exam Total at 13).
    const is16ColBlock =
      effectiveLayout === 'sem4' &&
      isWidePage &&
      ((extCells[15]?.length ?? 0) > 0 || (totCells[15]?.length ?? 0) > 0);
    const blockColMap: Partial<Record<SubjectCode, { th?: number; pr?: number; tot: number }>> =
      is16ColBlock
        ? {
            MJ1: { th: 0, pr: 1, tot: 2 },
            MJ2: { th: 3, pr: 4, tot: 5 },
            MJ3: { th: 6, pr: 7, tot: 8 },
            MN: { tot: 11 },
            AEC: { tot: 12 },
            SEC: { tot: 13 },
            VAC: { tot: 14 },
          }
        : cfg.colMap;
    const blockExamTotalCol = is16ColBlock ? 15 : cfg.examTotalCol;

    for (const code of cfg.subjectCodes) {
      const m = blockColMap[code];
      if (!m) continue;
      const subjName = getSubjectName(group, code, effectiveLayout);

      const extTh = m.th !== undefined ? parsePdfMarkTokens(extCells[m.th] ?? []) : null;
      const extPr = m.pr !== undefined ? parsePdfMarkTokens(extCells[m.pr] ?? []) : null;
      const ext = parsePdfMarkTokens(extCells[m.tot] ?? []);
      const intTh = m.th !== undefined ? parsePdfMarkTokens(intCells[m.th] ?? []) : null;
      const intPr = m.pr !== undefined ? parsePdfMarkTokens(intCells[m.pr] ?? []) : null;
      const int = parsePdfMarkTokens(intCells[m.tot] ?? []);
      const total = parsePdfMarkTokens(totCells[m.tot] ?? [], { preferBaseForPlus: true });

      if (ext.graceNote) graceNotes.push(`${code} Ext ${ext.graceNote}`);
      if (int.graceNote) graceNotes.push(`${code} Int ${int.graceNote}`);
      if (total.graceNote && !ext.graceNote && !int.graceNote) {
        graceNotes.push(`${code} Total ${total.graceNote}`);
      }

      const rawGlTokens = glCells[m.tot] ?? [];
      const glInfo = parseGlGpCr(rawGlTokens, result);

      const blankForWithdrawn =
        isWithdrawn && (code === 'MN2' || code === 'SEC' || code === 'AEC' || code === 'VAC');
      const gradeOut = blankForWithdrawn ? '' : glInfo.grade;
      const gpOut = blankForWithdrawn ? '' : glInfo.gpRaw;
      const statusOut = blankForWithdrawn ? '' : glInfo.status;

      if (statusOut === 'Fail') failedSubjects.push(subjName);

      if (m.th !== undefined && m.pr !== undefined) {
        subjectValues.push(
          extTh?.raw ?? '',
          extPr?.raw ?? '',
          ext.raw,
          intTh?.raw ?? '',
          intPr?.raw ?? '',
          int.raw,
          total.raw,
          gradeOut,
          gpOut,
          statusOut,
        );
      } else {
        subjectValues.push(ext.raw, int.raw, total.raw, gradeOut, gpOut, statusOut);
      }
    }

    const extTotParsed = isWithdrawn
      ? { raw: '', num: null }
      : parsePdfMarkTokens(extCells[blockExamTotalCol] ?? []);
    const intTotParsed = isWithdrawn
      ? { raw: '', num: null }
      : parsePdfMarkTokens(intCells[blockExamTotalCol] ?? []);
    const examTotParsed = isWithdrawn
      ? { raw: '', num: null }
      : parsePdfMarkTokens(totCells[blockExamTotalCol] ?? [], { preferBaseForPlus: true });
    const pctStr =
      examTotParsed.num !== null ? `${((examTotParsed.num / 550) * 100).toFixed(2)}%` : '';

    const prefixValues: string[] = [
      seatNo,
      spId,
      name,
      gender,
      group,
      batch,
      examType,
      result,
      sgpaRaw,
      ordinance,
      ...subjectValues,
      extTotParsed.raw,
      intTotParsed.raw,
      examTotParsed.raw,
      pctStr,
    ];

    results.push({
      prefixValues,
      semMap,
      failedSubjects: failedSubjects.join(', '),
      graceMarks: graceNotes.join('; '),
      pdfPage: includePdfPage ? String(pageNumber) : '',
      maxSem,
    });
  }

  return results;
}

export async function parsePdfBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  onProgress?: (pct: number, label: string) => void,
): Promise<ParsedDataset> {
  onProgress?.(5, 'Opening PDF ledger...');
  const loadingTask = pdfjsLib.getDocument({ data: buffer });
  const pdf = await loadingTask.promise;

  const rawRows: ExtractedRawRow[] = [];
  let detectedLayout: PdfLayoutKind | undefined;

  for (let p = 1; p <= pdf.numPages; p++) {
    onProgress?.(
      5 + Math.round((p / pdf.numPages) * 80),
      `Extracting page ${p} of ${pdf.numPages}...`,
    );
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: 1 });
    const textContent = await page.getTextContent();
    const words = textItemsToWords(
      textContent.items as unknown as Array<Record<string, unknown>>,
      viewport.height,
    );
    if (!detectedLayout && words.length > 20) {
      detectedLayout = detectPdfLayout(words);
    }
    const extracted = extractRawRowsFromPage(words, p, false, detectedLayout);
    rawRows.push(...extracted);
  }

  const finalLayout: PdfLayoutKind = detectedLayout ?? 'sem5';
  const maxSem = Math.max(
    PDF_LAYOUTS[finalLayout].defaultMaxSem,
    ...rawRows.map((r) => r.maxSem),
  );

  onProgress?.(90, `Converting extracted ${finalLayout.toUpperCase()} PDF rows to clean CSV schema...`);

  const [groupRow, fieldRow] = buildCsvHeaders(maxSem >= 6, false, finalLayout, maxSem);
  const dataMatrix: string[][] = rawRows.map((r) => {
    const semVals: string[] = [];
    for (let s = 1; s <= maxSem; s++) {
      semVals.push(r.semMap[s]?.seat ?? '', r.semMap[s]?.sgpa ?? '');
    }
    return [...r.prefixValues, ...semVals, r.failedSubjects, r.graceMarks];
  });

  const layoutLabel = finalLayout === 'sem2' ? 'Sem 2' : finalLayout === 'sem4' ? 'Sem 4' : 'Sem 5';
  const layoutSummary =
    finalLayout === 'sem2'
      ? 'Sem 2 (7-subject: MJ1, MJ2, MN, MDC, AEC, SEC, VAC)'
      : finalLayout === 'sem4'
        ? 'Sem 4 (7-subject: MJ1–MJ3, MN, AEC, SEC, VAC)'
        : 'Sem 5 (6-subject: MJ1–MJ3, MN1, MN2, SEC)';

  const dataset = mapRowsToDataset([groupRow, fieldRow, ...dataMatrix], {
    fileName,
    sheetName: `PDF ${layoutLabel} (${pdf.numPages} pages)`,
    fileType: 'pdf',
  });

  const extraIssues: ValidationIssue[] = [];
  if (rawRows.length === 0) {
    extraIssues.push({
      severity: 'error',
      message:
        'No VNSGU student ledger blocks were detected in this PDF. Ensure it is a standard text-based ledger PDF (not a scanned image).',
    });
  } else {
    extraIssues.push({
      severity: 'warning',
      message: `Auto-detected ${layoutSummary} layout · converted ${pdf.numPages} pages (${rawRows.length} records). Click "Download CSV" to inspect every cell.`,
    });
  }
  dataset.summary.issues = [...extraIssues, ...dataset.summary.issues];

  onProgress?.(100, 'Done');
  return dataset;
}

export async function parsePdfFile(
  file: File,
  onProgress?: (pct: number, label: string) => void,
): Promise<ParsedDataset> {
  const buffer = await file.arrayBuffer();
  return parsePdfBuffer(buffer, file.name, onProgress);
}
