import { describe, expect, it } from 'vitest';
import { computeConnectedAnalytics } from '../src/lib/merger/connectedAnalytics';
import type { StudentRecord } from '../src/types/student';

function makeStudent(overrides: Partial<StudentRecord> & Pick<StudentRecord, 'rowIndex' | 'seatNo' | 'name'>): StudentRecord {
  return {
    spId: '',
    gender: 'Female',
    group: 'Data Science',
    batch: '2024-28',
    examType: 'Regular',
    result: 'PASS',
    sgpaRaw: '8.00',
    sgpaNum: 8.0,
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

describe('connectedAnalytics', () => {
  it('computes coverage, gender-wise, category-wise, blood group, and cross-tab metrics', () => {
    const students: StudentRecord[] = [
      makeStudent({
        rowIndex: 0,
        seatNo: '1',
        name: 'A',
        gender: 'Female',
        group: 'Data Science',
        result: 'PASS',
        sgpaNum: 9.0,
        percentage: 85,
        extraFields: { CATEGORY: 'GENERAL', 'BLOOD GROUP': 'O+', PHONE: '111' },
      }),
      makeStudent({
        rowIndex: 1,
        seatNo: '2',
        name: 'B',
        gender: 'Male',
        group: 'General',
        result: 'FAIL',
        sgpaNum: null,
        percentage: 35,
        graceMarks: 'MJ1 2*',
        extraFields: { CATEGORY: 'SEBC', 'BLOOD GROUP': 'B+', PHONE: '222' },
      }),
      makeStudent({
        rowIndex: 2,
        seatNo: '3',
        name: 'C',
        gender: 'Female',
        group: 'General',
        result: 'PASS',
        sgpaNum: 7.5,
        percentage: 70,
        extraFields: { CATEGORY: 'SEBC', 'BLOOD GROUP': 'O+', PHONE: '' },
      }),
      makeStudent({
        rowIndex: 3,
        seatNo: '4',
        name: 'D',
        gender: 'Male',
        group: 'Data Science',
        result: 'PASS',
        sgpaNum: 8.5,
        percentage: 80,
        extraFields: {},
      }),
    ];

    const res = computeConnectedAnalytics(students, ['CATEGORY', 'BLOOD GROUP', 'PHONE']);
    expect(res.totalStudents).toBe(4);
    expect(res.connectedCount).toBe(3);
    expect(res.unconnectedCount).toBe(1);
    expect(res.coveragePct).toBe(75);

    expect(res.detectedCategoryCol).toBe('CATEGORY');
    expect(res.detectedBloodGroupCol).toBe('BLOOD GROUP');

    const female = res.genderStats.find((g) => g.label === 'Female')!;
    expect(female.count).toBe(2);
    expect(female.passed).toBe(2);
    expect(female.passRate).toBe(100);
    expect(female.topperName).toBe('A');

    const sebc = res.categoryStats.find((c) => c.label === 'SEBC')!;
    expect(sebc.count).toBe(2);
    expect(sebc.passed).toBe(1);
    expect(sebc.failed).toBe(1);
    expect(sebc.passRate).toBe(50);
    expect(sebc.withGrace).toBe(1);

    expect(res.categoryByGender?.cells['SEBC']['Female'].count).toBe(1);
    expect(res.categoryByGender?.cells['SEBC']['Male'].count).toBe(1);
    expect(res.categoryByGroup?.cells['GENERAL']['Data Science'].count).toBe(1);
  });

  it('separates students and computes metrics by DIVISION', () => {
    const students: StudentRecord[] = [
      makeStudent({
        rowIndex: 0,
        seatNo: '1',
        name: 'A',
        gender: 'Female',
        result: 'PASS',
        sgpaNum: 9.0,
        extraFields: { DIVISION: 'DIV-1', CATEGORY: 'GENERAL' },
      }),
      makeStudent({
        rowIndex: 1,
        seatNo: '2',
        name: 'B',
        gender: 'Male',
        result: 'FAIL',
        sgpaNum: null,
        extraFields: { DIVISION: 'DIV-2', CATEGORY: 'SEBC' },
      }),
    ];
    const res = computeConnectedAnalytics(students, ['DIVISION', 'CATEGORY']);
    expect(res.detectedDivisionCol).toBe('DIVISION');
    expect(res.divisions).toEqual(['DIV-1', 'DIV-2']);
    expect(res.divisionStats[0].label).toBe('DIV-1');
    expect(res.divisionStats[0].passRate).toBe(100);
    expect(res.divisionStats[1].label).toBe('DIV-2');
    expect(res.divisionStats[1].passRate).toBe(0);
    expect(res.divisionByGender?.cells['DIV-1']['Female'].count).toBe(1);
    expect(res.divisionByCategory?.cells['DIV-2']['SEBC'].count).toBe(1);
  });

  it('lists all tied highest-SGPA toppers ordered by percentage ascending', () => {
    const students: StudentRecord[] = [
      makeStudent({ rowIndex: 0, seatNo: '1', name: 'HIGHER PCT', gender: 'Male', sgpaNum: 9.0, percentage: 85.0 }),
      makeStudent({ rowIndex: 1, seatNo: '2', name: 'LOWER PCT', gender: 'Male', sgpaNum: 9.0, percentage: 82.0 }),
      makeStudent({ rowIndex: 2, seatNo: '3', name: 'LOW SGPA HIGH PCT', gender: 'Male', sgpaNum: 8.5, percentage: 95.0 }),
    ];
    const res = computeConnectedAnalytics(students, []);
    const male = res.genderStats.find((g) => g.label === 'Male')!;
    expect(male.toppers.map((t) => t.name)).toEqual(['LOWER PCT', 'HIGHER PCT']);
    expect(male.topperScore).toBe('9.00 SGPA');
  });

  it('normalizes category aliases (SEBC(OBC)/OBC -> SEBC, OPEN/GEN -> GENERAL)', () => {
    const students: StudentRecord[] = [
      makeStudent({ rowIndex: 0, seatNo: '1', name: 'A', extraFields: { CATEGORY: 'SEBC(OBC)' } }),
      makeStudent({ rowIndex: 1, seatNo: '2', name: 'B', extraFields: { CATEGORY: 'SEBC' } }),
      makeStudent({ rowIndex: 2, seatNo: '3', name: 'C', extraFields: { CATEGORY: 'OPEN' } }),
      makeStudent({ rowIndex: 3, seatNo: '4', name: 'D', extraFields: { CATEGORY: 'GENERAL' } }),
    ];
    const res = computeConnectedAnalytics(students, ['CATEGORY']);
    expect(res.categoryStats.map((c) => ({ label: c.label, count: c.count }))).toEqual([
      { label: 'SEBC', count: 2 },
      { label: 'GENERAL', count: 2 },
    ]);
  });
});
