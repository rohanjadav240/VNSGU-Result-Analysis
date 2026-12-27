import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { EMPTY_GLOBAL_FILTERS, type GlobalFilters } from '../types/filters';
import { getDatasetSubjectCodes, type StudentRecord } from '../types/student';
import { applyGlobalFilters } from '../lib/analytics/stats';
import { buildRankMap } from '../lib/analytics/ranking';
import { useData } from './DataContext';

export type ArrayFilterKey =
  | 'groups'
  | 'genders'
  | 'results'
  | 'batches'
  | 'backlogCounts'
  | 'failedSubjects'
  | 'gradeFilter';

const GLOBAL_FILTERS_STORAGE_KEY = 'sra-global-filters';

function loadStoredFilters(): GlobalFilters {
  if (typeof window === 'undefined') return EMPTY_GLOBAL_FILTERS;
  try {
    const raw = window.sessionStorage.getItem(GLOBAL_FILTERS_STORAGE_KEY);
    if (!raw) return EMPTY_GLOBAL_FILTERS;
    const parsed = JSON.parse(raw) as Partial<GlobalFilters>;
    return { ...EMPTY_GLOBAL_FILTERS, ...parsed };
  } catch {
    return EMPTY_GLOBAL_FILTERS;
  }
}

export interface PageFilterState {
  studentsSearch: string;
  studentsMinSgpa: string;
  studentsMaxSgpa: string;
  studentsFailedSubject: string;
  subjectActiveGroup: string;
  subjectSelectedCode: string;
  toppersMode: 'overall' | 'group' | 'gender' | 'subject';
  toppersTopN: number;
  toppersSubjectGroup: string;
  toppersSubjectCode: string;
  riskTab: 'backlogs' | 'subjects' | 'nearFail' | 'falling';
  compareMode: 'students' | 'group' | 'gender';
  compareSelectedSeats: string[];
  chartsSubjectGroup: string;
  marksSearch: string;
  marksSortBy: 'total_desc' | 'total_asc' | 'ext_desc' | 'int_desc' | 'gap_ext' | 'gap_int' | 'pct_desc' | 'sgpa_desc';
  marksBalanceFilter: 'all' | 'Exam Strong' | 'Coursework Strong' | 'Balanced';
}

const DEFAULT_PAGE_STATE: PageFilterState = {
  studentsSearch: '',
  studentsMinSgpa: '',
  studentsMaxSgpa: '',
  studentsFailedSubject: '',
  subjectActiveGroup: 'Data Science',
  subjectSelectedCode: 'MJ1',
  toppersMode: 'overall',
  toppersTopN: 10,
  toppersSubjectGroup: 'Data Science',
  toppersSubjectCode: 'MJ1',
  riskTab: 'backlogs',
  compareMode: 'students',
  compareSelectedSeats: [],
  chartsSubjectGroup: 'Data Science',
  marksSearch: '',
  marksSortBy: 'total_desc',
  marksBalanceFilter: 'all',
};

interface FilterContextValue {
  filters: GlobalFilters;
  setFilters: React.Dispatch<React.SetStateAction<GlobalFilters>>;
  toggleFilterValue: (key: ArrayFilterKey, value: string) => void;
  resetFilters: () => void;
  pageState: PageFilterState;
  updatePageState: (patch: Partial<PageFilterState>) => void;
  filteredStudents: StudentRecord[];
  overallRankMap: Map<string, number>;
  groupRankMaps: Record<string, Map<string, number>>;
  availableGroups: string[];
  filteredGroups: string[];
  availableGenders: string[];
  availableResults: string[];
  availableBatches: string[];
  availableFailedSubjects: string[];
  availableGrades: string[];
}

const FilterContext = createContext<FilterContextValue | null>(null);

