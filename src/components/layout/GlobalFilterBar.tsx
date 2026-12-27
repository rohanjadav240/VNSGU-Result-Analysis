import { RotateCcw, SlidersHorizontal, ChevronDown, ChevronUp, Search } from 'lucide-react';
import { useFilters, type ArrayFilterKey } from '../../context/FilterContext';
import { countActiveGlobalFilters } from '../../types/filters';
import { getDatasetSubjectCodes } from '../../types/student';

function ChipGroup({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  if (options.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="mr-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {label}:
      </span>
      {options.map((opt) => {
        const active = selected.includes(opt);
        return (
          <button
            key={opt}
            type="button"
            onClick={() => onToggle(opt)}
            aria-pressed={active}
            className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
              active
                ? 'border-[#1e242b] bg-[#1e242b] text-white dark:border-blue-600 dark:bg-blue-600'
                : 'border-[#d7ddd0] bg-[#f7f9f5] text-[#5c6670] hover:bg-[#e2e7dc] hover:text-[#1e242b] dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            {opt}
          </button>
        );
      })}
    </div>
  );
}

export function GlobalFilterBar({
  advOpen,
  onToggleAdv,
}: {
  advOpen: boolean;
  onToggleAdv: () => void;
}) {
  const {
    filters,
    toggleFilterValue,
    resetFilters,
    availableGroups,
    availableGenders,
    availableResults,
    availableBatches,
  } = useFilters();

  const activeCount = countActiveGlobalFilters(filters);
  const bind = (key: ArrayFilterKey) => (val: string) => toggleFilterValue(key, val);

  const advCount =
    (filters.search.trim() ? 1 : 0) +
    (filters.sgpaMin || filters.sgpaMax ? 1 : 0) +
    (filters.pctMin || filters.pctMax ? 1 : 0) +
    (filters.backlogCounts.length > 0 ? 1 : 0) +
    (filters.failedSubjects.length > 0 ? 1 : 0) +
    (filters.graceFilter !== 'all' ? 1 : 0) +
    (filters.ordinanceFilter !== 'all' ? 1 : 0) +
    (filters.gradeFilter.length > 0 ? 1 : 0);

  return (
    <div className="no-print relative z-10 border-b border-white/60 bg-[#eaeee6]/70 px-2.5 py-2 backdrop-blur-xl sm:px-3 lg:px-5 dark:border-white/10 dark:bg-slate-900/50">
      {/* Row 1: Quick multi-select chips + Advanced / Reset pinned right */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 sm:gap-x-2.5">
          <ChipGroup
            label="Group"
            options={availableGroups}
            selected={filters.groups}
            onToggle={bind('groups')}
          />
          <span className="hidden h-4 w-px bg-slate-200 sm:inline-block dark:bg-slate-700" aria-hidden="true" />
          <ChipGroup
            label="Gender"
            options={availableGenders}
            selected={filters.genders}
            onToggle={bind('genders')}
          />
          <span className="hidden h-4 w-px bg-slate-200 sm:inline-block dark:bg-slate-700" aria-hidden="true" />
          <ChipGroup
            label="Result"
            options={availableResults}
            selected={filters.results}
            onToggle={bind('results')}
          />
          {availableBatches.length > 0 && (
            <>
              <span className="hidden h-4 w-px bg-slate-200 sm:inline-block dark:bg-slate-700" aria-hidden="true" />
              <ChipGroup
                label="Batch"
                options={availableBatches}
                selected={filters.batches}
                onToggle={bind('batches')}
              />
            </>
          )}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {activeCount > 0 && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-red-200/80 bg-red-50/60 px-2 text-[11px] font-medium text-red-600 transition-colors hover:bg-red-100/70 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-400 dark:hover:bg-red-950/60"
            >
              <RotateCcw className="h-3 w-3" />
              Reset ({activeCount})
            </button>
          )}

          <button
            type="button"
            onClick={onToggleAdv}
            className={`inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-semibold transition-colors ${
              advOpen || advCount > 0
                ? 'border-[#1e242b] bg-[#1e242b] text-white dark:border-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300'
                : 'border-[#d7ddd0] bg-[#f7f9f5] text-[#1e242b] hover:bg-[#e2e7dc] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <SlidersHorizontal className="h-3 w-3" />
            Advanced
            {advCount > 0 && (
              <span className="rounded-full bg-[#c9f17e] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#1e242b] dark:bg-indigo-600 dark:text-white">
                {advCount}
              </span>
            )}
            {advOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Non-sticky collapsible Advanced Filters panel that scrolls normally with page content. */
export function AdvancedFilterPanel() {
  const {
    filters,
    setFilters,
    toggleFilterValue,
    availableFailedSubjects,
    availableGrades,
    filteredStudents,
  } = useFilters();
  const bind = (key: ArrayFilterKey) => (val: string) => toggleFilterValue(key, val);

  return (
    <div className="no-print border-b border-slate-200 bg-slate-50 px-4 py-3 lg:px-6 dark:border-slate-800 dark:bg-slate-900/60">
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-700 dark:bg-slate-900">
          {/* Global search */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Search (Name / Seat / SP ID)
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
                placeholder="e.g. 8293 or Patel..."
                className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          {/* SGPA Range */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              SGPA Range (Passed)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                step="0.1"
                min="0"
                max="10"
                placeholder="Min"
                value={filters.sgpaMin}
                onChange={(e) => setFilters((p) => ({ ...p, sgpaMin: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <span className="text-slate-400">–</span>
              <input
                type="number"
                step="0.1"
                min="0"
                max="10"
                placeholder="Max"
                value={filters.sgpaMax}
                onChange={(e) => setFilters((p) => ({ ...p, sgpaMax: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          {/* Percentage Range */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Percentage Range (%)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                step="1"
                min="0"
                max="100"
                placeholder="Min"
                value={filters.pctMin}
                onChange={(e) => setFilters((p) => ({ ...p, pctMin: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <span className="text-slate-400">–</span>
              <input
                type="number"
                step="1"
                min="0"
                max="100"
                placeholder="Max"
                value={filters.pctMax}
                onChange={(e) => setFilters((p) => ({ ...p, pctMax: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          {/* Grace & Ordinance */}
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Grace Marks
              </label>
              <select
                value={filters.graceFilter}
                onChange={(e) =>
                  setFilters((p) => ({
                    ...p,
                    graceFilter: e.target.value as 'all' | 'with' | 'without',
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="all">All</option>
                <option value="with">Has Grace</option>
                <option value="without">No Grace</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Ordinance
              </label>
              <select
                value={filters.ordinanceFilter}
                onChange={(e) =>
                  setFilters((p) => ({
                    ...p,
                    ordinanceFilter: e.target.value as 'all' | 'with' | 'without',
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="all">All</option>
                <option value="with">With Ord.</option>
                <option value="without">No Ord.</option>
              </select>
            </div>
          </div>

          {/* Backlog Count multi-select */}
          <div className="space-y-1.5 sm:col-span-2">
            <ChipGroup
              label="Backlog Count"
              options={['0', '1', '2', '3+']}
              selected={filters.backlogCounts}
              onToggle={bind('backlogCounts')}
            />
          </div>

          {/* Grade Filter (with subject selector) */}
          <div className="space-y-1.5 sm:col-span-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Grade in:
              </span>
              <select
                value={filters.gradeSubject}
                onChange={(e) => setFilters((p) => ({ ...p, gradeSubject: e.target.value }))}
                className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="ANY">Any Subject</option>
                {getDatasetSubjectCodes(filteredStudents).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              {availableGrades.map((g) => {
                const active = filters.gradeFilter.includes(g);
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => toggleFilterValue('gradeFilter', g)}
                    aria-pressed={active}
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {g}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Failed Subjects multi-select */}
          {availableFailedSubjects.length > 0 && (
            <div className="sm:col-span-2 lg:col-span-4">
              <ChipGroup
                label="Failed Subject"
                options={availableFailedSubjects}
                selected={filters.failedSubjects}
                onToggle={bind('failedSubjects')}
              />
            </div>
          )}
      </div>
    </div>
  );
}
