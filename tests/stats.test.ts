import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseCsvText } from '../src/lib/parser/csvParser';
import { mapRowsToDataset } from '../src/lib/parser/columnMapper';
import {
  computeOverviewStats,
  getAbsentSubjectComponents,
  isAbsentInAnySubject,
  mean,
  pearsonCorrelation,
} from '../src/lib/analytics/stats';
import { computeSubjectStatsForGroup } from '../src/lib/analytics/subjectStats';

describe('stats analytics', () => {
  it('computes mean and pearsonCorrelation safely', () => {
    expect(mean([])).toBeNull();
    expect(mean([10, 20, 30])).toBe(20);
    expect(pearsonCorrelation([1, 2, 3], [2, 4, 6])).toBeCloseTo(1, 6);
    expect(pearsonCorrelation([1, 2, 3], [6, 4, 2])).toBeCloseTo(-1, 6);
    expect(pearsonCorrelation([1], [2])).toBeNull();
  });

  it('matches all acceptance checks on test CSV without filters', () => {
    const csvPath = resolve(__dirname, '..', 'BCA Sem5 All Records.csv');
    if (!existsSync(csvPath)) return;
    const dataset = mapRowsToDataset(parseCsvText(readFileSync(csvPath, 'utf-8')), {
      fileName: 'BCA Sem5 All Records.csv',
      sheetName: 'CSV',
      fileType: 'csv',
    });

    const stats = computeOverviewStats(dataset.students);
    expect(stats.total).toBe(302);
    expect(stats.passCount).toBe(280);
    expect(stats.failCount).toBe(17);
    expect(stats.absentCount).toBe(1);
    expect(stats.withdrawnCount).toBe(4);
    expect(Number(stats.passPercentage.toFixed(2))).toBe(92.72);
    expect(stats.groupCounts['Data Science']).toBe(161);
    expect(stats.groupCounts.General).toBe(141);
    expect(stats.genderCounts.Male).toBe(163);
    expect(stats.genderCounts.Female).toBe(139);
    expect(stats.topper?.seatNo).toBe('8293');
    expect(stats.topper?.sgpaNum).toBe(9.36);
    expect(stats.topper?.examTotal.num).toBe(519);

    // Subject stats remain strictly isolated by group
    const dsMj1 = computeSubjectStatsForGroup(dataset.students, 'Data Science', 'MJ1');
    const genMj1 = computeSubjectStatsForGroup(dataset.students, 'General', 'MJ1');
    expect(dsMj1.name).toBe('Machine Learning Algorithms');
    expect(genMj1.name).toBe('Advanced Web Designing');
    expect(dsMj1.totalStudents).toBe(161);
    expect(genMj1.totalStudents).toBe(141);

    // SEC is out of 50
    const dsSec = computeSubjectStatsForGroup(dataset.students, 'Data Science', 'SEC');
    expect(dsSec.maxMarks).toBe(50);
    expect(dsSec.avgPercentage).toBeCloseTo(((dsSec.avgMarks ?? 0) / 50) * 100, 3);
  });

  it('includes students with AB in any subject component inside absentAnyCount', () => {
    const csvPath = resolve(__dirname, '..', 'BCA Sem5 All Records.csv');
    if (!existsSync(csvPath)) return;
    const dataset = mapRowsToDataset(parseCsvText(readFileSync(csvPath, 'utf-8')), {
      fileName: 'BCA Sem5 All Records.csv',
      sheetName: 'CSV',
      fileType: 'csv',
    });

    const aakansha = dataset.students.find((s) => s.seatNo === '8185');
    expect(aakansha).toBeDefined();
    expect(aakansha!.result).toBe('FAIL');
    expect(getAbsentSubjectComponents(aakansha!)).toContain('MJ1 Ext PR');
    expect(isAbsentInAnySubject(aakansha!)).toBe(true);

    const stats = computeOverviewStats(dataset.students);
    expect(stats.absentAnyCount).toBeGreaterThan(stats.absentCount);
  });
});
