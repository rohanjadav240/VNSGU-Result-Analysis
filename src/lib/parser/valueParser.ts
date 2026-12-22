import type { RawCellValue } from '../../types/student';

const NON_NUMERIC_CODES = new Set(['AB', 'ZR', 'NE']);

/**
 * Convert an arbitrary ExcelJS / CSV cell value into a clean string without
 * corrupting identifiers like Seat No or SP ID or turning AB/ZR/NE into 0.
 */
export function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    return String(value);
  }
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    // ExcelJS formula cell: { formula, result }
    if ('result' in obj && obj.result !== undefined) {
      return cellToString(obj.result);
    }
    // ExcelJS richText cell: { richText: [{ text }] }
    if (Array.isArray(obj.richText)) {
      return obj.richText.map((part) => String((part as { text?: unknown }).text ?? '')).join('').trim();
    }
    // ExcelJS hyperlink cell: { text, hyperlink }
    if ('text' in obj && typeof obj.text === 'string') {
      return obj.text.trim();
    }
  }
  return String(value).trim();
}

/**
 * Parse a cell value into { raw, num, code }.
 * - AB, ZR, NE, blank, or any non-numeric text => num = null.
 * - Valid finite numeric string or number => num = parsed float.
 * Never converts AB/ZR/NE/blank to 0.
 */
export function parseRawCell(value: unknown): RawCellValue {
  const raw = cellToString(value);
  if (raw === '') {
    return { raw: '', num: null, code: null };
  }
  const upper = raw.toUpperCase();
  if (NON_NUMERIC_CODES.has(upper)) {
    return { raw: upper, num: null, code: upper as 'AB' | 'ZR' | 'NE' };
  }
  // Handle percentage strings cleanly if someone ever passes "80.5%"
  const cleaned = raw.endsWith('%') ? raw.slice(0, -1).trim() : raw;
  const num = Number(cleaned);
  if (!Number.isNaN(num) && Number.isFinite(num) && cleaned !== '') {
    return { raw, num, code: null };
  }
  return { raw, num: null, code: null };
}

/**
 * Parse SGPA strings:
 * - "F-2" => { raw: "F-2", num: null, failedCount: 2 }
 * - "8.09" => { raw: "8.09", num: 8.09, failedCount: null }
 * - "", "AB", "-" => { raw, num: null, failedCount: null }
 */
export function parseSgpa(value: unknown): {
  raw: string;
  num: number | null;
  failedCount: number | null;
} {
  const raw = cellToString(value);
  if (raw === '') return { raw: '', num: null, failedCount: null };

  const fMatch = raw.match(/^F\s*-\s*(\d+)$/i);
  if (fMatch) {
    return { raw: raw.toUpperCase().replace(/\s+/g, ''), num: null, failedCount: Number(fMatch[1]) };
  }

  const num = Number(raw);
  if (!Number.isNaN(num) && Number.isFinite(num)) {
    return { raw, num, failedCount: null };
  }

  return { raw, num: null, failedCount: null };
}

/**
 * Parse comma-separated Failed Subjects string into a clean trimmed array.
 */
export function parseFailedSubjects(raw: string): string[] {
  if (!raw.trim()) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== '-' && s.toUpperCase() !== 'NIL');
}
