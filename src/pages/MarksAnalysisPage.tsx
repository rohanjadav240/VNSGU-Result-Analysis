import { useMemo, useState } from 'react';
import {
  Award,
  TrendingUp,
  TrendingDown,
  Scale,
  Search,
  Sparkles,
  Download,
  FileText,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useFilters } from '../context/FilterContext';
import { getDatasetSubjectCodes, type StudentRecord } from '../types/student';
import { formatNumber, formatPercent, mean } from '../lib/analytics/stats';
import { Card, EmptyState, GroupBadge, ResultBadge } from '../components/ui';
import {
  ExportColumnPickerModal,
  type ExportColumnDef,
} from '../components/exports/ExportColumnPickerModal';
import type { AppPage, DrilldownState } from '../types/filters';

type MarksSortKey =
  | 'total_desc'
  | 'total_asc'
  | 'ext_desc'
  | 'int_desc'
  | 'gap_ext'
  | 'gap_int'
  | 'pct_desc'
  | 'sgpa_desc';

interface SubjectHighlight {
  code: string;
  name: string;
  marks: string;
  maxMarks: number;
  pct: number;
}

interface EnrichedMarkRow {
  student: StudentRecord;
  ext: number | null;
  int: number | null;
  total: number | null;
  pct: number | null;
  extPct: number | null;
  intPct: number | null;
  gap: number | null; // ext - int
  balance: 'Exam Strong' | 'Coursework Strong' | 'Balanced' | '—';
  bestSubject: string;
  weakSubject: string;
  bestInfo: SubjectHighlight | null;
  weakInfo: SubjectHighlight | null;
}

const MARKS_EXPORT_COLS: ExportColumnDef[] = [
  { id: 'seatNo', label: 'Seat No', group: 'Student' },
  { id: 'spId', label: 'SP ID', group: 'Student' },
  { id: 'name', label: 'Student Name', group: 'Student' },
  { id: 'group', label: 'Group', group: 'Student' },
  { id: 'gender', label: 'Gender', group: 'Student' },
  { id: 'result', label: 'Result', group: 'Student' },
  { id: 'sgpa', label: 'SGPA', group: 'Marks Breakdown' },
  { id: 'ext', label: 'Ext Total', group: 'Marks Breakdown' },
  { id: 'extPct', label: 'Ext %', group: 'Marks Breakdown' },
  { id: 'int', label: 'Int Total', group: 'Marks Breakdown' },
  { id: 'intPct', label: 'Int %', group: 'Marks Breakdown' },
  { id: 'gap', label: 'Ext - Int', group: 'Marks Breakdown' },
  { id: 'total', label: 'Grand Total', group: 'Marks Breakdown' },
  { id: 'pct', label: 'Overall %', group: 'Marks Breakdown' },
  { id: 'balance', label: 'Strength Profile', group: 'Analysis' },
  { id: 'bestSubject', label: 'Best Subject', group: 'Analysis' },
  { id: 'weakSubject', label: 'Weakest Subject', group: 'Analysis' },
];

const DEFAULT_MARKS_EXPORT_IDS = [
  'seatNo', 'name', 'group', 'ext', 'int', 'gap', 'total', 'pct', 'sgpa', 'balance', 'result',
];

function getExportCell(r: EnrichedMarkRow, id: string): string {
  switch (id) {
    case 'seatNo': return r.student.seatNo;
    case 'spId': return r.student.spId;
    case 'name': return r.student.name;
    case 'group': return r.student.group;
    case 'gender': return r.student.gender;
    case 'result': return r.student.result;
    case 'sgpa': return r.student.sgpaRaw || '';
    case 'ext': return r.ext !== null ? String(r.ext) : '';
    case 'extPct': return r.extPct !== null ? `${r.extPct.toFixed(1)}%` : '';
    case 'int': return r.int !== null ? String(r.int) : '';
    case 'intPct': return r.intPct !== null ? `${r.intPct.toFixed(1)}%` : '';
    case 'gap': return r.gap !== null ? (r.gap >= 0 ? `+${r.gap}` : String(r.gap)) : '';
    case 'total': return r.total !== null ? String(r.total) : '';
    case 'pct': return r.pct !== null ? `${r.pct.toFixed(2)}%` : '';
    case 'balance': return r.balance;
    case 'bestSubject': return r.bestSubject;
    case 'weakSubject': return r.weakSubject;
    default: return '';
  }
}

