import { describe, expect, it } from 'vitest';
import {
  applyMergeDecisions,
  classifyUnmatchedBaseStudent,
  computeMergePreview,
  computeSimilarity,
  deduplicateHeaders,
  detectHeaderRowIndex,
  extractTableFromSheet,
  normalizeForMatch,
  sanitizeCellValue,
  suggestDefaultRules,
} from '../src/lib/merger/dataMerger';
import type { ParsedDataset, StudentRecord } from '../src/types/student';

function makeStudent(overrides: Partial<StudentRecord> & Pick<StudentRecord, 'rowIndex' | 'seatNo' | 'spId' | 'name'>): StudentRecord {
  return {
    gender: 'Female',
    group: 'Data Science',
    batch: '2024-28',
    examType: 'Regular',
    result: 'PASS',
    sgpaRaw: '8.50',
    sgpaNum: 8.5,
    sgpaFailedCount: null,
    ordinance: '',
    subjects: {},
    externalTotal: { raw: '200', num: 200, code: null },
    internalTotal: { raw: '200', num: 200, code: null },
    examTotal: { raw: '400', num: 400, code: null },
    percentage: 72.73,
    semesters: [],
    failedSubjectsRaw: '',
    failedSubjects: [],
    graceMarks: '',
    pdfPage: '',
    ...overrides,
  };
}

function makeDataset(students: StudentRecord[]): ParsedDataset {
  return {
    students,
    headers: [],
    summary: {
      fileName: 'Base_Sem5.pdf',
      sheetName: 'Sem 5',
      fileType: 'pdf',
      totalRows: students.length,
      totalColumns: 20,
      valid: true,
      hasSem6: false,
      hasPdfPage: true,
      missingColumns: [],
      issues: [],
      parsedAt: '2026-12-27T00:00:00.000Z',
      resultCounts: { PASS: students.length },
      groupCounts: { 'Data Science': students.length },
      genderCounts: { Female: students.length },
      batches: ['2024-28'],
    },
  };
}

