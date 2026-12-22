import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseCsvText } from '../src/lib/parser/csvParser';
import { mapRowsToDataset } from '../src/lib/parser/columnMapper';
import { parseRawCell, parseSgpa, parseFailedSubjects } from '../src/lib/parser/valueParser';

describe('valueParser', () => {
  it('never converts AB, ZR, NE, or blank to 0', () => {
    expect(parseRawCell('AB')).toEqual({ raw: 'AB', num: null, code: 'AB' });
    expect(parseRawCell('zr')).toEqual({ raw: 'ZR', num: null, code: 'ZR' });
    expect(parseRawCell('NE')).toEqual({ raw: 'NE', num: null, code: 'NE' });
    expect(parseRawCell('')).toEqual({ raw: '', num: null, code: null });
    expect(parseRawCell('  ')).toEqual({ raw: '', num: null, code: null });
  });

  it('parses real numbers accurately including zero', () => {
    expect(parseRawCell('0')).toEqual({ raw: '0', num: 0, code: null });
    expect(parseRawCell(42)).toEqual({ raw: '42', num: 42, code: null });
    expect(parseRawCell('80.55%')).toEqual({ raw: '80.55%', num: 80.55, code: null });
  });

  it('parses SGPA F-n values as non-numeric labels', () => {
    expect(parseSgpa('F-2')).toEqual({ raw: 'F-2', num: null, failedCount: 2 });
    expect(parseSgpa('f-1')).toEqual({ raw: 'F-1', num: null, failedCount: 1 });
    expect(parseSgpa('9.36')).toEqual({ raw: '9.36', num: 9.36, failedCount: null });
    expect(parseSgpa('')).toEqual({ raw: '', num: null, failedCount: null });
  });

  it('parses comma-separated failed subjects', () => {
    expect(parseFailedSubjects('Machine Learning Algorithms, Data Visualization (Tableau)')).toEqual([
      'Machine Learning Algorithms',
      'Data Visualization (Tableau)',
    ]);
    expect(parseFailedSubjects('')).toEqual([]);
  });
});

describe('columnMapper validation', () => {
  it('reports missing columns clearly when headers are incomplete', () => {
    const rows = [
      ['Student', 'Student'],
      ['Seat No', 'Student Name'],
      ['1001', 'Alice'],
    ];
    const dataset = mapRowsToDataset(rows, {
      fileName: 'bad.xlsx',
      sheetName: 'All Records',
      fileType: 'xlsx',
    });
    expect(dataset.summary.valid).toBe(false);
    expect(dataset.summary.missingColumns.length).toBeGreaterThan(0);
    expect(dataset.summary.missingColumns).toContain('Student > SP ID');
    expect(dataset.summary.missingColumns).toContain('MJ1 > Ext TH');
  });

  it('recalculates percentage as Total / 550 regardless of cached file value', () => {
    const csvPath = resolve(__dirname, '..', 'BCA Sem5 All Records.csv');
    if (!existsSync(csvPath)) return;
    const text = readFileSync(csvPath, 'utf-8');
    const rows = parseCsvText(text);
    const dataset = mapRowsToDataset(rows, {
      fileName: 'BCA Sem5 All Records.csv',
      sheetName: 'CSV',
      fileType: 'csv',
    });
    expect(dataset.summary.valid).toBe(true);
    expect(dataset.students.length).toBe(302);
    expect(dataset.summary.resultCounts.PASS).toBe(280);
    expect(dataset.summary.resultCounts.FAIL).toBe(17);
    expect(dataset.summary.resultCounts.ABSENT).toBe(1);
    expect(dataset.summary.resultCounts.WITHDRAWN).toBe(4);
    expect(dataset.summary.groupCounts['Data Science']).toBe(161);
    expect(dataset.summary.groupCounts.General).toBe(141);
    expect(dataset.summary.genderCounts.Male).toBe(163);
    expect(dataset.summary.genderCounts.Female).toBe(139);

    // Check first row keeps AB verbatim as non-numeric
    const first = dataset.students[0];
    expect(first.seatNo).toBe('8185');
    expect(first.spId).toBe('2024053584');
    expect(first.sgpaRaw).toBe('F-2');
    expect(first.sgpaNum).toBeNull();
    expect(first.sgpaFailedCount).toBe(2);
    expect(first.subjects.MJ1.extPr?.raw).toBe('AB');
    expect(first.subjects.MJ1.extPr?.num).toBeNull();
    expect(first.subjects.SEC.maxMarks).toBe(50);
    expect(first.percentage).toBeCloseTo((221 / 550) * 100, 4);
  });
});