function escapeCsv(v: string): string {
  if (v.includes(',') || v.includes('"') || v.includes('\n')) {
    return `"${v.replace(/"/g, '""')}"`;
  }
  return v;
}

export function MarksAnalysisPage({
  onNavigate,
  onSelectStudent,
  onOpenDrilldown,
}: {
  onNavigate: (page: AppPage) => void;
  onSelectStudent: (seatNo: string) => void;
  onOpenDrilldown: (drilldown: DrilldownState) => void;
}) {
  const { filteredStudents, pageState, updatePageState } = useFilters();
  const search = pageState.marksSearch;
  const sortBy = pageState.marksSortBy;
  const balanceFilter = pageState.marksBalanceFilter;
  const setSearch = (v: string) => updatePageState({ marksSearch: v });
  const setSortBy = (v: MarksSortKey) => updatePageState({ marksSortBy: v });
  const setBalanceFilter = (
    updater:
      | 'all'
      | 'Exam Strong'
      | 'Coursework Strong'
      | 'Balanced'
      | ((prev: 'all' | 'Exam Strong' | 'Coursework Strong' | 'Balanced') => 'all' | 'Exam Strong' | 'Coursework Strong' | 'Balanced'),
  ) => {
    const next = typeof updater === 'function' ? updater(balanceFilter) : updater;
    updatePageState({ marksBalanceFilter: next });
  };
  const [openBestWeakSeat, setOpenBestWeakSeat] = useState<string | null>(null);
  const [exportFormat, setExportFormat] = useState<'csv' | 'pdf' | null>(null);

  const enriched = useMemo<EnrichedMarkRow[]>(() => {
    return filteredStudents.map((s) => {
      const ext = s.externalTotal.num;
      const int = s.internalTotal.num;
      const total = s.examTotal.num;
      const pct = s.percentage;
      const extPct = ext !== null ? (ext / 275) * 100 : null;
      const intPct = int !== null ? (int / 275) * 100 : null;
      const gap = ext !== null && int !== null ? ext - int : null;

      let balance: EnrichedMarkRow['balance'] = '—';
      if (gap !== null) {
        if (gap > 5) balance = 'Exam Strong';
        else if (gap < -5) balance = 'Coursework Strong';
        else balance = 'Balanced';
      }

      const codes = getDatasetSubjectCodes([s]);
      const scored = codes
        .map((c) => {
          const sub = s.subjects[c];
          if (!sub || sub.percentage === null) return null;
          return {
            code: c,
            name: sub.name,
            marks: sub.total.raw || '—',
            maxMarks: sub.maxMarks,
            pct: sub.percentage,
          };
        })
        .filter((x): x is SubjectHighlight & { code: (typeof codes)[number] } => x !== null)
        .sort((a, b) => b.pct - a.pct);

      const bestInfo = scored[0] ?? null;
      const weakInfo = scored.length > 0 ? scored[scored.length - 1] : null;
      const bestSubject = bestInfo ? `${bestInfo.code} (${bestInfo.pct.toFixed(0)}%)` : '—';
      const weakSubject = weakInfo ? `${weakInfo.code} (${weakInfo.pct.toFixed(0)}%)` : '—';

      return { student: s, ext, int, total, pct, extPct, intPct, gap, balance, bestSubject, weakSubject, bestInfo, weakInfo };
    });
  }, [filteredStudents]);

  const stats = useMemo(() => {
    const withTotal = enriched.filter((r) => r.total !== null);
    const withExt = enriched.filter((r) => r.ext !== null);
    const withInt = enriched.filter((r) => r.int !== null);
    const passedTotal = enriched.filter((r) => r.student.result === 'PASS' && r.total !== null);

    const topTotal = [...withTotal].sort((a, b) => (b.total ?? -1) - (a.total ?? -1))[0] ?? null;
    const lowPassed = [...passedTotal].sort((a, b) => (a.total ?? 999) - (b.total ?? 999))[0] ?? null;
    const topExt = [...withExt].sort((a, b) => (b.ext ?? -1) - (a.ext ?? -1))[0] ?? null;
    const topInt = [...withInt].sort((a, b) => (b.int ?? -1) - (a.int ?? -1))[0] ?? null;

    const avgExt = mean(withExt.map((r) => r.ext!));
    const avgInt = mean(withInt.map((r) => r.int!));
    const avgTotal = mean(withTotal.map((r) => r.total!));

    const examStrong = enriched.filter((r) => r.balance === 'Exam Strong');
    const courseworkStrong = enriched.filter((r) => r.balance === 'Coursework Strong');
    const balanced = enriched.filter((r) => r.balance === 'Balanced');

    // Distinction (75%+ overall percentage)
    const distinction = enriched.filter((r) => r.pct !== null && r.pct >= 75);

    const bands = [
      { label: '90%+', min: 90, max: 101, color: 'bg-[#b6e865] dark:bg-emerald-400' },
      { label: '80–89%', min: 80, max: 90, color: 'bg-[#5880da] dark:bg-sky-400' },
      { label: '70–79%', min: 70, max: 80, color: 'bg-[#7b9de6] dark:bg-indigo-400' },
      { label: '60–69%', min: 60, max: 70, color: 'bg-[#bcdbfa] dark:bg-cyan-400' },
      { label: '50–59%', min: 50, max: 60, color: 'bg-[#f5d64e] dark:bg-amber-400' },
      { label: '40–49%', min: 40, max: 50, color: 'bg-[#f29f4b] dark:bg-orange-400' },
      { label: '<40%', min: 0, max: 40, color: 'bg-[#ec6b68] dark:bg-rose-400' },
    ].map((b) => {
      const seats = enriched
        .filter((r) => r.pct !== null && r.pct >= b.min && r.pct < b.max)
        .map((r) => r.student.seatNo);
      return { ...b, seats, count: seats.length };
    });

    return {
      topTotal,
      lowPassed,
      topExt,
      topInt,
      avgExt,
      avgInt,
      avgTotal,
      examStrong,
      courseworkStrong,
      balanced,
      distinction,
      bands,
    };
  }, [enriched]);

  const displayed = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = enriched.filter((r) => {
      if (balanceFilter !== 'all' && r.balance !== balanceFilter) return false;
      if (!q) return true;
      return (
        r.student.name.toLowerCase().includes(q) ||
        r.student.seatNo.toLowerCase().includes(q) ||
        r.student.spId.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'total_asc': return (a.total ?? 9999) - (b.total ?? 9999);
        case 'ext_desc': return (b.ext ?? -1) - (a.ext ?? -1);
        case 'int_desc': return (b.int ?? -1) - (a.int ?? -1);
        case 'gap_ext': return (b.gap ?? -9999) - (a.gap ?? -9999);
        case 'gap_int': return (a.gap ?? 9999) - (b.gap ?? 9999);
        case 'pct_desc': return (b.pct ?? -1) - (a.pct ?? -1);
        case 'sgpa_desc': return (b.student.sgpaNum ?? -1) - (a.student.sgpaNum ?? -1);
        case 'total_desc':
        default: return (b.total ?? -1) - (a.total ?? -1);
      }
    });
  }, [enriched, search, sortBy, balanceFilter]);

  if (filteredStudents.length === 0) {
    return (
      <EmptyState
        title="No marks data available"
        description="Upload a result file or clear active filters to inspect marks analysis."
        onUploadClick={() => onNavigate('upload')}
      />
    );
  }

  const handleExport = (selectedIds: string[]) => {
    const chosen = selectedIds
      .map((id) => MARKS_EXPORT_COLS.find((c) => c.id === id))
      .filter((c): c is ExportColumnDef => Boolean(c));

    if (exportFormat === 'csv') {
      const lines = [
        chosen.map((c) => escapeCsv(c.label)).join(','),
        ...displayed.map((r) => chosen.map((c) => escapeCsv(getExportCell(r, c.id))).join(',')),
      ];
      const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'marks-analysis.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } else if (exportFormat === 'pdf') {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
      doc.setFontSize(14);
      doc.text('Marks Analysis Report', 36, 36);
      doc.setFontSize(9);
      doc.setTextColor(100);
      doc.text(`${displayed.length} students · Generated ${new Date().toLocaleDateString()}`, 36, 52);
      autoTable(doc, {
        startY: 64,
        head: [chosen.map((c) => c.label)],
        body: displayed.map((r) => chosen.map((c) => getExportCell(r, c.id) || '-')),
        styles: { fontSize: chosen.length > 12 ? 6.5 : 8, cellPadding: 3.5 },
        headStyles: { fillColor: [30, 36, 43] },
        margin: { left: 36, right: 36 },
      });
      doc.save('marks-analysis.pdf');
    }
  };

  return (
    <div className="space-y-5">
      {/* 6 Spotlight Marks Cards */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <button
          type="button"
          onClick={() => {
            if (!stats.topTotal) return;
            onSelectStudent(stats.topTotal.student.seatNo);
            onNavigate('profile');
          }}
          className="rounded-2xl border border-[#a9ccf5] bg-[#bcdbfa]/55 p-3.5 text-left transition-all hover:shadow-md dark:border-sky-500/30 dark:bg-sky-950/35"
        >
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#1e242b] dark:text-sky-300">
            Highest Total
          </div>
          <div className="mt-1 text-xl font-bold tabular-nums text-[#1e242b] dark:text-slate-100">
            {stats.topTotal?.total ?? '—'} <span className="text-xs font-normal opacity-70">/550</span>
          </div>
          <div className="mt-0.5 truncate text-[11px] font-medium text-[#5c6670] dark:text-slate-400">
            {stats.topTotal?.student.name ?? '—'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!stats.topExt) return;
            onSelectStudent(stats.topExt.student.seatNo);
            onNavigate('profile');
          }}
          className="rounded-2xl border border-white/70 bg-[#f7f9f5]/80 p-3.5 text-left shadow-sm backdrop-blur-md transition-all hover:shadow-md dark:border-white/10 dark:bg-slate-900/60"
        >
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#5880da] dark:text-sky-400">
            Highest External
          </div>
          <div className="mt-1 text-xl font-bold tabular-nums text-[#1e242b] dark:text-slate-100">
            {stats.topExt?.ext ?? '—'} <span className="text-xs font-normal opacity-60">/275</span>
          </div>
          <div className="mt-0.5 truncate text-[11px] text-[#5c6670] dark:text-slate-400">
            {stats.topExt?.student.name ?? '—'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!stats.topInt) return;
            onSelectStudent(stats.topInt.student.seatNo);
            onNavigate('profile');
          }}
          className="rounded-2xl border border-white/70 bg-[#f7f9f5]/80 p-3.5 text-left shadow-sm backdrop-blur-md transition-all hover:shadow-md dark:border-white/10 dark:bg-slate-900/60"
        >
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#2e5912] dark:text-emerald-400">
            Highest Internal
          </div>
          <div className="mt-1 text-xl font-bold tabular-nums text-[#1e242b] dark:text-slate-100">
            {stats.topInt?.int ?? '—'} <span className="text-xs font-normal opacity-60">/275</span>
          </div>
          <div className="mt-0.5 truncate text-[11px] text-[#5c6670] dark:text-slate-400">
            {stats.topInt?.student.name ?? '—'}
          </div>
        </button>

        <Card className="p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#5c6670] dark:text-slate-400">
            Cohort Avg
          </div>
          <div className="mt-1 text-xl font-bold tabular-nums text-[#1e242b] dark:text-slate-100">
            {formatNumber(stats.avgTotal, 1)}
          </div>
          <div className="mt-0.5 text-[11px] text-[#5c6670] dark:text-slate-400">
            Ext {formatNumber(stats.avgExt, 1)} · Int {formatNumber(stats.avgInt, 1)}
          </div>
        </Card>

        <button
          type="button"
          onClick={() => {
            if (!stats.lowPassed) return;
            onSelectStudent(stats.lowPassed.student.seatNo);
            onNavigate('profile');
          }}
          className="rounded-2xl border border-white/70 bg-[#f7f9f5]/80 p-3.5 text-left shadow-sm backdrop-blur-md transition-all hover:shadow-md dark:border-white/10 dark:bg-slate-900/60"
        >
          <div className="text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">
            Lowest Passed
          </div>
          <div className="mt-1 text-xl font-bold tabular-nums text-[#1e242b] dark:text-slate-100">
            {stats.lowPassed?.total ?? '—'} <span className="text-xs font-normal opacity-60">/550</span>
          </div>
          <div className="mt-0.5 truncate text-[11px] text-[#5c6670] dark:text-slate-400">
            {stats.lowPassed?.student.name ?? '—'}
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onOpenDrilldown({
              title: 'Distinction Students (75%+)',
              subtitle: `${stats.distinction.length} students scored 75% or above`,
              seatNos: stats.distinction.map((r) => r.student.seatNo),
            })
          }
          className="rounded-2xl border border-[#dfe5d9] bg-[#c9f17e]/45 p-3.5 text-left transition-all hover:shadow-md dark:border-emerald-500/30 dark:bg-emerald-950/30"
        >
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[#2e5912] dark:text-emerald-300">
            <Award className="h-3.5 w-3.5" />
            Distinction
          </div>
          <div className="mt-1 text-xl font-bold tabular-nums text-[#1e242b] dark:text-slate-100">
            {stats.distinction.length}
          </div>
          <div className="mt-0.5 text-[11px] text-[#5c6670] dark:text-slate-400">
            Scored 75% or above
          </div>
        </button>
      </div>

      {/* External vs Internal Balance Profile + Score Bands */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4 sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#5880da] dark:text-sky-400" />
            <h3 className="text-sm font-bold text-[#1e242b] dark:text-slate-100">
              External vs Internal Strength Profile
            </h3>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setBalanceFilter((v) => (v === 'Exam Strong' ? 'all' : 'Exam Strong'))}
              className={`rounded-2xl border p-3 text-left transition-all ${
                balanceFilter === 'Exam Strong'
                  ? 'border-[#1e242b] bg-[#1e242b] text-white dark:border-emerald-400 dark:bg-emerald-500/20'
                  : 'border-[#dfe5d9] bg-[#c9f17e]/35 text-[#1e242b] hover:bg-[#c9f17e]/55 dark:border-emerald-500/25 dark:bg-emerald-950/30 dark:text-emerald-200'
              }`}
            >
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase opacity-80">
                <TrendingUp className="h-3.5 w-3.5" />
                Exam Strong
              </div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{stats.examStrong.length}</div>
              <div className="text-[11px] opacity-75">Ext &gt; Int by 6+ marks</div>
            </button>

            <button
              type="button"
              onClick={() => setBalanceFilter((v) => (v === 'Coursework Strong' ? 'all' : 'Coursework Strong'))}
              className={`rounded-2xl border p-3 text-left transition-all ${
                balanceFilter === 'Coursework Strong'
                  ? 'border-[#1e242b] bg-[#1e242b] text-white dark:border-amber-400 dark:bg-amber-500/20'
                  : 'border-[#f5d64e]/70 bg-[#f5d64e]/25 text-[#1e242b] hover:bg-[#f5d64e]/45 dark:border-amber-500/25 dark:bg-amber-950/30 dark:text-amber-200'
              }`}
            >
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase opacity-80">
                <TrendingDown className="h-3.5 w-3.5" />
                Coursework
              </div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{stats.courseworkStrong.length}</div>
              <div className="text-[11px] opacity-75">Int &gt; Ext by 6+ marks</div>
            </button>

            <button
              type="button"
              onClick={() => setBalanceFilter((v) => (v === 'Balanced' ? 'all' : 'Balanced'))}
              className={`rounded-2xl border p-3 text-left transition-all ${
                balanceFilter === 'Balanced'
                  ? 'border-[#1e242b] bg-[#1e242b] text-white dark:border-sky-400 dark:bg-sky-500/20'
                  : 'border-[#a9ccf5] bg-[#bcdbfa]/45 text-[#1e242b] hover:bg-[#bcdbfa]/70 dark:border-sky-500/25 dark:bg-sky-950/30 dark:text-sky-200'
              }`}
            >
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase opacity-80">
                <Scale className="h-3.5 w-3.5" />
                Balanced
              </div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{stats.balanced.length}</div>
              <div className="text-[11px] opacity-75">Within ±5 marks</div>
            </button>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <h3 className="mb-3 text-sm font-bold text-[#1e242b] dark:text-slate-100">
            Overall Marks Band Distribution (Click any bar)
          </h3>
          <div className="space-y-2">
            {stats.bands.map((b) => {
              const pct = filteredStudents.length > 0 ? (b.count / filteredStudents.length) * 100 : 0;
              return (
                <button
                  key={b.label}
                  type="button"
                  disabled={b.count === 0}
                  onClick={() =>
                    onOpenDrilldown({
                      title: `Overall Marks Band: ${b.label}`,
                      subtitle: `${b.count} students (${pct.toFixed(1)}%)`,
                      seatNos: b.seats,
                    })
                  }
                  className="flex w-full items-center gap-2.5 text-left disabled:opacity-50"
                >
                  <span className="w-14 shrink-0 text-[11px] font-bold text-[#1e242b] dark:text-slate-200">
                    {b.label}
                  </span>
                  <div className="h-3 flex-1 overflow-hidden rounded-full bg-[#e2e7dc] dark:bg-slate-800">
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full rounded-full transition-all ${b.color}`}
                    />
                  </div>
                  <span className="w-16 shrink-0 text-right text-[11px] font-semibold tabular-nums text-[#5c6670] dark:text-slate-400">
                    {b.count} ({pct.toFixed(0)}%)
                  </span>
                </button>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Detailed Student Marks Table */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#dfe5d9] p-3.5 sm:px-5 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#5c6670] dark:text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, seat, SP ID..."
                className="h-9 w-full rounded-xl border border-[#dfe5d9] bg-white/85 pl-8 pr-3 text-xs font-medium outline-none focus:border-[#5880da] dark:border-white/10 dark:bg-slate-800/70 dark:text-slate-100"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as MarksSortKey)}
              className="h-9 rounded-xl border border-[#dfe5d9] bg-white/85 px-2.5 text-xs font-medium outline-none dark:border-white/10 dark:bg-slate-800/70 dark:text-slate-100"
            >
              <option value="total_desc">Total: High → Low</option>
              <option value="total_asc">Total: Low → High</option>
              <option value="ext_desc">External: High → Low</option>
              <option value="int_desc">Internal: High → Low</option>
              <option value="gap_ext">Gap: Exam Strongest First</option>
              <option value="gap_int">Gap: Coursework Strongest First</option>
              <option value="pct_desc">Overall %: High → Low</option>
              <option value="sgpa_desc">SGPA: High → Low</option>
            </select>

            {balanceFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setBalanceFilter('all')}
                className="rounded-full bg-[#1e242b] px-2.5 py-1 text-[11px] font-semibold text-white dark:bg-sky-500/25 dark:text-sky-200"
              >
                {balanceFilter} ×
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setExportFormat('csv')}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#d7ddd0] bg-white px-3 text-xs font-semibold text-[#1e242b] hover:bg-[#eaeee6] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => setExportFormat('pdf')}
              className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#1e242b] px-3 text-xs font-semibold text-white hover:bg-[#2c343e] dark:bg-blue-600 dark:hover:bg-blue-700"
            >
              <FileText className="h-3.5 w-3.5" />
              PDF
            </button>
          </div>
        </div>

        <div className="max-h-[60vh] overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-[#eaeee6] text-[10px] uppercase text-[#5c6670] dark:bg-slate-800 dark:text-slate-400">
              <tr>
                <th className="whitespace-nowrap px-3 py-2.5">Seat</th>
                <th className="whitespace-nowrap px-3 py-2.5">Student Name</th>
                <th className="whitespace-nowrap px-3 py-2.5">Group</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right">Ext (275)</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right">Int (275)</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-center">Ext − Int</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right">Total (550)</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right">%</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right">SGPA</th>
                <th className="whitespace-nowrap px-3 py-2.5">Profile</th>
                <th className="whitespace-nowrap px-3 py-2.5">Best / Weak</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-center">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e6ebe0] dark:divide-slate-800">
              {displayed.map((r) => (
                <tr
                  key={r.student.seatNo}
                  onClick={() => {
                    onSelectStudent(r.student.seatNo);
                    onNavigate('profile');
                  }}
                  className="cursor-pointer hover:bg-[#bcdbfa]/25 dark:hover:bg-white/5"
                >
                  <td className="px-3 py-2 font-mono">{r.student.seatNo}</td>
                  <td className="max-w-[200px] truncate px-3 py-2 font-semibold text-[#5880da] dark:text-sky-400">
                    {r.student.name}
                  </td>
                  <td className="px-3 py-2">
                    <GroupBadge group={r.student.group} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                    <span className="font-semibold">{r.ext ?? '—'}</span>
                    {r.extPct !== null && (
                      <span className="ml-1 text-[10px] text-[#5c6670] dark:text-slate-400">
                        ({r.extPct.toFixed(0)}%)
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                    <span className="font-semibold">{r.int ?? '—'}</span>
                    {r.intPct !== null && (
                      <span className="ml-1 text-[10px] text-[#5c6670] dark:text-slate-400">
                        ({r.intPct.toFixed(0)}%)
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-center tabular-nums">
                    {r.gap === null ? (
                      <span className="text-slate-400">—</span>
                    ) : (
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          r.gap > 5
                            ? 'bg-[#c9f17e]/75 text-[#1e242b] dark:bg-emerald-900/50 dark:text-emerald-300'
                            : r.gap < -5
                              ? 'bg-[#f5d64e]/75 text-[#1e242b] dark:bg-amber-900/50 dark:text-amber-300'
                              : 'bg-[#bcdbfa]/70 text-[#1e242b] dark:bg-sky-900/50 dark:text-sky-300'
                        }`}
                      >
                        {r.gap >= 0 ? `+${r.gap}` : r.gap}
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-bold tabular-nums">
                    {r.total ?? '—'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                    {formatPercent(r.pct)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums">
                    {r.student.sgpaRaw || '—'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-[11px] font-medium text-[#5c6670] dark:text-slate-300">
                    {r.balance}
                  </td>
                  <td className="relative whitespace-nowrap px-3 py-2 text-[10px]">
                    {r.bestInfo || r.weakInfo ? (
                      <div className="group relative inline-block">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenBestWeakSeat((prev) =>
                              prev === r.student.seatNo ? null : r.student.seatNo,
                            );
                          }}
                          title={
                            [
                              r.bestInfo ? `Best: ${r.bestInfo.code} — ${r.bestInfo.name}: ${r.bestInfo.marks}/${r.bestInfo.maxMarks} (${r.bestInfo.pct.toFixed(1)}%)` : '',
                              r.weakInfo ? `Weakest: ${r.weakInfo.code} — ${r.weakInfo.name}: ${r.weakInfo.marks}/${r.weakInfo.maxMarks} (${r.weakInfo.pct.toFixed(1)}%)` : '',
                            ]
                              .filter(Boolean)
                              .join('\n')
                          }
                          className="inline-flex items-center rounded-md px-1.5 py-0.5 hover:bg-[#eaeee6] dark:hover:bg-white/10"
                        >
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                            {r.bestSubject}
                          </span>
                          <span className="mx-1 text-slate-300">/</span>
                          <span className="font-semibold text-red-600 dark:text-rose-400">
                            {r.weakSubject}
                          </span>
                        </button>

                        {/* Hover OR Click full subject name + marks popover */}
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={`absolute right-0 top-7 z-40 w-64 whitespace-normal rounded-xl border border-[#d7ddd0] bg-[#f7f9f5]/95 p-2.5 text-left text-[11px] shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95 ${
                            openBestWeakSeat === r.student.seatNo
                              ? 'block'
                              : 'pointer-events-none hidden group-hover:block'
                          }`}
                        >
                          {r.bestInfo && (
                            <div className="mb-1.5">
                              <div className="text-[9px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                                Best Subject
                              </div>
                              <div className="font-semibold text-[#1e242b] dark:text-slate-100">
                                {r.bestInfo.code} — {r.bestInfo.name}
                              </div>
                              <div className="text-[10px] tabular-nums text-[#5c6670] dark:text-slate-300">
                                {r.bestInfo.marks} / {r.bestInfo.maxMarks} ({r.bestInfo.pct.toFixed(1)}%)
                              </div>
                            </div>
                          )}
                          {r.weakInfo && (
                            <div className="border-t border-[#e6ebe0] pt-1.5 dark:border-slate-800">
                              <div className="text-[9px] font-bold uppercase tracking-wide text-red-600 dark:text-rose-400">
                                Weakest Subject
                              </div>
                              <div className="font-semibold text-[#1e242b] dark:text-slate-100">
                                {r.weakInfo.code} — {r.weakInfo.name}
                              </div>
                              <div className="text-[10px] tabular-nums text-[#5c6670] dark:text-slate-300">
                                {r.weakInfo.marks} / {r.weakInfo.maxMarks} ({r.weakInfo.pct.toFixed(1)}%)
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <ResultBadge result={r.student.result} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <ExportColumnPickerModal
        open={exportFormat !== null}
        format={exportFormat ?? 'csv'}
        title={`Marks Analysis (${displayed.length} students)`}
        columns={MARKS_EXPORT_COLS}
        defaultColumnIds={DEFAULT_MARKS_EXPORT_IDS}
        onClose={() => setExportFormat(null)}
        onConfirm={handleExport}
      />
    </div>
  );
}
