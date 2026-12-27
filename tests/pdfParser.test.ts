import { describe, it, expect } from 'vitest';
import {
  buildCsvHeaders,
  detectPdfLayout,
  normalizePdfResult,
  parseGlGpCr,
  parsePdfMarkTokens,
  parsedDatasetToCsv,
  type PdfWord,
} from '../src/lib/parser/pdfParser';
import { parseCsvText } from '../src/lib/parser/csvParser';
import { mapRowsToDataset } from '../src/lib/parser/columnMapper';
import fs from 'node:fs';
import path from 'node:path';

describe('pdfParser helpers', () => {
  it('handles AB, ZR, NE without converting to 0', () => {
    expect(parsePdfMarkTokens(['AB'])).toEqual({ raw: 'AB', num: null, code: 'AB', graceNote: null });
    expect(parsePdfMarkTokens(['ZR'])).toEqual({ raw: 'ZR', num: null, code: 'ZR', graceNote: null });
    expect(parsePdfMarkTokens(['NE'])).toEqual({ raw: 'NE', num: null, code: 'NE', graceNote: null });
  });

  it('parses asterisk grace marks and split ordinance sums', () => {
    expect(parsePdfMarkTokens(['18*'])).toEqual({ raw: '18', num: 18, code: null, graceNote: '18*' });
    expect(parsePdfMarkTokens(['11+', '7'])).toEqual({ raw: '18', num: 18, code: null, graceNote: '11+ 7' });
    expect(parsePdfMarkTokens(['33+', '7'], { preferBaseForPlus: true })).toEqual({
      raw: '33',
      num: 33,
      code: null,
      graceNote: '33+ 7',
    });
  });

  it('parses carried-forward PART marks in parentheses', () => {
    expect(parsePdfMarkTokens(['(44)'])).toEqual({ raw: '44', num: 44, code: null, graceNote: null });
  });

  it('parses GL GP CR tokens with exact VNSGU status rule', () => {
    expect(parseGlGpCr(['A+', '9', '4'])).toEqual({ grade: 'A+', gpRaw: '9', credits: '4', status: 'Pass' });
    expect(parseGlGpCr(['P', '4'])).toEqual({ grade: 'P', gpRaw: '4', credits: '', status: 'Fail' });
    expect(parseGlGpCr(['C', '5'])).toEqual({ grade: 'C', gpRaw: '5', credits: '', status: 'Fail' });
    expect(parseGlGpCr(['F', '0'])).toEqual({ grade: 'F', gpRaw: '0', credits: '', status: 'Fail' });
    expect(parseGlGpCr(['AB', '0'])).toEqual({ grade: 'AB', gpRaw: '0', credits: '', status: 'Absent' });
    expect(parseGlGpCr(['AB', '0'], 'WITHDRAWN')).toEqual({ grade: 'AB', gpRaw: '0', credits: '', status: '' });
  });

  it('normalizes PDF result labels cleanly', () => {
    expect(normalizePdfResult('FORM WITHDRAWN')).toBe('WITHDRAWN');
    expect(normalizePdfResult('PASS')).toBe('PASS');
    expect(normalizePdfResult('FAIL')).toBe('FAIL');
    expect(normalizePdfResult('ABSENT')).toBe('ABSENT');
  });

  it('detects Sem 2 (MDC), Sem 4 (AEC/VAC), and Sem 5 (MN1/MN2) PDF layouts accurately', () => {
    const sem2Words: PdfWord[] = [
      { text: 'MJ-1-', x0: 105, x1: 130, top: 99 },
      { text: 'MJ-2-', x0: 267, x1: 292, top: 99 },
      { text: 'MN-', x0: 429, x1: 445, top: 99 },
      { text: 'MDC-', x0: 483, x1: 505, top: 99 },
      { text: 'AEC-', x0: 537, x1: 558, top: 99 },
      { text: 'SEC-', x0: 591, x1: 612, top: 99 },
      { text: 'VAC-', x0: 645, x1: 666, top: 99 },
    ];
    const sem4Words: PdfWord[] = [
      { text: 'MJ1', x0: 120, x1: 140, top: 150 },
      { text: 'MN', x0: 500, x1: 520, top: 150 },
      { text: 'AEC', x0: 550, x1: 575, top: 150 },
      { text: 'SEC', x0: 595, x1: 620, top: 150 },
      { text: 'VAC', x0: 640, x1: 665, top: 150 },
    ];
    const sem5Words: PdfWord[] = [
      { text: 'MJ1', x0: 120, x1: 140, top: 150 },
      { text: 'MN1', x0: 500, x1: 525, top: 150 },
      { text: 'MN2', x0: 635, x1: 660, top: 150 },
      { text: 'SEC', x0: 680, x1: 705, top: 150 },
    ];
    const sem4Fallback: PdfWord[] = [
      // col 13 => 103 + 13 * 44.18 = 677.34
      { text: 'TOTAL', x0: 682, x1: 710, top: 180 },
    ];
    const sem5Fallback: PdfWord[] = [
      // col 14 => 103 + 14 * 44.18 = 721.52
      { text: 'TOTAL', x0: 726, x1: 754, top: 180 },
    ];

    expect(detectPdfLayout(sem2Words)).toBe('sem2');
    expect(detectPdfLayout(sem4Words)).toBe('sem4');
    expect(detectPdfLayout(sem5Words)).toBe('sem5');
    expect(detectPdfLayout(sem4Fallback)).toBe('sem4');
    expect(detectPdfLayout(sem5Fallback)).toBe('sem5');
  });

  it('builds exact 2-row CSV headers for Sem 2 (7 subjects with MDC)', () => {
    const [g2, f2] = buildCsvHeaders(false, false, 'sem2', 2);
    // Sem 2: 10 student + (2*10 + 5*6 = 50) subject + 4 exam total + (2*2 = 4) sem + 2 other = 70
    expect(g2.length).toBe(70);
    expect(f2.length).toBe(70);
    expect(g2.some((h) => h.startsWith('MDC:'))).toBe(true);
    expect(g2.some((h) => h.startsWith('MJ3:'))).toBe(false);
    expect(f2).toContain('Sem 2 SGPA');
    expect(f2).not.toContain('Sem 3 SGPA');
    expect(f2.slice(-2)).toEqual(['Failed Subjects', 'Grace Marks']);
  });

  it('builds exact 2-row CSV headers for Sem 4 (7 subjects) vs Sem 5 (6 subjects)', () => {
    const [g4, f4] = buildCsvHeaders(false, true, 'sem4', 4);
    const [g5, f5] = buildCsvHeaders(false, true, 'sem5', 5);

    // Sem 4: 10 student + (3*10 + 4*6 = 54) subject + 4 exam total + (4*2 = 8) sem + 3 other = 79
    expect(g4.length).toBe(79);
    expect(f4.length).toBe(79);
    expect(g4.some((h) => h.startsWith('AEC:'))).toBe(true);
    expect(g4.some((h) => h.startsWith('VAC:'))).toBe(true);
    expect(g4.some((h) => h.startsWith('MN:'))).toBe(true);
    expect(g4.some((h) => h.startsWith('MN1:'))).toBe(false);
    expect(f4).toContain('Sem 4 SGPA');
    expect(f4).not.toContain('Sem 5 SGPA');

    // Sem 5: 10 student + (4*10 + 2*6 = 52) subject + 4 exam total + (5*2 = 10) sem + 3 other = 79
    expect(g5.length).toBe(79);
    expect(f5.length).toBe(79);
    expect(g5.some((h) => h.startsWith('MN1:'))).toBe(true);
    expect(g5.some((h) => h.startsWith('MN2:'))).toBe(true);
    expect(g5.some((h) => h.startsWith('AEC:'))).toBe(false);
    expect(f5).toContain('Sem 5 SGPA');
  });

  it('parses Sem 4 grace mark patterns accurately', () => {
    expect(parsePdfMarkTokens(['14+', '4'])).toEqual({ raw: '18', num: 18, code: null, graceNote: '14+ 4' });
    expect(parsePdfMarkTokens(['34+', '8'], { preferBaseForPlus: true })).toEqual({ raw: '34', num: 34, code: null, graceNote: '34+ 8' });
    expect(parsePdfMarkTokens(['10+', '8'])).toEqual({ raw: '18', num: 18, code: null, graceNote: '10+ 8' });
    expect(parsePdfMarkTokens(['32+', '10'], { preferBaseForPlus: true })).toEqual({ raw: '32', num: 32, code: null, graceNote: '32+ 10' });
  });

  it('round-trips Sem 4 dataset through mapRowsToDataset and parsedDatasetToCsv', () => {
    const [g4, f4] = buildCsvHeaders(false, true, 'sem4', 4);
    const sampleRow = [
      '8537', '2024001234', 'PATEL AARAV BHARATBHAI', 'Male', 'Data Science', '2024-28', 'WHOLE', 'PASS', '8.25', '',
      // MJ1 (10)
      '38', '40', '78', '18', '19', '37', '78', 'A', '8', 'Pass',
      // MJ2 (10)
      '35', '38', '73', '17', '18', '35', '73', 'B+', '7', 'Pass',
      // MJ3 (10)
      '40', '41', '81', '18', '19', '37', '81', 'A+', '9', 'Pass',
      // MN (6)
      '42', '40', '82', 'A+', '9', 'Pass',
      // AEC (6)
      '20', '21', '41', 'A+', '9', 'Pass',
      // SEC (6)
      '19', '20', '39', 'A', '8', 'Pass',
      // VAC (6)
      '21', '22', '43', 'O', '10', 'Pass',
      // Exam total (4)
      '215', '222', '437', '79.45',
      // Sem 1-4 (8)
      '101', '7.5', '201', '7.8', '301', '8.0', '8537', '8.25',
      // Other (3)
      '', '', '1',
    ];
    const ds = mapRowsToDataset([g4, f4, sampleRow], {
      fileName: 'Sem-4_Result.pdf',
      sheetName: 'All Records',
      fileType: 'pdf',
    });
    expect(ds.summary.valid).toBe(true);
    expect(ds.summary.subjectCodes).toEqual(['MJ1', 'MJ2', 'MJ3', 'MN', 'AEC', 'SEC', 'VAC']);
    expect(ds.students.length).toBe(1);
    expect(ds.students[0].subjects.AEC.maxMarks).toBe(50);
    expect(ds.students[0].subjects.VAC.maxMarks).toBe(50);
    expect(ds.students[0].subjects.MN.maxMarks).toBe(100);

    const csv = parsedDatasetToCsv(ds);
    const exportedRows = parseCsvText(csv);
    expect(exportedRows[1].slice(-2)).toEqual(['Failed Subjects', 'Grace Marks']);
    expect(exportedRows[1]).not.toContain('PDF Page');
    expect(exportedRows[1]).not.toContain('External %');
    const ds2 = mapRowsToDataset(exportedRows, {
      fileName: 'sem4_roundtrip.csv',
      sheetName: 'All Records',
      fileType: 'csv',
    });
    expect(ds2.summary.valid).toBe(true);
    expect(ds2.summary.subjectCodes).toEqual(['MJ1', 'MJ2', 'MJ3', 'MN', 'AEC', 'SEC', 'VAC']);
    expect(ds2.students[0].examTotal.num).toBe(437);
  });

  it('matches the exact 78-column 2-header-row Sem 5 CSV format for import and export', () => {
    const [g5, f5] = buildCsvHeaders(false, false, 'sem5', 5);
    expect(g5.length).toBe(78);
    expect(f5.length).toBe(78);
    expect(g5[0]).toBe('Student');
    expect(g5[3]).toBe('Student Data');
    expect(f5.slice(0, 10)).toEqual([
      'Seat No', 'SP ID', 'Student Name', 'Gender', 'Group', 'Batch', 'Exam Type', 'Result', 'SGPA (as printed)', 'Ordinance',
    ]);
    expect(f5.slice(-2)).toEqual(['Failed Subjects', 'Grace Marks']);
    expect(f5).not.toContain('PDF Page');
    expect(f5).not.toContain('External %');

    const sampleRow = [
      '8185', '2024053584', 'AAKANSHA RAJESHBHAI DHARIWAL', 'Female', 'Data Science', '2024-28', 'Whole', 'FAIL', 'F-2', '',
      '10', 'AB', '10', '3', '2', '5', '15', 'F', '0', 'Fail',
      '15', '12', '27', '9', '9', '18', '45', 'P', '4', 'Pass',
      '18', '9', '27', '9', '10', '19', '46', 'C', '5', 'Pass',
      '12', '9', '21', '6', '10', '16', '37', 'P', '4', 'Fail',
      '18', '18', '36', 'P', '4', 'Pass',
      '21', '21', '42', 'A', '8', 'Pass',
      '124', '97', '221', '40.18%',
      '3489', 'F-1', '9317', '4.82', '8668', '5.36', '8537', 'F-3', '8185', 'F-2',
      'Machine Learning Algorithms, Data Visualization (Tableau)', 'MN2 Ext 18*',
    ];
    expect(sampleRow.length).toBe(78);

    const ds = mapRowsToDataset([g5, f5, sampleRow], {
      fileName: 'BCA_Sem5_All_Records.csv',
      sheetName: 'CSV',
      fileType: 'csv',
    });
    expect(ds.summary.valid).toBe(true);
    expect(ds.students.length).toBe(1);
    expect(ds.students[0].subjects.MJ1.extPr?.raw).toBe('AB');
    expect(ds.students[0].subjects.MJ1.extPr?.num).toBeNull();
    expect(ds.students[0].examTotal.num).toBe(221);
    expect(ds.students[0].graceMarks).toBe('MN2 Ext 18*');

    const exportedCsv = parsedDatasetToCsv(ds);
    const exportedRows = parseCsvText(exportedCsv);
    expect(exportedRows[0]).toEqual(g5);
    expect(exportedRows[1]).toEqual(f5);
    expect(exportedRows[2].length).toBe(78);
  });

  it('round-trips ParsedDataset through parsedDatasetToCsv cleanly', () => {
    const csvPath = path.resolve(__dirname, '..', 'BCA Sem5 All Records.csv');
    if (!fs.existsSync(csvPath)) return;
    const text = fs.readFileSync(csvPath, 'utf8');
    const ds1 = mapRowsToDataset(parseCsvText(text), {
      fileName: 'BCA Sem5 All Records.csv',
      sheetName: 'All Records',
      fileType: 'csv',
    });
    const exportedCsv = parsedDatasetToCsv(ds1);
    const ds2 = mapRowsToDataset(parseCsvText(exportedCsv), {
      fileName: 'roundtrip.csv',
      sheetName: 'All Records',
      fileType: 'csv',
    });
    expect(ds2.students.length).toBe(ds1.students.length);
    expect(ds2.summary.resultCounts).toEqual(ds1.summary.resultCounts);
    expect(ds2.summary.groupCounts).toEqual(ds1.summary.groupCounts);
    expect(ds2.summary.genderCounts).toEqual(ds1.summary.genderCounts);
  });
});
