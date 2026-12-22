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

  it('uses dense ranking (1, 1, 2) by SGPA so tied SGPA students share the same rank even with different totals', () => {
    const mkStudent = (seatNo: string, name: string, sgpa: number, total: number) => ({
      seatNo,
      spId: seatNo,
      name,
      gender: 'Male',
      group: 'Data Science',
      batch: '2024-28',
      examType: 'Whole',
      result: 'PASS',
      sgpaRaw: sgpa.toFixed(2),
      sgpaNum: sgpa,
      failedSubjectCountFromSgpa: null,
      ordinance: '',
      subjects: {} as never,
      externalTotal: { raw: '200', num: 200, code: null },
      internalTotal: { raw: String(total - 200), num: total - 200, code: null },
      examTotal: { raw: String(total), num: total, code: null },
      percentage: (total / 550) * 100,
      semesters: [],
      failedSubjectsRaw: '',
      failedSubjects: [],
      graceMarks: '',
      pdfPage: '',
    });

    const ranked = rankPassedStudents([
      mkStudent('1', 'Raj', 9.0, 500),
      mkStudent('2', 'Jay', 9.0, 495),
      mkStudent('3', 'Krisha', 8.8, 480),
      mkStudent('4', 'Amit', 8.8, 475),
      mkStudent('5', 'Neha', 8.5, 460),
    ]);

    expect(ranked.map((r) => [r.student.name, r.rank])).toEqual([
      ['Raj', 1],
      ['Jay', 1],
      ['Krisha', 2],
      ['Amit', 2],
      ['Neha', 3],
    ]);
  });
});