export function FilterProvider({ children }: { children: React.ReactNode }) {
  const { dataset } = useData();
  const [filters, setFilters] = useState<GlobalFilters>(loadStoredFilters);
  const [pageState, setPageState] = useState<PageFilterState>(DEFAULT_PAGE_STATE);

  const updatePageState = useCallback((patch: Partial<PageFilterState>) => {
    setPageState((prev) => ({ ...prev, ...patch }));
  }, []);

  React.useEffect(() => {
    try {
      window.sessionStorage.setItem(GLOBAL_FILTERS_STORAGE_KEY, JSON.stringify(filters));
    } catch {
      // ignore storage quota errors
    }
  }, [filters]);

  const toggleFilterValue = useCallback((key: ArrayFilterKey, value: string) => {
    setFilters((prev) => {
      const curr = prev[key];
      const next = curr.includes(value) ? curr.filter((v) => v !== value) : [...curr, value];
      return { ...prev, [key]: next };
    });
  }, []);

  const resetFilters = useCallback(() => {
    setFilters(EMPTY_GLOBAL_FILTERS);
    setPageState(DEFAULT_PAGE_STATE);
    try {
      window.sessionStorage.removeItem(GLOBAL_FILTERS_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const allStudents = dataset?.students ?? [];

  const availableGroups = useMemo(
    () => Array.from(new Set(allStudents.map((s) => s.group).filter(Boolean))).sort(),
    [allStudents],
  );
  const availableGenders = useMemo(
    () => Array.from(new Set(allStudents.map((s) => s.gender).filter(Boolean))).sort(),
    [allStudents],
  );
  const availableResults = useMemo(() => {
    const order = ['PASS', 'FAIL', 'ABSENT', 'WITHDRAWN'];
    const found = Array.from(new Set(allStudents.map((s) => s.result).filter(Boolean)));
    return found.sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [allStudents]);
  const availableBatches = useMemo(
    () => Array.from(new Set(allStudents.map((s) => s.batch).filter(Boolean))).sort(),
    [allStudents],
  );
  const availableFailedSubjects = useMemo(() => {
    const set = new Set<string>();
    for (const s of allStudents) {
      for (const fs of s.failedSubjects) set.add(fs);
    }
    return Array.from(set).sort();
  }, [allStudents]);
  const availableGrades = useMemo(() => {
    const order = ['O', 'A+', 'A', 'B+', 'B', 'C', 'P', 'F', 'AB', 'NE'];
    const set = new Set<string>();
    const codes = getDatasetSubjectCodes(allStudents);
    for (const s of allStudents) {
      for (const c of codes) {
        const sub = s.subjects[c];
        if (!sub) continue;
        const g = sub.grade.trim().toUpperCase();
        if (g) set.add(g);
      }
    }
    return Array.from(set).sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [allStudents]);

  // Automatically prune stale filter values when a different file with different groups/batches/results is loaded
  useEffect(() => {
    if (allStudents.length === 0) return;
    setFilters((prev) => {
      const nextGroups = prev.groups.filter((g) => availableGroups.includes(g));
      const nextGenders = prev.genders.filter((g) => availableGenders.includes(g));
      const nextResults = prev.results.filter((r) => availableResults.includes(r));
      const nextBatches = prev.batches.filter((b) => availableBatches.includes(b));
      const nextFailed = prev.failedSubjects.filter((f) => availableFailedSubjects.includes(f));
      const nextGrades = prev.gradeFilter.filter((g) => availableGrades.includes(g));

      const changed =
        nextGroups.length !== prev.groups.length ||
        nextGenders.length !== prev.genders.length ||
        nextResults.length !== prev.results.length ||
        nextBatches.length !== prev.batches.length ||
        nextFailed.length !== prev.failedSubjects.length ||
        nextGrades.length !== prev.gradeFilter.length;

      if (!changed) return prev;
      return {
        ...prev,
        groups: nextGroups,
        genders: nextGenders,
        results: nextResults,
        batches: nextBatches,
        failedSubjects: nextFailed,
        gradeFilter: nextGrades,
      };
    });
  }, [
    allStudents.length,
    availableGroups,
    availableGenders,
    availableResults,
    availableBatches,
    availableFailedSubjects,
    availableGrades,
  ]);

  const filteredStudents = useMemo(
    () => applyGlobalFilters(allStudents, filters),
    [allStudents, filters],
  );

  const filteredGroups = useMemo(
    () => Array.from(new Set(filteredStudents.map((s) => s.group).filter(Boolean))).sort(),
    [filteredStudents],
  );

  const overallRankMap = useMemo(() => buildRankMap(allStudents), [allStudents]);

  const groupRankMaps = useMemo(() => {
    const maps: Record<string, Map<string, number>> = {};
    for (const g of availableGroups) {
      maps[g] = buildRankMap(allStudents.filter((s) => s.group === g));
    }
    return maps;
  }, [allStudents, availableGroups]);

  return (
    <FilterContext.Provider
      value={{
        filters,
        setFilters,
        toggleFilterValue,
        resetFilters,
        pageState,
        updatePageState,
        filteredStudents,
        overallRankMap,
        groupRankMaps,
        availableGroups,
        filteredGroups,
        availableGenders,
        availableResults,
        availableBatches,
        availableFailedSubjects,
        availableGrades,
      }}
    >
      {children}
    </FilterContext.Provider>
  );
}

export function useFilters() {
  const ctx = useContext(FilterContext);
  if (!ctx) throw new Error('useFilters must be used inside FilterProvider');
  return ctx;
}
