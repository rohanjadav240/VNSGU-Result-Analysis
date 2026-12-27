import { describe, it, expect } from 'vitest';
import { mapRowsToDataset } from '../src/lib/parser/columnMapper';
import { computeOverviewStats } from '../src/lib/analytics/stats';
import { computeAllSubjectStats } from '../src/lib/analytics/subjectStats';

describe('dynamic schema detection for arbitrary result files', () => {
  it('detects custom subject counts, names, max marks, TH/PR shapes, 3 groups, Total (300), and Sem 1-2 only', () => {
    const row1 = [
      'Student', '', '', 'Student Data', '', '', '', '', '', '',
      'CS101: Data Structures', '', '', '', '', '', '', '', '', '',
      'DS201: Python Programming', '', '', '', '', '',
      'MATH: Discrete Math (50)', '', '', '', '', '',
      'LAB1: Linux Lab', '', '', '', '', '',
      'Exam Total', '', '', '',
      'Semester History', '', '', '',
      'Other', '',
    ];
    const row2 = [
      'Roll No', 'Student ID', 'Full Name', 'Sex', 'Stream', 'Batch', 'Exam Type', 'Result', 'SGPA', 'Ordinance',
      'Ext TH', 'Ext PR', 'Ext', 'Int TH', 'Int PR', 'Int', 'Total', 'Grade', 'GP', 'Status',
      'Ext', 'Int', 'Total', 'Grade', 'GP', 'Status',
      'Ext', 'Int', 'Total (50)', 'Grade', 'GP', 'Status',
      'Ext', 'Int', 'Total', 'Grade', 'GP', 'Status',
      'External (150)', 'Internal (150)', 'Total (300)', 'Percentage',
      'Sem 1 Seat', 'Sem 1 SGPA', 'Sem 2 Seat', 'Sem 2 SGPA',
      'Failed Subjects', 'Grace Marks',
    ];
    const data = [
      [
        '101', 'S001', 'AARAV PATEL', 'Male', 'AI', '2025-28', 'Regular', 'PASS', '8.50', '',
        '25', '20', '45', '20', '20', '40', '85', 'A+', '9', 'Pass',
        '40', '42', '82', 'A', '8', 'Pass',
        '20', '22', '42', 'A', '8', 'Pass',
        '18', '21', '39', 'A', '8', 'Pass',
        '123', '125', '248', '',
        '11', '8.10', '101', '8.50',
        '', '',
      ],
      [
        '102', 'S002', 'DIYA SHAH', 'Female', 'Cloud', '2025-28', 'Regular', 'PASS', '9.00', '',
        '28', '20', '48', '22', '20', '42', '90', 'O', '10', 'Pass',
        '44', '45', '89', 'A+', '9', 'Pass',
        '22', '24', '46', 'A+', '9', 'Pass',
        '20', '23', '43', 'A+', '9', 'Pass',
        '134', '134', '268', '',
        '12', '8.70', '102', '9.00',
        '', '',
      ],
      [
        '103', 'S003', 'ROHAN DESAI', 'Male', 'Cyber', '2025-28', 'Regular', 'FAIL', 'F-1', '',
        '10', '10', '20', '10', '10', '20', '40', 'P', '4', 'Pass',
        '12', '10', '22', 'F', '0', 'Fail',
        '18', '20', '38', 'A', '8', 'Pass',
        '18', '20', '38', 'A', '8', 'Pass',
        '68', '70', '138', '',
        '13', '5.50', '103', 'F-1',
        'Python Programming', '',
      ],
    ];

    const ds = mapRowsToDataset([row1, row2, ...data], {
      fileName: 'custom_4_subj_3_groups.xlsx',
      sheetName: 'All Records',
      fileType: 'xlsx',
    });

    expect(ds.summary.valid).toBe(true);
    expect(ds.summary.missingColumns).toEqual([]);
    expect(ds.summary.subjectCodes).toEqual(['CS101', 'DS201', 'MATH', 'LAB1']);
    expect(ds.summary.groupCounts).toEqual({ AI: 1, Cloud: 1, Cyber: 1 });
    expect(ds.students[0].subjects.CS101.name).toBe('Data Structures');
    expect(ds.students[0].subjects.CS101.hasTheoryPractical).toBe(true);
    expect(ds.students[0].subjects.DS201.hasTheoryPractical).toBe(false);
    expect(ds.students[0].subjects.MATH.maxMarks).toBe(50);
    expect(ds.students[0].subjects.LAB1.maxMarks).toBe(50); // inferred from observed max <= 50
    expect(ds.students[0].percentage).toBeCloseTo((248 / 300) * 100, 4);
    expect(ds.students[0].semesters.length).toBe(2);

    const ov = computeOverviewStats(ds.students);
    expect(ov.total).toBe(3);
    expect(ov.passCount).toBe(2);
    expect(ov.failCount).toBe(1);
    expect(ov.groupCounts).toEqual({ AI: 1, Cloud: 1, Cyber: 1 });

    const cloudSubjects = computeAllSubjectStats(ds.students, 'Cloud');
    expect(cloudSubjects.length).toBe(4);
    expect(cloudSubjects[0].name).toBe('Data Structures');
    expect(cloudSubjects[0].avgMarks).toBe(90);
  });
});
