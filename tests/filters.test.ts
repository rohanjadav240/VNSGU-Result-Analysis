import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseCsvText } from '../src/lib/parser/csvParser';
import { mapRowsToDataset } from '../src/lib/parser/columnMapper';
import { applyGlobalFilters } from '../src/lib/analytics/stats';
import {
  EMPTY_GLOBAL_FILTERS,
  countActiveGlobalFilters,
  formatActiveFilters,
} from '../src/types/filters';

function loadTestStudents() {
  const csvPath = resolve(__dirname, '..', 'BCA Sem5 All Records.csv');
  if (!existsSync(csvPath)) return [];
  const dataset = mapRowsToDataset(parseCsvText(readFileSync(csvPath, 'utf-8')), {
    fileName: 'BCA Sem5 All Records.csv',
    sheetName: 'CSV',
    fileType: 'csv',
  });
  return dataset.students;
}

describe('global multi-filters', () => {
  it('returns all 302 students with empty filters', () => {
    const students = loadTestStudents();
    if (students.length === 0) return;
    expect(applyGlobalFilters(students, EMPTY_GLOBAL_FILTERS).length).toBe(302);
    expect(countActiveGlobalFilters(EMPTY_GLOBAL_FILTERS)).toBe(0);
    expect(formatActiveFilters(EMPTY_GLOBAL_FILTERS)).toBe('None (All Students)');
  });

  it('combines Group + Gender + Result + SGPA range simultaneously', () => {
    const students = loadTestStudents();
    if (students.length === 0) return;
    const f = {
      ...EMPTY_GLOBAL_FILTERS,
      groups: ['Data Science'],
      genders: ['Female'],
      results: ['PASS'],
      sgpaMin: '8',
      sgpaMax: '10',
    };
    const out = applyGlobalFilters(students, f);
    expect(out.length).toBeGreaterThan(0);
    expect(out.every((s) => s.group === 'Data Science')).toBe(true);
    expect(out.every((s) => s.gender === 'Female')).toBe(true);
    expect(out.every((s) => s.result === 'PASS')).toBe(true);
    expect(out.every((s) => s.sgpaNum !== null && s.sgpaNum >= 8 && s.sgpaNum <= 10)).toBe(true);
    expect(countActiveGlobalFilters(f)).toBe(4);
  });

  it('filters by multi-select Result (FAIL + ABSENT + WITHDRAWN) and backlog counts', () => {
    const students = loadTestStudents();
    if (students.length === 0) return;
    const nonPass = applyGlobalFilters(students, {
      ...EMPTY_GLOBAL_FILTERS,
      results: ['FAIL', 'ABSENT', 'WITHDRAWN'],
    });
    expect(nonPass.length).toBe(22);

    const twoPlus = applyGlobalFilters(students, {
      ...EMPTY_GLOBAL_FILTERS,
      backlogCounts: ['2', '3+'],
    });
    expect(twoPlus.every((s) => s.failedSubjects.length >= 2)).toBe(true);
  });

  it('filters by percentage range, grace marks, grade, and global search', () => {
    const students = loadTestStudents();
    if (students.length === 0) return;

    const distinction = applyGlobalFilters(students, {
      ...EMPTY_GLOBAL_FILTERS,
      results: ['PASS'],
      pctMin: '75',
    });
    expect(distinction.every((s) => s.percentage !== null && s.percentage >= 75)).toBe(true);

    const withGrace = applyGlobalFilters(students, {
      ...EMPTY_GLOBAL_FILTERS,
      graceFilter: 'with',
    });
    expect(withGrace.length).toBeGreaterThan(0);
    expect(withGrace.every((s) => s.graceMarks.trim() !== '')).toBe(true);

    const mj1High = applyGlobalFilters(students, {
      ...EMPTY_GLOBAL_FILTERS,
      gradeSubject: 'MJ1',
      gradeFilter: ['O', 'A+'],
    });
    expect(mj1High.length).toBeGreaterThan(0);
    expect(mj1High.every((s) => ['O', 'A+'].includes(s.subjects.MJ1.grade.trim().toUpperCase()))).toBe(true);

    const seatSearch = applyGlobalFilters(students, {
      ...EMPTY_GLOBAL_FILTERS,
      search: '8293',
    });
    expect(seatSearch.length).toBe(1);
    expect(seatSearch[0].seatNo).toBe('8293');
  });
});
