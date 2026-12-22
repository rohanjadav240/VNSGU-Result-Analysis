import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseCsvText } from '../src/lib/parser/csvParser';
import { mapRowsToDataset } from '../src/lib/parser/columnMapper';
import { rankPassedStudents, buildRankMap, rankSubjectToppers } from '../src/lib/analytics/ranking';

describe('ranking', () => {
  it('excludes failed/absent/withdrawn students and ranks by SGPA then Total', () => {
    const csvPath = resolve(__dirname, '..', 'BCA Sem5 All Records.csv');
    if (!existsSync(csvPath)) return;
    const dataset = mapRowsToDataset(parseCsvText(readFileSync(csvPath, 'utf-8')), {
      fileName: 'BCA Sem5 All Records.csv',
      sheetName: 'CSV',
      fileType: 'csv',
    });

    const ranked = rankPassedStudents(dataset.students);
    expect(ranked.length).toBe(280);
    expect(ranked[0].rank).toBe(1);
    expect(ranked[0].student.seatNo).toBe('8293');
    expect(ranked[0].score).toBe(9.36);
    expect(ranked[0].tieBreaker).toBe(519);

    const rankMap = buildRankMap(dataset.students);
    expect(rankMap.has('8185')).toBe(false); // failed student has no rank
    expect(rankMap.get('8293')).toBe(1);

    const dsTop5 = rankSubjectToppers(dataset.students, 'Data Science', 'MJ1', 5);
    expect(dsTop5.length).toBe(5);
    expect(dsTop5.every((r) => r.student.group === 'Data Science')).toBe(true);
  });
});
