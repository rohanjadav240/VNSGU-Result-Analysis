import type { SubjectCode } from './student';

export const SUBJECT_MAX_MARKS: Record<SubjectCode, number> = {
  MJ1: 100,
  MJ2: 100,
  MJ3: 100,
  MN1: 100,
  MN2: 100,
  MN: 100,
  MDC: 100,
  AEC: 50,
  SEC: 50,
  VAC: 50,
};

export const EXAM_TOTAL_MAX = 550;
export const EXAM_EXT_MAX = 275;
export const EXAM_INT_MAX = 275;

/**
 * Subject names strictly depend on the student's Group.
 * Never average the same code across Data Science and General.
 */
export const SUBJECT_NAMES_BY_GROUP: Record<'Data Science' | 'General', Partial<Record<SubjectCode, string>>> = {
  'Data Science': {
    MJ1: 'Machine Learning Algorithms',
    MJ2: 'Business Analytics',
    MJ3: 'Deep Learning',
    MN1: 'Data Visualization (Tableau)',
    MN2: 'Concepts of Big Data',
    MN: 'Internet of Things (IoT)',
    AEC: 'Org. Soft-Skill / Soft. Indu.',
    SEC: 'Ethics of Data Science',
    VAC: 'IKS Contribution in Comp. Sci.-II',
  },
  General: {
    MJ1: 'Advanced Web Designing',
    MJ2: 'Web Framework and Services',
    MJ3: '.NET Technology',
    MN1: 'Linux Operating System',
    MN2: 'Net. Tech.',
    MN: 'Internet of Things (IoT)',
    AEC: 'Org. Soft-Skill / Soft. Indu.',
    SEC: 'Fundamentals of Software Engg.',
    VAC: 'IKS Contribution in Comp. Sci.-II',
  },
};

export const SEM4_SUBJECT_NAMES_BY_GROUP: Record<'Data Science' | 'General', Partial<Record<SubjectCode, string>>> = {
  'Data Science': {
    MJ1: 'Java Programming Language',
    MJ2: 'Intro. to Intelligent Data Analytical Tool',
    MJ3: 'Introduction to Machine Learning',
    MN: 'Internet of Things (IoT)',
    AEC: 'Org. Soft-Skill / Soft. Indu.',
    SEC: 'Software Engineering',
    VAC: 'IKS Con. Comp-II',
  },
  General: {
    MJ1: 'Java Programming Language',
    MJ2: '.NET Programming',
    MJ3: 'Web Designing - II',
    MN: 'Internet of Things (IoT)',
    AEC: 'Org. Soft-Skill / Soft. Indu.',
    SEC: 'Software Engineering',
    VAC: 'IKS Con. Comp-II',
  },
};

export const SEM2_SUBJECT_NAMES_BY_GROUP: Record<'AI & Data Analytics' | 'Data Science' | 'General', Partial<Record<SubjectCode, string>>> = {
  'AI & Data Analytics': {
    MJ1: 'Programming Skills Using Python',
    MJ2: 'Data Retrieval and Analysis (DRA)',
    MN: 'Operating System',
    MDC: 'Org. Str. & Beha.',
    AEC: 'Comm. & Soft Skills',
    SEC: 'Int. Web Dev. (HTML)',
    VAC: 'Environment-I',
  },
  'Data Science': {
    MJ1: 'Programming Skills Using Python',
    MJ2: 'Data Retrieval and Analysis (DRA)',
    MN: 'Operating System',
    MDC: 'Org. Str. & Beha.',
    AEC: 'Comm. & Soft Skills',
    SEC: 'Int. Web Dev. (HTML)',
    VAC: 'Environment-I',
  },
  General: {
    MJ1: 'Programming Skills Using Python',
    MJ2: 'Data Retrieval and Analysis (DRA)',
    MN: 'Operating System',
    MDC: 'Org. Str. & Beha.',
    AEC: 'Comm. & Soft Skills',
    SEC: 'Int. Web Dev. (HTML)',
    VAC: 'Environment-I',
  },
};

export function getSubjectName(
  group: string,
  code: SubjectCode,
  layout?: 'sem2' | 'sem4' | 'sem5',
): string {
  const normalized = group.trim().toLowerCase();
  if (layout === 'sem2') {
    if (normalized.includes('artificial') || normalized.includes('ai')) {
      return SEM2_SUBJECT_NAMES_BY_GROUP['AI & Data Analytics'][code] ?? code;
    }
    if (normalized === 'data science') {
      return SEM2_SUBJECT_NAMES_BY_GROUP['Data Science'][code] ?? code;
    }
    return SEM2_SUBJECT_NAMES_BY_GROUP.General[code] ?? code;
  }
  const table = layout === 'sem4' ? SEM4_SUBJECT_NAMES_BY_GROUP : SUBJECT_NAMES_BY_GROUP;
  if (normalized === 'data science') {
    return table['Data Science'][code] ?? code;
  }
  if (normalized === 'general') {
    return table.General[code] ?? code;
  }
  return code;
}

export const GRADE_ORDER = ['O', 'A+', 'A', 'B+', 'B', 'C', 'P', 'F', 'AB', 'NE', ''];

export const REQUIRED_STUDENT_FIELDS = [
  'Seat No',
  'SP ID',
  'Student Name',
  'Gender',
  'Group',
  'Batch',
  'Exam Type',
  'Result',
  'SGPA (as printed)',
  'Ordinance',
] as const;

export const REQUIRED_TH_PR_SUBJECT_FIELDS = [
  'Ext TH',
  'Ext PR',
  'Ext',
  'Int TH',
  'Int PR',
  'Int',
  'Total',
  'Grade',
  'GP',
  'Status',
] as const;

export const REQUIRED_SIMPLE_SUBJECT_FIELDS = [
  'Ext',
  'Int',
  'Total',
  'Grade',
  'GP',
  'Status',
] as const;

export const REQUIRED_EXAM_TOTAL_FIELDS = [
  'External (275)',
  'Internal (275)',
  'Total (550)',
  'Percentage',
] as const;

export const REQUIRED_OTHER_FIELDS = ['Failed Subjects', 'Grace Marks'] as const;
