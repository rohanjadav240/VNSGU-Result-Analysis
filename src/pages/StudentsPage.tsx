import { useMemo, useState } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table';
import {
  Search,
  Columns3,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
} from 'lucide-react';
import { ALL_KNOWN_SUBJECT_CODES, getDatasetSubjectCodes, type StudentRecord, type SubjectCode } from '../types/student';
import { formatNumber, formatPercent } from '../lib/analytics/stats';
import {
  getBacklogCount,
  getExternalPct,
  getInternalPct,
  getPerformanceTier,
  getPrevSemAvgSgpa,
  getSgpaDelta,
  hasGraceMarks,
} from '../lib/analytics/derivedColumns';
import { useFilters } from '../context/FilterContext';
import { Button, Card, EmptyState, GroupBadge, ResultBadge } from '../components/ui';
import type { AppPage } from '../types/filters';
import { exportStudentsExcel } from '../lib/exports/excelExport';
import { exportStudentsPdf } from '../lib/exports/pdfExport';
import {
  ExportColumnPickerModal,
  type ExportColumnDef,
} from '../components/exports/ExportColumnPickerModal';

function buildColumns(
  overallRankMap: Map<string, number>,
  onSelectStudent: (seatNo: string) => void,
  hasSem6: boolean,
  activeCodes: SubjectCode[],
  thPrMap: Partial<Record<SubjectCode, boolean>>,
): ColumnDef<StudentRecord>[] {
  const cols: ColumnDef<StudentRecord>[] = [
    {
      id: 'rank',
      header: 'Rank',
      accessorFn: (row) => overallRankMap.get(row.seatNo) ?? 999999,
      cell: ({ row }) => {
        const r = overallRankMap.get(row.original.seatNo);
        return <span className="font-semibold tabular-nums">{r ? `#${r}` : '—'}</span>;
      },
      size: 64,
    },
    {
      id: 'seatNo',
      header: 'Seat No',
      accessorKey: 'seatNo',
      cell: ({ getValue }) => <span className="font-mono text-xs">{String(getValue())}</span>,
      size: 86,
    },
    {
      id: 'spId',
      header: 'SP ID',
      accessorKey: 'spId',
      cell: ({ getValue }) => (
        <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
          {String(getValue())}
        </span>
      ),
      size: 112,
    },
    {
      id: 'name',
      header: 'Student Name',
      accessorKey: 'name',
      cell: ({ row }) => (
        <button
          onClick={() => onSelectStudent(row.original.seatNo)}
          className="max-w-[230px] truncate text-left font-medium text-blue-700 hover:underline dark:text-blue-400"
          title={row.original.name}
        >
          {row.original.name}
        </button>
      ),
      size: 230,
    },
    { id: 'gender', header: 'Gender', accessorKey: 'gender', size: 80 },
    {
      id: 'group',
      header: 'Group',
      accessorKey: 'group',
      cell: ({ getValue }) => <GroupBadge group={String(getValue())} />,
      size: 115,
    },
    { id: 'batch', header: 'Batch', accessorKey: 'batch', size: 90 },
    { id: 'examType', header: 'Exam Type', accessorKey: 'examType', size: 90 },
    {
      id: 'result',
      header: 'Result',
      accessorKey: 'result',
      cell: ({ getValue }) => <ResultBadge result={String(getValue())} />,
      size: 100,
    },
    {
      id: 'sgpa',
      header: 'SGPA',
      accessorFn: (row) => row.sgpaNum ?? -1,
      cell: ({ row }) => (
        <span
          className={`font-semibold tabular-nums ${
            row.original.sgpaNum !== null
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-red-600 dark:text-red-400'
          }`}
        >
          {row.original.sgpaRaw || '—'}
        </span>
      ),
      size: 74,
    },
    { id: 'ordinance', header: 'Ordinance', accessorKey: 'ordinance', size: 84 },
    {
      id: 'extTotal',
      header: 'Ext (275)',
      accessorFn: (row) => row.externalTotal.num ?? -1,
      cell: ({ row }) => <span className="tabular-nums">{row.original.externalTotal.raw || '—'}</span>,
      size: 86,
    },
    {
      id: 'intTotal',
      header: 'Int (275)',
      accessorFn: (row) => row.internalTotal.num ?? -1,
      cell: ({ row }) => <span className="tabular-nums">{row.original.internalTotal.raw || '—'}</span>,
      size: 86,
    },
    {
      id: 'examTotal',
      header: 'Total (550)',
      accessorFn: (row) => row.examTotal.num ?? -1,
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums">{row.original.examTotal.raw || '—'}</span>
      ),
      size: 92,
    },
    {
      id: 'percentage',
      header: '%',
      accessorFn: (row) => row.percentage ?? -1,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatPercent(row.original.percentage)}</span>
      ),
      size: 80,
    },
    {
      id: 'extPct',
      header: 'Ext %',
      accessorFn: (row) => getExternalPct(row) ?? -1,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatPercent(getExternalPct(row.original), 1)}</span>
      ),
      size: 74,
    },
    {
      id: 'intPct',
      header: 'Int %',
      accessorFn: (row) => getInternalPct(row) ?? -1,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatPercent(getInternalPct(row.original), 1)}</span>
      ),
      size: 74,
    },
    {
      id: 'perfTier',
      header: 'Class / Tier',
      accessorFn: (row) => getPerformanceTier(row),
      cell: ({ getValue }) => {
        const val = String(getValue());
        const cls =
          val === 'Distinction'
            ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
            : val === 'First Class'
              ? 'text-blue-700 dark:text-blue-400 font-medium'
              : val === 'FAIL'
                ? 'text-red-600 dark:text-red-400 font-semibold'
                : 'text-slate-600 dark:text-slate-300';
        return <span className={cls}>{val || '—'}</span>;
      },
      size: 105,
    },
    {
      id: 'backlogCount',
      header: 'Backlogs',
      accessorFn: (row) => getBacklogCount(row),
      cell: ({ getValue }) => {
        const n = Number(getValue());
        return (
          <span className={n > 0 ? 'font-semibold text-red-600 tabular-nums dark:text-red-400' : 'tabular-nums text-slate-400'}>
            {n}
          </span>
        );
      },
      size: 78,
    },
    {
      id: 'prevSemAvg',
      header: 'Prev Sem Avg',
      accessorFn: (row) => getPrevSemAvgSgpa(row) ?? -1,
      cell: ({ row }) => {
        const v = getPrevSemAvgSgpa(row.original);
        return <span className="tabular-nums">{v !== null ? v.toFixed(2) : '—'}</span>;
      },
      size: 102,
    },
    {
      id: 'sgpaDelta',
      header: 'SGPA Δ',
      accessorFn: (row) => getSgpaDelta(row) ?? -999,
      cell: ({ row }) => {
        const d = getSgpaDelta(row.original);
        if (d === null) return <span className="text-slate-400">—</span>;
        return (
          <span
            className={`font-semibold tabular-nums ${
              d > 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : d < 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-slate-500'
            }`}
          >
            {d > 0 ? '+' : ''}
            {d.toFixed(2)}
          </span>
        );
      },
      size: 78,
    },
    {
      id: 'hasGrace',
      header: 'Grace?',
      accessorFn: (row) => (hasGraceMarks(row) ? 'Yes' : 'No'),
      cell: ({ getValue }) => {
        const yes = String(getValue()) === 'Yes';
        return (
          <span className={yes ? 'font-semibold text-amber-600 dark:text-amber-400' : 'text-slate-400'}>
            {yes ? 'Yes' : 'No'}
          </span>
        );
      },
      size: 70,
    },
  ];

  // Subject columns (Ext/Int/Total/Grade/GP/Status + TH/PR)
  for (const code of activeCodes) {
    const isThPr = thPrMap[code] ?? false;
    if (isThPr) {
      cols.push(
        {
          id: `${code}_extTh`,
          header: `${code} Ext TH`,
          accessorFn: (r) => r.subjects[code]?.extTh?.num ?? -1,
          cell: ({ row }) => row.original.subjects[code]?.extTh?.raw || '—',
          size: 82,
        },
        {
          id: `${code}_extPr`,
          header: `${code} Ext PR`,
          accessorFn: (r) => r.subjects[code]?.extPr?.num ?? -1,
          cell: ({ row }) => row.original.subjects[code]?.extPr?.raw || '—',
          size: 82,
        },
      );
    }
    cols.push({
      id: `${code}_ext`,
      header: `${code} Ext`,
      accessorFn: (r) => r.subjects[code]?.ext.num ?? -1,
      cell: ({ row }) => row.original.subjects[code]?.ext.raw || '—',
      size: 72,
    });
    if (isThPr) {
      cols.push(
        {
          id: `${code}_intTh`,
          header: `${code} Int TH`,
          accessorFn: (r) => r.subjects[code]?.intTh?.num ?? -1,
          cell: ({ row }) => row.original.subjects[code]?.intTh?.raw || '—',
          size: 82,
        },
        {
          id: `${code}_intPr`,
          header: `${code} Int PR`,
          accessorFn: (r) => r.subjects[code]?.intPr?.num ?? -1,
          cell: ({ row }) => row.original.subjects[code]?.intPr?.raw || '—',
          size: 82,
        },
      );
    }
    cols.push(
      {
        id: `${code}_int`,
        header: `${code} Int`,
        accessorFn: (r) => r.subjects[code]?.int.num ?? -1,
        cell: ({ row }) => row.original.subjects[code]?.int.raw || '—',
        size: 72,
      },
      {
        id: `${code}_total`,
        header: `${code} Total`,
        accessorFn: (r) => r.subjects[code]?.total.num ?? -1,
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums">
            {row.original.subjects[code]?.total.raw || '—'}
          </span>
        ),
        size: 78,
      },
      {
        id: `${code}_pct`,
        header: `${code} %`,
        accessorFn: (r) => r.subjects[code]?.percentage ?? -1,
        cell: ({ row }) => (
          <span className="tabular-nums">
            {formatPercent(row.original.subjects[code]?.percentage ?? null, 1)}
          </span>
        ),
        size: 74,
      },
      {
        id: `${code}_grade`,
        header: `${code} Grade`,
        accessorFn: (r) => r.subjects[code]?.grade ?? '',
        size: 74,
      },
      {
        id: `${code}_gp`,
        header: `${code} GP`,
        accessorFn: (r) => r.subjects[code]?.gp.num ?? -1,
        cell: ({ row }) => row.original.subjects[code]?.gp.raw || '—',
        size: 66,
      },
      {
        id: `${code}_status`,
        header: `${code} Status`,
        accessorFn: (r) => r.subjects[code]?.status ?? '',
        cell: ({ row }) => {
          const st = row.original.subjects[code]?.status ?? '';
          const isFail = st.toUpperCase() === 'FAIL';
          return (
            <span className={isFail ? 'font-semibold text-red-600 dark:text-red-400' : ''}>
              {st || '—'}
            </span>
          );
        },
        size: 78,
      },
    );
  }

  // Semester history
  const maxSem = hasSem6 ? 6 : 5;
  for (let s = 1; s <= maxSem; s++) {
    cols.push(
      {
        id: `sem${s}_seat`,
        header: `Sem ${s} Seat`,
        accessorFn: (r) => r.semesters.find((x) => x.semester === s)?.seatNo ?? '',
        size: 84,
      },
      {
        id: `sem${s}_sgpa`,
        header: `Sem ${s} SGPA`,
        accessorFn: (r) => r.semesters.find((x) => x.semester === s)?.sgpaNum ?? -1,
        cell: ({ row }) => row.original.semesters.find((x) => x.semester === s)?.sgpaRaw || '—',
        size: 86,
      },
    );
  }

  cols.push(
    {
      id: 'failedSubjects',
      header: 'Failed Subjects',
      accessorKey: 'failedSubjectsRaw',
      cell: ({ getValue }) => (
        <span className="max-w-[200px] truncate text-xs text-red-600 dark:text-red-400" title={String(getValue())}>
          {String(getValue()) || '—'}
        </span>
      ),
      size: 180,
    },
    { id: 'graceMarks', header: 'Grace Marks', accessorKey: 'graceMarks', size: 120 },
  );

  return cols;
}