describe('dataMerger engine', () => {
  it('sanitizes Excel formula errors, newlines, and dates', () => {
    expect(sanitizeCellValue({ error: '#N/A' })).toBe('');
    expect(sanitizeCellValue('#NAME?')).toBe('');
    expect(sanitizeCellValue('Err:509*')).toBe('');
    expect(sanitizeCellValue({ formula: '=A1', result: '  24BCADS086  \n  ' })).toBe('24BCADS086');
    expect(sanitizeCellValue(new Date('2006-09-03T00:00:00.000Z'))).toBe('2006-09-03');
  });

  it('detects real header row past repeated title banners and skips DIV rows', () => {
    const rawRows = [
      ['24BCA ALL STUDENTS DETAILS', '24BCA ALL STUDENTS DETAILS', '24BCA ALL STUDENTS DETAILS'],
      ['NO', 'ID', 'NAME', 'SPID', 'PHONE NO.', 'BLOOD GROUP', 'BLOOD GROUP'],
      ['DIV-1'],
      ['', '', ''],
      ['1', '24BCADS001', 'ADGADE HARSHADA DIPAK', '2024053846', '9081364556', 'B+', 'B+'],
      ['2', '24BCADS002', 'AHIR DIYA BHARATBHAI', '#N/A', '7434093194', 'A+', 'A+'],
    ];

    const headerIdx = detectHeaderRowIndex(rawRows);
    expect(headerIdx).toBe(1);

    const extracted = extractTableFromSheet(rawRows, headerIdx, {
      skipDividerRows: true,
      cleanFormulaErrors: true,
    });
    expect(extracted.headers).toEqual(['NO', 'ID', 'NAME', 'SPID', 'PHONE NO.', 'BLOOD GROUP', 'BLOOD GROUP (2)', 'DIVISION']);
    expect(extracted.skippedDividers).toBe(1);
    expect(extracted.skippedBlanks).toBe(1);
    expect(extracted.rows).toHaveLength(2);
    expect(extracted.rows[0].DIVISION).toBe('DIV-1');
    expect(extracted.rows[1].DIVISION).toBe('DIV-1');
    expect(extracted.rows[1].SPID).toBe('');
  });

  it('deduplicates repeated header names', () => {
    expect(deduplicateHeaders(['A', 'B', 'A', 'A'])).toEqual(['A', 'B', 'A (2)', 'A (3)']);
  });

  it('supports token-order normalization and fuzzy similarity', () => {
    expect(normalizeForMatch('PATEL ARCHI HEMANTBHAI', 'token_sorted')).toBe(
      normalizeForMatch('ARCHI HEMANTBHAI PATEL', 'token_sorted'),
    );
    expect(computeSimilarity('PATEL KASHISH RAVIKUMAR', 'PATEL KASHISH RAVIKUMAE')).toBeGreaterThan(0.9);
  });

  it('matches via fallback chain (SPID -> token-order -> fuzzy) and suggests unmatched candidates', () => {
    const base = [
      makeStudent({ rowIndex: 0, seatNo: '8185', spId: '2024053846', name: 'ADGADE HARSHADA DIPAK' }),
      makeStudent({ rowIndex: 1, seatNo: '8186', spId: '2024059999', name: 'PATEL ARCHI HEMANTBHAI' }),
      makeStudent({ rowIndex: 2, seatNo: '8187', spId: '', name: 'PATEL KASHISH RAVIKUMAR' }),
      makeStudent({ rowIndex: 3, seatNo: '8188', spId: '2024050001', name: 'COMPLETELY UNMATCHED ONE' }),
    ];

    const secRows = [
      { SPID: '2024053846', NAME: 'ADGADE HARSHADA DIPAK', PHONE: '9081364556' }, // rule 1: SPID + strong name match
      { SPID: '', NAME: 'ARCHI HEMANTBHAI PATEL', PHONE: '9999999999' }, // rule 2: token_sorted
      { SPID: '', NAME: 'PATEL KASHISH RAVIKUMAE', PHONE: '8888888888' }, // rule 3: fuzzy
      { SPID: '9999999999', NAME: 'EXTRA STUDENT ONLY IN FILE', PHONE: '7777777777' },
    ];

    const rules = suggestDefaultRules(['SPID', 'NAME', 'PHONE']);
    const preview = computeMergePreview(base, secRows, rules);

    expect(preview.matched).toHaveLength(3);
    expect(preview.unmatchedBase).toHaveLength(1);
    expect(preview.unmatchedBase[0].baseIndex).toBe(3);
    expect(preview.unmatchedSecondary).toHaveLength(1);
    expect(preview.unmatchedSecondary[0].secIndex).toBe(3);
  });

  it('applies left, inner, full, right joins and manual decisions cleanly', () => {
    const baseDs = makeDataset([
      makeStudent({ rowIndex: 0, seatNo: '8185', spId: '101', name: 'A' }),
      makeStudent({ rowIndex: 1, seatNo: '8186', spId: '102', name: 'B' }),
    ]);
    const secRows = [
      { SPID: '101', NAME: 'A', PHONE: '111' },
      { SPID: '999', NAME: 'C', PHONE: '999' },
    ];
    const rules = suggestDefaultRules(['SPID', 'NAME', 'PHONE']);
    const preview = computeMergePreview(baseDs.students, secRows, rules);

    // Left join keeping unmatched base + skipping unmatched sec
    const leftMerged = applyMergeDecisions({
      baseDataset: baseDs,
      secondaryRows: secRows,
      connectedFileName: 'details.xlsx',
      preview,
      config: { joinType: 'left', rules, conflictPolicy: 'fill_blank', selectedColumns: ['PHONE'], columnPrefix: '' },
    });
    expect(leftMerged.students).toHaveLength(2);
    expect(leftMerged.students[0].extraFields?.PHONE).toBe('111');
    expect(leftMerged.students[1].extraFields?.PHONE).toBe('');

    // Inner join
    const innerMerged = applyMergeDecisions({
      baseDataset: baseDs,
      secondaryRows: secRows,
      connectedFileName: 'details.xlsx',
      preview,
      config: { joinType: 'inner', rules, conflictPolicy: 'fill_blank', selectedColumns: ['PHONE'], columnPrefix: '' },
    });
    expect(innerMerged.students).toHaveLength(1);

    // Full join (keeps matched + unmatched base + unmatched secondary)
    const fullMerged = applyMergeDecisions({
      baseDataset: baseDs,
      secondaryRows: secRows,
      connectedFileName: 'details.xlsx',
      preview,
      config: { joinType: 'full', rules, conflictPolicy: 'fill_blank', selectedColumns: ['PHONE'], columnPrefix: '' },
    });
    expect(fullMerged.students).toHaveLength(3);

    // Manual link + skip unmatched base
    const manualMerged = applyMergeDecisions({
      baseDataset: baseDs,
      secondaryRows: secRows,
      connectedFileName: 'details.xlsx',
      preview,
      config: { joinType: 'left', rules, conflictPolicy: 'fill_blank', selectedColumns: ['PHONE'], columnPrefix: '' },
      baseDecisions: {
        1: { type: 'manual_link', secIndex: 1 },
      },
    });
    expect(manualMerged.students).toHaveLength(2);
    expect(manualMerged.students[1].extraFields?.PHONE).toBe('999');
  });

  it('classifies unmatched base students as Withdrawn, ATKT/Old Batch, Fail/Backlog, Absent, or Regular', () => {
    expect(
      classifyUnmatchedBaseStudent(
        makeStudent({ rowIndex: 0, seatNo: '1', spId: '1', name: 'W', result: 'WITHDRAWN' }),
        '2024-28',
      ).reason,
    ).toBe('WITHDRAWN');
    expect(
      classifyUnmatchedBaseStudent(
        makeStudent({ rowIndex: 1, seatNo: '2', spId: '2', name: 'Old', batch: '2023-27' }),
        '2024-28',
      ).reason,
    ).toBe('ATKT_OR_OLD_BATCH');
    expect(
      classifyUnmatchedBaseStudent(
        makeStudent({ rowIndex: 2, seatNo: '3', spId: '3', name: 'Atkt', examType: 'ATKT' }),
        '2024-28',
      ).reason,
    ).toBe('ATKT_OR_OLD_BATCH');
    expect(
      classifyUnmatchedBaseStudent(
        makeStudent({ rowIndex: 3, seatNo: '4', spId: '4', name: 'F', result: 'FAIL', sgpaFailedCount: 2 }),
        '2024-28',
      ).reason,
    ).toBe('FAIL_BACKLOG');
    expect(
      classifyUnmatchedBaseStudent(
        makeStudent({ rowIndex: 4, seatNo: '5', spId: '5', name: 'AB', result: 'ABSENT' }),
        '2024-28',
      ).reason,
    ).toBe('ABSENT');
    expect(
      classifyUnmatchedBaseStudent(
        makeStudent({ rowIndex: 5, seatNo: '6', spId: '6', name: 'Reg', result: 'PASS', batch: '2024-28' }),
        '2024-28',
      ).reason,
    ).toBe('REGULAR_MISSING');
  });

  it('breaks duplicate-SPID ties using Name similarity (DIV-4 vs DIV-2 typo)', () => {
    const base = [
      makeStudent({
        rowIndex: 0,
        seatNo: '8413',
        spId: '2024053752',
        name: 'PATEL VISHWA HITESHBHAI',
        group: 'General',
      }),
    ];
    const secRows = [
      { SPID: '2024053752', NAME: 'PATEL VISHWA RACHIVKUMAR', DIVISION: 'DIV-2' }, // typo SPID!
      { SPID: '2024053752', NAME: 'PATEL VISHWA HITESHBHAI', DIVISION: 'DIV-4' }, // real owner!
    ];
    const rules = suggestDefaultRules(['SPID', 'NAME', 'DIVISION']);
    const preview = computeMergePreview(base, secRows, rules);
    expect(preview.matched).toHaveLength(1);
    expect(secRows[preview.matched[0].secIndex].DIVISION).toBe('DIV-4');
  });

  it('defers Rule 1 duplicates to Rule 2/Rule 3 and removes resolved duplicates from count', () => {
    const base = [
      makeStudent({ rowIndex: 0, seatNo: '1', spId: '101', name: 'PATEL RAJ KUMAR' }),
      makeStudent({ rowIndex: 1, seatNo: '2', spId: '102', name: 'PATEL RAJ KUMAR' }),
    ];
    const secRows = [
      { NAME: 'PATEL RAJ KUMAR', SPID: '101', DIVISION: 'DIV-1' },
      { NAME: 'PATEL RAJ KUMAR', SPID: '102', DIVISION: 'DIV-2' },
    ];
    const rules = suggestDefaultRules(['SPID', 'NAME', 'DIVISION']);
    // Reverse so Rule 1 is NAME (duplicated!), verifying both defer to Rule 2 (SPID) which resolves both cleanly
    const reversedRules = [rules[1], rules[0], rules[2]];
    const preview = computeMergePreview(base, secRows, reversedRules);
    expect(preview.matched).toHaveLength(2);
    expect(preview.duplicateBaseCount).toBe(0);
    expect(preview.duplicateSecondaryCount).toBe(0);
    expect(preview.duplicateKeys).toHaveLength(0);
    expect(secRows[preview.matched.find((m) => m.baseIndex === 0)!.secIndex].DIVISION).toBe('DIV-1');
    expect(secRows[preview.matched.find((m) => m.baseIndex === 1)!.secIndex].DIVISION).toBe('DIV-2');
  });

  it('matches Rule 1 strictly by SPID and flags hasNameConflict when names differ', () => {
    const base = [
      makeStudent({ rowIndex: 0, seatNo: '1', spId: '999999', name: 'PATEL VISHWA HITESHBHAI' }),
    ];
    const secRows = [
      { SPID: '999999', NAME: 'SHAIKH ARMAN ILYAS', DIVISION: 'DIV-2' },
    ];
    const rules = suggestDefaultRules(['SPID', 'NAME', 'DIVISION']);
    const preview = computeMergePreview(base, secRows, rules);
    expect(preview.matched).toHaveLength(1);
    expect(preview.matched[0].hasNameConflict).toBe(true);
  });

  it('auto-matches joined vs spaced Indian names cleanly (100% similarity)', () => {
    expect(
      computeSimilarity('Chaudhari Trushank Kumar Rajesh Bhai', 'CHAUDHARI TRUSHANKKUMAR RAJESHBHAI'),
    ).toBe(1);
  });
});
