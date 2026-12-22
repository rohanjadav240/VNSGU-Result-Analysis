import type { StudentRecord } from '../../types/student';

export type GraceComponentKey = 'ext' | 'extTh' | 'extPr' | 'int' | 'intTh' | 'intPr' | 'total';

export interface GraceEntry {
  subjectCode: string;
  componentLabel: string;
  componentKey: GraceComponentKey | null;
  /** Compact PDF-style notation, e.g. "18*" or "11+7" */
  displayMark: string;
}

/**
 * Normalize PDF-style grace mark spacing so "11+ 7" displays cleanly as "11+7".
 */
export function formatGraceText(raw: string): string {
  if (!raw) return '';
  return raw.replace(/(\d+)\s*\+\s*(\d+)/g, '$1+$2').trim();
}

function mapComponentKey(label: string): GraceComponentKey | null {
  const norm = label.toLowerCase().replace(/\s+/g, '');
  if (norm === 'extth') return 'extTh';
  if (norm === 'extpr') return 'extPr';
  if (norm === 'ext') return 'ext';
  if (norm === 'intth') return 'intTh';
  if (norm === 'intpr') return 'intPr';
  if (norm === 'int') return 'int';
  if (norm === 'tot' || norm === 'total') return 'total';
  return null;
}

/**
 * Parse a student's `graceMarks` field (e.g. "MJ2 Ext 18*; MN2 Ext 12+ 6")
 * into structured entries with PDF-style mark strings ("18*", "12+6").
 */
export function parseGraceEntries(graceMarks: string): GraceEntry[] {
  if (!graceMarks || !graceMarks.trim()) return [];
  const entries: GraceEntry[] = [];
  const parts = graceMarks
    .split(/[;,]/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    // Examples:
    // "MN2 Ext 18*"
    // "MJ3 Ext 11+ 7"
    // "MJ1 Ext TH 15+3"
    // "SEC Int 18*"
    const m = part.match(
      /^([A-Za-z0-9]+)\s+(Ext\s*TH|Ext\s*PR|Ext|Int\s*TH|Int\s*PR|Int|Total|Tot)\s+(.+)$/i,
    );
    if (!m) continue;
    const subjectCode = m[1].toUpperCase();
    const componentLabel = m[2].trim();
    const displayMark = formatGraceText(m[3]);
    entries.push({
      subjectCode,
      componentLabel,
      componentKey: mapComponentKey(componentLabel),
      displayMark,
    });
  }
  return entries;
}

/**
 * Build a lookup map: `${SUBJECT_CODE}:${componentKey}` -> PDF-style mark (e.g. "18*" or "11+7").
 */
export function getGraceMarkMap(student: Pick<StudentRecord, 'graceMarks'>): Record<string, string> {
  const map: Record<string, string> = {};
  for (const entry of parseGraceEntries(student.graceMarks)) {
    if (entry.componentKey) {
      map[`${entry.subjectCode}:${entry.componentKey}`] = entry.displayMark;
    }
  }
  return map;
}

/**
 * Convert a mark cell into a numeric Excel value when it carries grace notation:
 * - "18*" -> 18
 * - "15+4" / "15+ 4" / "15+4*" -> 19
 * - plain numeric "78" -> 78
 * - "AB", "ZR", "NE", "" -> null (caller keeps original text/blank)
 */
export function resolveGraceNumericValue(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^\((.+)\)$/, '$1').replace(/\*+$/, '').trim();
  if (!cleaned) return null;

  const plusMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*\+\s*(\d+(?:\.\d+)?)$/);
  if (plusMatch) {
    const sum = Number(plusMatch[1]) + Number(plusMatch[2]);
    return Number.isFinite(sum) ? sum : null;
  }

  const num = Number(cleaned);
  return Number.isFinite(num) && cleaned !== '' ? num : null;
}