const DEFAULT_HIDDEN_COLUMNS: VisibilityState = {
  examType: false,
  ordinance: false,
  extPct: false,
  intPct: false,
  prevSemAvg: false,
  hasGrace: false,
  ...Object.fromEntries(
    ALL_KNOWN_SUBJECT_CODES.flatMap((code) => [
      [`${code}_extTh`, false],
      [`${code}_extPr`, false],
      [`${code}_ext`, false],
      [`${code}_intTh`, false],
      [`${code}_intPr`, false],
      [`${code}_int`, false],
      [`${code}_pct`, false],
      [`${code}_gp`, false],
      [`${code}_status`, false],
    ]),
  ),
  sem1_seat: false,
  sem2_seat: false,
  sem3_seat: false,
  sem4_seat: false,
  sem5_seat: false,
  sem6_seat: false,
  sem1_sgpa: false,
  sem2_sgpa: false,
  sem3_sgpa: false,
  sem4_sgpa: false,
};

export function StudentsPage({
  onNavigate,
  onSelectStudent,
}: {
  onNavigate: (page: AppPage) => void;
  onSelectStudent: (seatNo: string) => void;
}) {
  const { filteredStudents, overallRankMap, filters, pageState, updatePageState } = useFilters();
  const search = pageState.studentsSearch;
  const minSgpa = pageState.studentsMinSgpa;
  const maxSgpa = pageState.studentsMaxSgpa;
  const failedSubjectFilter = pageState.studentsFailedSubject;
  const setSearch = (v: string) => updatePageState({ studentsSearch: v });
  const setMinSgpa = (v: string) => updatePageState({ studentsMinSgpa: v });
  const setMaxSgpa = (v: string) => updatePageState({ studentsMaxSgpa: v });
  const setFailedSubjectFilter = (v: string) => updatePageState({ studentsFailedSubject: v });
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(DEFAULT_HIDDEN_COLUMNS);
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<'xlsx' | 'pdf' | null>(null);

  const hasSem6 = filteredStudents.some((s) => s.semesters.length >= 6);

  const failedSubjectOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of filteredStudents) {
      for (const fs of s.failedSubjects) set.add(fs);
    }
    return Array.from(set).sort();
  }, [filteredStudents]);

  const tableData = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minVal = minSgpa !== '' ? Number(minSgpa) : null;
    const maxVal = maxSgpa !== '' ? Number(maxSgpa) : null;

    return filteredStudents.filter((s) => {
      if (q) {
        const hit =
          s.name.toLowerCase().includes(q) ||
          s.seatNo.toLowerCase().includes(q) ||
          s.spId.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (minVal !== null && Number.isFinite(minVal)) {
        if (s.sgpaNum === null || s.sgpaNum < minVal) return false;
      }
      if (maxVal !== null && Number.isFinite(maxVal)) {
        if (s.sgpaNum === null || s.sgpaNum > maxVal) return false;
      }
      if (failedSubjectFilter) {
        if (!s.failedSubjects.includes(failedSubjectFilter)) return false;
      }
      return true;
    });
  }, [filteredStudents, search, minSgpa, maxSgpa, failedSubjectFilter]);

  const activeCodes = useMemo(() => getDatasetSubjectCodes(filteredStudents), [filteredStudents]);
  const thPrMap = useMemo(() => {
    const map: Partial<Record<SubjectCode, boolean>> = {};
    const sample = filteredStudents[0];
    if (sample) {
      for (const code of activeCodes) {
        map[code] = Boolean(sample.subjects[code]?.hasTheoryPractical);
      }
    }
    return map;
  }, [filteredStudents, activeCodes]);

  const columns = useMemo(
    () =>
      buildColumns(
        overallRankMap,
        (seatNo) => {
          onSelectStudent(seatNo);
          onNavigate('profile');
        },
        hasSem6,
        activeCodes,
        thPrMap,
      ),
    [overallRankMap, onSelectStudent, onNavigate, hasSem6, activeCodes, thPrMap],
  );

  const table = useReactTable({
    data: tableData,
    columns,
    state: { sorting, columnVisibility },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 25 } },
  });

  if (filteredStudents.length === 0) {
    return (
      <EmptyState
        title="No students available"
        description="Upload a result file or clear active global filters to browse student records."
        onUploadClick={() => onNavigate('upload')}
      />
    );
  }

  const getExportVisibleIds = () =>
    table.getVisibleLeafColumns().map((c) => c.id);

  const getSortedRowsForExport = () =>
    table.getSortedRowModel().rows.map((r) => r.original);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <Card className="relative z-30 p-3 sm:p-3.5">
        <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#5c6670] dark:text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, seat no, SP ID..."
                className="h-9 w-full rounded-xl border border-[#dfe5d9] bg-white/85 pl-8 pr-3 text-xs font-medium text-[#1e242b] outline-none transition-colors focus:border-[#5880da] focus:ring-2 focus:ring-[#5880da]/20 dark:border-white/10 dark:bg-slate-800/70 dark:text-slate-100"
              />
            </div>

            {/* Unified SGPA Range Capsule */}
            <div className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#dfe5d9] bg-white/85 px-2.5 text-xs dark:border-white/10 dark:bg-slate-800/70">
              <span className="text-[10px] font-bold uppercase tracking-wide text-[#5c6670] dark:text-slate-400">
                SGPA
              </span>
              <input
                type="number"
                step="0.1"
                min="0"
                max="10"
                placeholder="Min"
                value={minSgpa}
                onChange={(e) => setMinSgpa(e.target.value)}
                className="w-12 bg-transparent text-center text-xs font-semibold text-[#1e242b] outline-none placeholder:font-normal placeholder:text-slate-400 dark:text-slate-100"
              />
              <span className="text-slate-300 dark:text-slate-600">–</span>
              <input
                type="number"
                step="0.1"
                min="0"
                max="10"
                placeholder="Max"
                value={maxSgpa}
                onChange={(e) => setMaxSgpa(e.target.value)}
                className="w-12 bg-transparent text-center text-xs font-semibold text-[#1e242b] outline-none placeholder:font-normal placeholder:text-slate-400 dark:text-slate-100"
              />
            </div>

            {/* Quick SGPA / Table Sort Dropdown */}
            <select
              aria-label="Sort students"
              value={
                sorting.length === 0
                  ? ''
                  : `${sorting[0].id}:${sorting[0].desc ? 'desc' : 'asc'}`
              }
              onChange={(e) => {
                const v = e.target.value;
                if (!v) setSorting([]);
                else {
                  const [id, dir] = v.split(':');
                  setSorting([{ id, desc: dir === 'desc' }]);
                }
              }}
              className="h-9 rounded-xl border border-[#dfe5d9] bg-white/85 px-2.5 text-xs font-medium text-[#1e242b] outline-none transition-colors focus:border-[#5880da] dark:border-white/10 dark:bg-slate-800/70 dark:text-slate-100"
            >
              <option value="">Sort: Default</option>
              <option value="sgpa:desc">SGPA: High → Low</option>
              <option value="sgpa:asc">SGPA: Low → High</option>
              <option value="examTotal:desc">Total: High → Low</option>
              <option value="name:asc">Name: A → Z</option>
            </select>

            <select
              value={failedSubjectFilter}
              onChange={(e) => setFailedSubjectFilter(e.target.value)}
              aria-label="Filter by failed subject"
              className="h-9 w-full rounded-xl border border-[#dfe5d9] bg-white/85 px-2.5 text-xs font-medium text-[#1e242b] outline-none transition-colors focus:border-[#5880da] sm:w-auto dark:border-white/10 dark:bg-slate-800/70 dark:text-slate-100"
            >
              <option value="">All Failed Subjects</option>
              {failedSubjectOptions.map((fs) => (
                <option key={fs} value={fs}>
                  Failed: {fs}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <div className="relative">
              <Button size="sm" className="h-9" onClick={() => setColMenuOpen((o) => !o)}>
                <Columns3 className="h-3.5 w-3.5" />
                Columns ({table.getVisibleLeafColumns().length}/{columns.length})
              </Button>
              {colMenuOpen && (
                <div className="fixed left-3 right-3 top-28 z-50 max-h-[60vh] overflow-y-auto rounded-2xl border border-white/80 bg-[#f7f9f5]/95 p-3 shadow-2xl backdrop-blur-xl sm:absolute sm:left-auto sm:right-0 sm:top-10 sm:max-h-80 sm:w-64 dark:border-white/15 dark:bg-slate-900/95">
                  <div className="mb-2 flex items-center justify-between border-b border-slate-200 pb-2 text-xs font-semibold dark:border-slate-700">
                    <span>Show / Hide Columns</span>
                    <button
                      className="text-blue-600 hover:underline dark:text-blue-400"
                      onClick={() => table.toggleAllColumnsVisible(true)}
                    >
                      Show All
                    </button>
                  </div>
                  <div className="space-y-1">
                    {table.getAllLeafColumns().map((col) => (
                      <label
                        key={col.id}
                        className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <input
                          type="checkbox"
                          checked={col.getIsVisible()}
                          onChange={col.getToggleVisibilityHandler()}
                          className="rounded border-slate-300"
                        />
                        <span className="truncate">{String(col.columnDef.header)}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <Button
              size="sm"
              className="h-9"
              onClick={() => setExportFormat('xlsx')}
            >
              <Download className="h-3.5 w-3.5" />
              Excel
            </Button>

            <Button
              size="sm"
              variant="primary"
              className="h-9"
              onClick={() => setExportFormat('pdf')}
            >
              <FileText className="h-3.5 w-3.5" />
              PDF
            </Button>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[#e6ebe0] pt-2.5 text-[11px] text-[#5c6670] dark:border-white/10 dark:text-slate-400">
          <span className="inline-flex items-center rounded-full bg-[#eaeee6] px-2.5 py-0.5 font-semibold text-[#1e242b] dark:bg-white/10 dark:text-slate-200">
            {tableData.length} / {filteredStudents.length} records
          </span>
          {tableData.length > 0 && (
            <>
              <span className="inline-flex items-center rounded-full bg-[#bcdbfa]/50 px-2.5 py-0.5 font-semibold text-[#1e242b] dark:bg-sky-500/15 dark:text-sky-200">
                Avg %: {formatPercent(tableData.filter((s) => s.percentage !== null).reduce((a, b) => a + (b.percentage ?? 0), 0) / Math.max(1, tableData.filter((s) => s.percentage !== null).length))}
              </span>
              <span className="inline-flex items-center rounded-full bg-[#c9f17e]/60 px-2.5 py-0.5 font-semibold text-[#1e242b] dark:bg-emerald-500/15 dark:text-emerald-200">
                Avg SGPA: {formatNumber(tableData.filter((s) => s.sgpaNum !== null).reduce((a, b) => a + (b.sgpaNum ?? 0), 0) / Math.max(1, tableData.filter((s) => s.sgpaNum !== null).length))}
              </span>
            </>
          )}
          <span className="text-[11px] opacity-80">· Click a student name for full report card.</span>
          {(search || minSgpa || maxSgpa || failedSubjectFilter || sorting.length > 0) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setMinSgpa('');
                setMaxSgpa('');
                setFailedSubjectFilter('');
                setSorting([]);
              }}
              className="ml-auto font-semibold text-red-600 hover:underline dark:text-rose-400"
            >
              Clear local filters
            </button>
          )}
        </div>
      </Card>

      {/* Scrollable table with sticky header and sticky Name column */}
      <Card className="overflow-hidden">
        <div className="max-h-[65vh] overflow-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-20 bg-slate-100 text-[11px] uppercase tracking-wide text-slate-600 shadow-xs dark:bg-slate-800 dark:text-slate-300">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((header) => {
                    const isStickyName = header.column.id === 'name';
                    return (
                      <th
                        key={header.id}
                        style={{ minWidth: header.column.getSize() }}
                        onClick={header.column.getToggleSortingHandler()}
                        className={`cursor-pointer select-none whitespace-nowrap border-b border-slate-200 px-3 py-2.5 font-semibold hover:bg-slate-200/70 dark:border-slate-700 dark:hover:bg-slate-700/70 ${
                          isStickyName
                            ? 'sticky left-0 z-30 bg-slate-100 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.1)] dark:bg-slate-800'
                            : ''
                        }`}
                      >
                        <div className="inline-flex items-center gap-1">
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          <ArrowUpDown className="h-3 w-3 opacity-50" />
                        </div>
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  className="bg-white hover:bg-blue-50/40 dark:bg-slate-900 dark:hover:bg-slate-800/60"
                >
                  {row.getVisibleCells().map((cell) => {
                    const isStickyName = cell.column.id === 'name';
                    return (
                      <td
                        key={cell.id}
                        className={`whitespace-nowrap px-3 py-2 ${
                          isStickyName
                            ? 'sticky left-0 z-10 bg-inherit shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]'
                            : ''
                        }`}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs dark:border-slate-700">
          <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
            <span>Rows per page:</span>
            <select
              value={table.getState().pagination.pageSize}
              onChange={(e) => table.setPageSize(Number(e.target.value))}
              className="rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
            >
              {[15, 25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
            <span>
              Page <strong>{table.getState().pagination.pageIndex + 1}</strong> of{' '}
              <strong>{Math.max(1, table.getPageCount())}</strong>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </Button>
            <Button
              size="sm"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      <ExportColumnPickerModal
        open={exportFormat !== null}
        format={exportFormat ?? 'xlsx'}
        title={`Students Export (${tableData.length} rows)`}
        columns={table.getAllLeafColumns().map((c): ExportColumnDef => {
          const id = c.id;
          let group = 'Student Details';
          if (/^(MJ|MN|AEC|SEC|VAC)/.test(id)) group = 'Subjects';
          else if (/^sem\d+/i.test(id)) group = 'Semester History';
          else if (['extTotal', 'intTotal', 'examTotal', 'percentage', 'extPct', 'intPct', 'sgpa', 'prevSemAvg', 'sgpaDelta', 'tier'].includes(id)) group = 'Scores & Progress';
          else if (['failedSubjects', 'backlogCount', 'graceMarks', 'hasGrace', 'ordinance'].includes(id)) group = 'Risk & Grace';
          return { id, label: String(c.columnDef.header), group };
        })}
        defaultColumnIds={getExportVisibleIds()}
        onClose={() => setExportFormat(null)}
        onConfirm={(selectedIds) => {
          const extraFilterNote = [
            search ? `Search: "${search}"` : '',
            minSgpa || maxSgpa ? `SGPA: ${minSgpa || '0'}–${maxSgpa || '10'}` : '',
            failedSubjectFilter ? `Failed: ${failedSubjectFilter}` : '',
          ]
            .filter(Boolean)
            .join(', ');
          if (exportFormat === 'xlsx') {
            exportStudentsExcel(getSortedRowsForExport(), {
              filters,
              visibleColumnIds: selectedIds,
              rankMap: overallRankMap,
              extraFilterNote,
            });
          } else if (exportFormat === 'pdf') {
            exportStudentsPdf(getSortedRowsForExport(), {
              filters,
              visibleColumnIds: selectedIds,
              rankMap: overallRankMap,
              extraFilterNote,
            });
          }
        }}
      />
    </div>
  );
}
