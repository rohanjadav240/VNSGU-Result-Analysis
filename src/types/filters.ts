export interface GlobalFilters {
  groups: string[];
  genders: string[];
  results: string[];
  batches: string[];
  /** Advanced multi-filters (applied globally across all pages & charts) */
  search: string;
  sgpaMin: string;
  sgpaMax: string;
  pctMin: string;
  pctMax: string;
  backlogCounts: string[]; // '0', '1', '2', '3+'
  failedSubjects: string[]; // multi-select subject names
  graceFilter: 'all' | 'with' | 'without';
  ordinanceFilter: 'all' | 'with' | 'without';
  gradeFilter: string[]; // match students having ANY of these grades in selected subjects
  gradeSubject: string; // 'ANY' | 'MJ1' | 'MJ2' | 'MJ3' | 'MN1' | 'MN2' | 'SEC'
}

export const EMPTY_GLOBAL_FILTERS: GlobalFilters = {
  groups: [],
  genders: [],
  results: [],
  batches: [],
  search: '',
  sgpaMin: '',
  sgpaMax: '',
  pctMin: '',
  pctMax: '',
  backlogCounts: [],
  failedSubjects: [],
  graceFilter: 'all',
  ordinanceFilter: 'all',
  gradeFilter: [],
  gradeSubject: 'ANY',
};

export function countActiveGlobalFilters(filters: GlobalFilters): number {
  let count = 0;
  if (filters.groups.length > 0) count++;
  if (filters.genders.length > 0) count++;
  if (filters.results.length > 0) count++;
  if (filters.batches.length > 0) count++;
  if (filters.search.trim() !== '') count++;
  if (filters.sgpaMin !== '' || filters.sgpaMax !== '') count++;
  if (filters.pctMin !== '' || filters.pctMax !== '') count++;
  if (filters.backlogCounts.length > 0) count++;
  if (filters.failedSubjects.length > 0) count++;
  if (filters.graceFilter !== 'all') count++;
  if (filters.ordinanceFilter !== 'all') count++;
  if (filters.gradeFilter.length > 0) count++;
  return count;
}

export function formatActiveFilters(filters: GlobalFilters): string {
  const parts: string[] = [];
  if (filters.groups.length > 0) parts.push(`Group: ${filters.groups.join(', ')}`);
  if (filters.genders.length > 0) parts.push(`Gender: ${filters.genders.join(', ')}`);
  if (filters.results.length > 0) parts.push(`Result: ${filters.results.join(', ')}`);
  if (filters.batches.length > 0) parts.push(`Batch: ${filters.batches.join(', ')}`);
  if (filters.search.trim() !== '') parts.push(`Search: "${filters.search.trim()}"`);
  if (filters.sgpaMin !== '' || filters.sgpaMax !== '') {
    parts.push(`SGPA: ${filters.sgpaMin || '0'}–${filters.sgpaMax || '10'}`);
  }
  if (filters.pctMin !== '' || filters.pctMax !== '') {
    parts.push(`%: ${filters.pctMin || '0'}–${filters.pctMax || '100'}`);
  }
  if (filters.backlogCounts.length > 0) parts.push(`Backlogs: ${filters.backlogCounts.join(', ')}`);
  if (filters.failedSubjects.length > 0) parts.push(`Failed: ${filters.failedSubjects.join(', ')}`);
  if (filters.graceFilter !== 'all') {
    parts.push(`Grace: ${filters.graceFilter === 'with' ? 'Yes' : 'No'}`);
  }
  if (filters.ordinanceFilter !== 'all') {
    parts.push(`Ordinance: ${filters.ordinanceFilter === 'with' ? 'Yes' : 'No'}`);
  }
  if (filters.gradeFilter.length > 0) {
    parts.push(`Grade (${filters.gradeSubject}): ${filters.gradeFilter.join(', ')}`);
  }
  return parts.length > 0 ? parts.join(' | ') : 'None (All Students)';
}

export type AppPage =
  | 'upload'
  | 'dashboard'
  | 'students'
  | 'profile'
  | 'subjects'
  | 'marks'
  | 'toppers'
  | 'risk'
  | 'compare'
  | 'charts'
  | 'combine'
  | 'connected_analysis'
  | 'reports';

export interface DrilldownContext {
  type: 'subject' | 'ext' | 'int' | 'gap' | 'grace' | 'absent' | 'extra';
  subjectCode: string;
  maxMarks?: number;
  /** Optional connected extra column (e.g. ID, PHONE NO., ENROLLMENT NO, ABC ID, CATEGORY, DIVISION). */
  extraField?: string;
}

export interface DrilldownState {
  title: string;
  subtitle?: string;
  seatNos: string[];
  /** Optional subject-specific view context so DrilldownModal shows the most relevant columns. */
  context?: DrilldownContext;
}
