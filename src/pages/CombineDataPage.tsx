import { useMemo, useRef, useState } from 'react';
import {
  UploadCloud,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  AlertTriangle,
  Undo2,
  Download,
  FileSpreadsheet,
  Search,
  Sparkles,
  EyeOff,
  Check,
  X,
} from 'lucide-react';
import type { AppPage } from '../types/filters';
import { useData } from '../context/DataContext';
import { BUNDLED_CONNECT_FILES, type BundledConnectFile } from '../lib/data/bundledDatasets';
import { Button, Card, EmptyState, Modal } from '../components/ui';

function Badge({
  children,
  variant = 'default',
}: {
  children: React.ReactNode;
  variant?: 'default' | 'blue' | 'lime' | 'amber' | 'red';
}) {
  const styles: Record<string, string> = {
    default: 'bg-[#eaeee6] text-[#1e242b] dark:bg-slate-800 dark:text-slate-200',
    blue: 'bg-[#bcdbfa]/70 text-[#1e242b] dark:bg-sky-500/20 dark:text-sky-200',
    lime: 'bg-[#c9f17e] text-[#1e242b] dark:bg-emerald-500/20 dark:text-emerald-200',
    amber: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
    red: 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-300',
  };
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${styles[variant]}`}>
      {children}
    </span>
  );
}

function SectionHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-3">
      <h2 className="text-sm font-bold text-[#1e242b] dark:text-slate-100">{title}</h2>
      {subtitle && <p className="text-xs text-[#5c6670] dark:text-slate-400">{subtitle}</p>}
    </div>
  );
}
import {
  type BaseUnmatchedAction,
  type ConflictPolicy,
  type JoinRule,
  type JoinType,
  type MatchMode,
  type SecondaryUnmatchedAction,
  type TabularWorkbook,
  type UnmatchedBaseReason,
  applyMergeDecisions,
  computeMergePreview,
  exportMergedDatasetCsv,
  exportMergedDatasetExcel,
  exportUnmatchedReportCsv,
  extractTableFromSheet,
  getAvailableBaseKeys,
  getBaseFieldValue,
  loadTabularFile,
  suggestDefaultRules,
} from '../lib/merger/dataMerger';

const JOIN_TYPE_OPTIONS: Array<{ id: JoinType; label: string; desc: string }> = [
  { id: 'left', label: 'Left Join', desc: 'Keep all base students; attach matched details' },
  { id: 'inner', label: 'Inner Join', desc: 'Keep only students matched in both files' },
  { id: 'full', label: 'Full Outer', desc: 'Keep all matched & unmatched rows from both files' },
  { id: 'right', label: 'Right Join', desc: 'Keep all rows from connected file + matches' },
  { id: 'append', label: 'Append / Union', desc: 'Keep all base rows & stack connected rows' },
];

const MATCH_MODE_OPTIONS: Array<{ value: MatchMode; label: string }> = [
  { value: 'exact', label: 'Exact' },
  { value: 'case_insensitive', label: 'Case-insensitive' },
  { value: 'normalized', label: 'Normalized (alphanumeric)' },
  { value: 'token_sorted', label: 'Token-order insensitive' },
  { value: 'fuzzy', label: 'Fuzzy similarity' },
];

const CONFLICT_OPTIONS: Array<{ value: ConflictPolicy; label: string; desc: string }> = [
  { value: 'fill_blank', label: 'Fill blank only', desc: 'Preserve base values; fill only empty cells' },
  { value: 'overwrite', label: 'Overwrite base', desc: 'Replace existing extra values with connected file' },
  { value: 'keep_base', label: 'Keep base', desc: 'Never overwrite non-empty values' },
  { value: 'keep_both', label: 'Keep both', desc: 'Add duplicate columns with filename suffix' },
];

const RECOMMENDED_COL_RE = /(?:DIV|DIVISION|ENROLL|ABC|PHONE|MOBILE|CONTACT|ALT|CATEGORY|BIRTH|DOB|BLOOD|ADDRESS|AADHAR|EMAIL|PEC|ID)/i;

export function CombineDataPage({ onNavigate }: { onNavigate: (page: AppPage) => void }) {
  const {
    dataset,
    replaceDataset,
    undoDatasetChange,
    canUndo,
    combineDraft,
    updateCombineDraft,
    resetCombineDraft,
  } = useData();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    workbook,
    selectedSheetIdx,
    headerRowInput,
    skipDividerRows,
    cleanErrors,
    joinType,
    rules,
    conflictPolicy,
    selectedColumns,
    columnPrefix,
    reviewTab,
    baseDecisions,
    secDecisions,
    baseKeyOverrides,
    secKeyOverrides,
    appliedBanner,
  } = combineDraft;

  const setWorkbook = (v: TabularWorkbook | null) => updateCombineDraft({ workbook: v });
  const setSelectedSheetIdx = (v: number) => updateCombineDraft({ selectedSheetIdx: v });
  const setHeaderRowInput = (v: number) => updateCombineDraft({ headerRowInput: v });
  const setSkipDividerRows = (v: boolean) => updateCombineDraft({ skipDividerRows: v });
  const setCleanErrors = (v: boolean) => updateCombineDraft({ cleanErrors: v });
  const setJoinType = (v: JoinType) => updateCombineDraft({ joinType: v });
  const setRules = (updater: JoinRule[] | ((prev: JoinRule[]) => JoinRule[])) =>
    updateCombineDraft((prev) => ({
      ...prev,
      rules: typeof updater === 'function' ? updater(prev.rules) : updater,
    }));
  const setConflictPolicy = (v: ConflictPolicy) => updateCombineDraft({ conflictPolicy: v });
  const setSelectedColumns = (updater: string[] | ((prev: string[]) => string[])) =>
    updateCombineDraft((prev) => ({
      ...prev,
      selectedColumns: typeof updater === 'function' ? updater(prev.selectedColumns) : updater,
    }));
  const setColumnPrefix = (v: string) => updateCombineDraft({ columnPrefix: v });
  const setReviewTab = (v: 'matched' | 'unmatched_base' | 'unmatched_sec') =>
    updateCombineDraft({ reviewTab: v });
  const setBaseDecisions = (
    updater:
      | Record<number, BaseUnmatchedAction>
      | ((prev: Record<number, BaseUnmatchedAction>) => Record<number, BaseUnmatchedAction>),
  ) =>
    updateCombineDraft((prev) => ({
      ...prev,
      baseDecisions: typeof updater === 'function' ? updater(prev.baseDecisions) : updater,
    }));
  const setSecDecisions = (
    updater:
      | Record<number, SecondaryUnmatchedAction>
      | ((prev: Record<number, SecondaryUnmatchedAction>) => Record<number, SecondaryUnmatchedAction>),
  ) =>
    updateCombineDraft((prev) => ({
      ...prev,
      secDecisions: typeof updater === 'function' ? updater(prev.secDecisions) : updater,
    }));
  const setBaseKeyOverrides = (
    updater:
      | Record<number, Record<string, string>>
      | ((prev: Record<number, Record<string, string>>) => Record<number, Record<string, string>>),
  ) =>
    updateCombineDraft((prev) => ({
      ...prev,
      baseKeyOverrides: typeof updater === 'function' ? updater(prev.baseKeyOverrides) : updater,
    }));
  const setSecKeyOverrides = (
    updater:
      | Record<number, Record<string, string>>
      | ((prev: Record<number, Record<string, string>>) => Record<number, Record<string, string>>),
  ) =>
    updateCombineDraft((prev) => ({
      ...prev,
      secKeyOverrides: typeof updater === 'function' ? updater(prev.secKeyOverrides) : updater,
    }));
  const setAppliedBanner = (v: string | null) => updateCombineDraft({ appliedBanner: v });

  const [loadingFile, setLoadingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [colSearch, setColSearch] = useState('');
  const [reviewSearch, setReviewSearch] = useState('');
  const [unmatchedReasonFilter, setUnmatchedReasonFilter] = useState<'ALL' | UnmatchedBaseReason>('ALL');
  const [matchedFilter, setMatchedFilter] = useState<'ALL' | 'CHECK'>('ALL');
  const [showDuplicatesPanel, setShowDuplicatesPanel] = useState(false);
  const [applyModalData, setApplyModalData] = useState<{
    totalRows: number;
    attachedCols: number;
    matchedCount: number;
    atktCount: number;
    withdrawnCount: number;
    skippedCount: number;
  } | null>(null);

  // Active sheet & extracted table
  const activeSheet = workbook?.sheets[selectedSheetIdx] ?? null;
  const extracted = useMemo(() => {
    if (!activeSheet) return null;
    const idx = Math.max(0, Math.min(headerRowInput - 1, Math.max(0, activeSheet.rawRows.length - 1)));
    return extractTableFromSheet(activeSheet.rawRows, idx, {
      skipDividerRows,
      cleanFormulaErrors: cleanErrors,
    });
  }, [activeSheet, headerRowInput, skipDividerRows, cleanErrors]);

  const baseKeys = useMemo(
    () => getAvailableBaseKeys(dataset?.students ?? [], dataset?.summary.extraColumns),
    [dataset],
  );

  // Compute merge preview live whenever rules or key overrides change
  const preview = useMemo(() => {
    if (!dataset || !extracted || rules.length === 0) return null;
    return computeMergePreview(dataset.students, extracted.rows, rules, {
      base: baseKeyOverrides,
      secondary: secKeyOverrides,
    });
  }, [dataset, extracted, rules, baseKeyOverrides, secKeyOverrides]);

  const applySheetSelection = (wb: TabularWorkbook, idx: number) => {
    const sheet = wb.sheets[idx];
    if (!sheet) return;
    setSelectedSheetIdx(idx);
    const headerIdx = sheet.suggestedHeaderRow;
    setHeaderRowInput(headerIdx + 1);
    const tbl = extractTableFromSheet(sheet.rawRows, headerIdx, {
      skipDividerRows,
      cleanFormulaErrors: cleanErrors,
    });
    const suggestedRules = suggestDefaultRules(tbl.headers);
    setRules(suggestedRules);
    const autoCols = tbl.headers.filter((h) => RECOMMENDED_COL_RE.test(h));
    setSelectedColumns(autoCols.length > 0 ? autoCols : tbl.headers);
    setBaseDecisions({});
    setSecDecisions({});
    setBaseKeyOverrides({});
    setSecKeyOverrides({});
    setAppliedBanner(null);
  };

  const handleUploadSecondary = async (file: File) => {
    setLoadingFile(true);
    setFileError(null);
    setAppliedBanner(null);
    try {
      const wb = await loadTabularFile(file);
      if (wb.sheets.length === 0) {
        throw new Error('No sheets found in the uploaded file.');
      }
      setWorkbook(wb);
      // Prefer first non-empty visible sheet, otherwise first non-empty sheet
      const firstVisibleWithData = wb.sheets.findIndex((s) => !s.hidden && s.rowCount > 1);
      const firstWithData = wb.sheets.findIndex((s) => s.rowCount > 1);
      const pickIdx = firstVisibleWithData >= 0 ? firstVisibleWithData : Math.max(0, firstWithData);
      applySheetSelection(wb, pickIdx);
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Failed to read connected file.');
    } finally {
      setLoadingFile(false);
    }
  };

  const handleLoadBundledConnect = async (item: BundledConnectFile) => {
    setLoadingFile(true);
    setFileError(null);
    try {
      const res = await fetch(item.url);
      if (!res.ok) {
        throw new Error(`Could not load built-in file (${item.fileName}): HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const file = new File([blob], item.fileName, { type: item.mimeType });
      await handleUploadSecondary(file);
    } catch (err) {
      setFileError(err instanceof Error ? err.message : `Failed to load ${item.fileName}.`);
      setLoadingFile(false);
    }
  };

  const handleHeaderRowChange = (val: number) => {
    const safeVal = Math.max(1, val);
    setHeaderRowInput(safeVal);
    if (!activeSheet) return;
    const tbl = extractTableFromSheet(activeSheet.rawRows, safeVal - 1, {
      skipDividerRows,
      cleanFormulaErrors: cleanErrors,
    });
    setRules(suggestDefaultRules(tbl.headers));
    const autoCols = tbl.headers.filter((h) => RECOMMENDED_COL_RE.test(h));
    setSelectedColumns(autoCols.length > 0 ? autoCols : tbl.headers);
  };

  const updateRule = (id: string, patch: Partial<JoinRule>) => {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const addRule = () => {
    const firstSec = extracted?.headers[0] ?? '';
    setRules((prev) => [
      ...prev,
      {
        id: `rule-${Date.now()}-${prev.length}`,
        baseKey: 'name',
        secondaryKey: firstSec,
        mode: 'fuzzy',
        fuzzyThreshold: 0.8,
      },
    ]);
  };

  const moveRule = (index: number, dir: -1 | 1) => {
    setRules((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const removeRule = (id: string) => {
    setRules((prev) => prev.filter((r) => r.id !== id));
  };

  const toggleColumn = (col: string) => {
    setSelectedColumns((prev) =>
      prev.includes(col) ? prev.filter((c) => c !== col) : [...prev, col],
    );
  };

  const mergedPreviewDataset = useMemo(() => {
    if (!dataset || !extracted || !preview || !workbook) return null;
    return applyMergeDecisions({
      baseDataset: dataset,
      secondaryRows: extracted.rows,
      connectedFileName: workbook.fileName,
      preview,
      config: {
        joinType,
        rules,
        conflictPolicy,
        selectedColumns,
        columnPrefix: columnPrefix.trim(),
      },
      baseDecisions,
      secondaryDecisions: secDecisions,
    });
  }, [dataset, extracted, preview, workbook, joinType, rules, conflictPolicy, selectedColumns, columnPrefix, baseDecisions, secDecisions]);

  const buildMergedDataset = () => mergedPreviewDataset;

  const handleApplyToApp = () => {
    const merged = buildMergedDataset();
    if (!merged) return;
    replaceDataset(merged, 'merged');
    setAppliedBanner(
      `Combined dataset applied! ${merged.summary.totalRows} students with ${merged.summary.extraColumns?.length ?? 0} extra column(s).`,
    );
    const atktCount = Object.values(baseDecisions).filter((d) => d.type === 'keep_as_atkt').length;
    const withdrawnCount = Object.values(baseDecisions).filter((d) => d.type === 'keep_as_withdrawn').length;
    const skippedCount =
      Object.values(baseDecisions).filter((d) => d.type === 'skip').length +
      Object.values(secDecisions).filter((d) => d.type === 'skip').length;
    setApplyModalData({
      totalRows: merged.summary.totalRows,
      attachedCols: merged.summary.extraColumns?.length ?? 0,
      matchedCount: (preview?.matched.length ?? 0) + uniqueManualLinkCount,
      atktCount,
      withdrawnCount,
      skippedCount,
    });
  };

  const handleExportCsv = () => {
    const merged = buildMergedDataset();
    if (!merged) return;
    exportMergedDatasetCsv(merged);
  };

  const handleExportExcel = async () => {
    const merged = buildMergedDataset();
    if (!merged) return;
    await exportMergedDatasetExcel(merged);
  };

  if (!dataset || dataset.students.length === 0) {
    return (
      <EmptyState
        title="Load a base result file first"
        description="Upload or select a PDF, Excel, or CSV result file, then connect additional files (like student details, contact lists, or another semester) here."
        onUploadClick={() => onNavigate('upload')}
      />
    );
  }

  const filteredHeaders = (extracted?.headers ?? []).filter((h) =>
    !colSearch.trim() || h.toLowerCase().includes(colSearch.toLowerCase()),
  );

  const primaryRule = rules[0];
  const secNameCol =
    rules.find((r) => r.baseKey === 'name')?.secondaryKey ??
    extracted?.headers.find((h) => /NAME/i.test(h)) ??
    extracted?.headers[0] ??
    '';
  const secIdCol =
    rules.find((r) => r.baseKey === 'spId')?.secondaryKey ??
    extracted?.headers.find((h) => /SP\s*ID|SPID|ID|SEAT|ROLL/i.test(h)) ??
    '';

  // Count unique manual link pairs so linking the same student from both tabs counts as 1, never 2
  const manualPairSet = new Set<string>();
  for (const [bIdx, d] of Object.entries(baseDecisions)) {
    if (d.type === 'manual_link') manualPairSet.add(`${bIdx}:${d.secIndex}`);
  }
  for (const [sIdx, d] of Object.entries(secDecisions)) {
    if (d.type === 'manual_link') manualPairSet.add(`${d.baseIndex}:${sIdx}`);
  }
  const uniqueManualLinkCount = manualPairSet.size;
  const addedNewCount = Object.values(secDecisions).filter((d) => d.type === 'add_new').length;
  const skippedBaseCount = Object.values(baseDecisions).filter((d) => d.type === 'skip').length;
  const skippedSecCount = Object.values(secDecisions).filter((d) => d.type === 'skip').length;

  const q = reviewSearch.trim().toLowerCase();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#1e242b] dark:text-slate-100">
            Connect & Combine Files
          </h1>
          <p className="text-xs text-[#5c6670] dark:text-slate-400">
            Link extra Excel, CSV, or PDF files to your active result dataset with flexible join conditions and manual unmatched resolution.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {workbook && (
            <Button variant="secondary" size="sm" onClick={resetCombineDraft}>
              <X className="h-3.5 w-3.5" />
              Clear Connected File
            </Button>
          )}
          {canUndo && (
            <Button variant="secondary" size="sm" onClick={undoDatasetChange}>
              <Undo2 className="h-3.5 w-3.5" />
              Undo Last Merge
            </Button>
          )}
        </div>
      </div>

      {appliedBanner && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-300 bg-emerald-50/90 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{appliedBanner}</span>
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => onNavigate('connected_analysis')}>
              Open Connected Analysis
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onNavigate('students')}>
              View Students
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onNavigate('dashboard')}>
              Dashboard
            </Button>
          </div>
        </div>
      )}

      {/* STEP 1: Base & Secondary File Selection */}
      <Card className="p-4 sm:p-5">
        <SectionHeader
          title="1. Select Base & Connect File"
          subtitle="Connect any .xlsx (multi-sheet supported, including hidden sheets), .csv, or .pdf file."
        />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Active Base Dataset */}
          <div className="rounded-2xl border border-[#e0e5dc] bg-[#eaeee6]/60 p-4 dark:border-white/10 dark:bg-slate-800/50">
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[#5c6670] dark:text-slate-400">
              Active Base Dataset
            </div>
            <div className="truncate text-sm font-bold text-[#1e242b] dark:text-slate-100">
              {dataset.summary.fileName}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge variant="blue">{dataset.students.length} students</Badge>
              {dataset.summary.semesterLabel && <Badge>{dataset.summary.semesterLabel}</Badge>}
              {(dataset.summary.extraColumns?.length ?? 0) > 0 && (
                <Badge variant="lime">{dataset.summary.extraColumns!.length} connected cols</Badge>
              )}
            </div>
          </div>

          {/* Connected File Upload */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) void handleUploadSecondary(f);
            }}
            className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#a9ccf5] bg-[#bcdbfa]/20 p-4 text-center transition-colors hover:bg-[#bcdbfa]/35 dark:border-sky-400/30 dark:bg-sky-500/10"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,.pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadSecondary(f);
                e.target.value = '';
              }}
            />
            <UploadCloud className="mb-1.5 h-6 w-6 text-[#5880da] dark:text-sky-400" />
            {workbook ? (
              <>
                <div className="truncate text-sm font-bold text-[#1e242b] dark:text-slate-100">
                  {workbook.fileName}
                </div>
                <div className="mt-1 text-xs text-[#5c6670] dark:text-slate-400">
                  {workbook.sheets.length} sheet(s) · {extracted?.rows.length ?? 0} cleaned rows
                </div>
              </>
            ) : (
              <div className="text-sm font-semibold text-[#1e242b] dark:text-slate-100">
                Drop or choose a file to connect
              </div>
            )}
            <Button
              size="sm"
              variant="secondary"
              className="mt-2.5"
              onClick={() => fileInputRef.current?.click()}
              disabled={loadingFile}
            >
              {loadingFile ? 'Reading file...' : workbook ? 'Change File' : 'Choose .xlsx / .csv / .pdf'}
            </Button>
          </div>
        </div>

        {/* Built-in Connect Files (e.g. 24BCA.xlsx) */}
        {BUNDLED_CONNECT_FILES.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#e0e5dc] bg-[#f7f9f5] px-3 py-2.5 dark:border-white/10 dark:bg-slate-800/40">
            <span className="text-xs font-semibold text-[#5c6670] dark:text-slate-300">
              Built-in file:
            </span>
            {BUNDLED_CONNECT_FILES.map((item) => {
              const isSelected = workbook?.fileName === item.fileName;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={loadingFile}
                  onClick={() => void handleLoadBundledConnect(item)}
                  title={item.description}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all disabled:opacity-60 ${
                    isSelected
                      ? 'border-[#5880da] bg-[#bcdbfa]/55 text-[#1e242b] dark:border-sky-400/50 dark:bg-sky-500/20 dark:text-sky-100'
                      : 'border-[#d4dacd] bg-white text-[#1e242b] hover:bg-[#eaeee6] dark:border-white/15 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  {item.label} ({item.fileName})
                </button>
              );
            })}
          </div>
        )}

        {fileError && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            {fileError}
          </div>
        )}

        {/* Sheet picker & cleaning controls */}
        {workbook && activeSheet && (
          <div className="mt-4 space-y-3 border-t border-[#e0e5dc] pt-4 dark:border-white/10">
            <div className="flex flex-wrap items-end gap-3">
              {workbook.sheets.length > 1 && (
                <div className="min-w-[240px] flex-1">
                  <label className="mb-1 block text-xs font-semibold text-[#5c6670] dark:text-slate-400">
                    Worksheet
                  </label>
                  <select
                    value={selectedSheetIdx}
                    onChange={(e) => applySheetSelection(workbook, Number(e.target.value))}
                    className="w-full rounded-xl border border-[#d4dacd] bg-white px-3 py-2 text-sm text-[#1e242b] dark:border-white/15 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {workbook.sheets.map((s, idx) => (
                      <option key={`${s.name}-${idx}`} value={idx}>
                        {s.name} ({s.rowCount} rows{s.hidden ? ' · Hidden' : ''})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="w-36">
                <label className="mb-1 block text-xs font-semibold text-[#5c6670] dark:text-slate-400">
                  Header Row (#)
                </label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, activeSheet.rawRows.length)}
                  value={headerRowInput}
                  onChange={(e) => handleHeaderRowChange(Number(e.target.value) || 1)}
                  className="w-full rounded-xl border border-[#d4dacd] bg-white px-3 py-2 text-sm text-[#1e242b] dark:border-white/15 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <label className="flex items-center gap-2 rounded-xl border border-[#d4dacd] bg-white px-3 py-2 text-xs font-medium text-[#1e242b] dark:border-white/15 dark:bg-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={skipDividerRows}
                  onChange={(e) => setSkipDividerRows(e.target.checked)}
                />
                Skip divider rows (DIV-1, etc.)
              </label>

              <label className="flex items-center gap-2 rounded-xl border border-[#d4dacd] bg-white px-3 py-2 text-xs font-medium text-[#1e242b] dark:border-white/15 dark:bg-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={cleanErrors}
                  onChange={(e) => setCleanErrors(e.target.checked)}
                />
                Clean formula errors (#N/A, Err)
              </label>
            </div>

            {activeSheet.hidden && (
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                <EyeOff className="h-3.5 w-3.5" />
                This worksheet is marked hidden in the Excel workbook.
              </div>
            )}

            {extracted && (
              <div className="text-xs text-[#5c6670] dark:text-slate-400">
                Detected <strong>{extracted.headers.length}</strong> columns and <strong>{extracted.rows.length}</strong> data rows
                {extracted.skippedDividers > 0 && ` · skipped ${extracted.skippedDividers} divider row(s)`}
                {extracted.skippedBlanks > 0 && ` · skipped ${extracted.skippedBlanks} blank row(s)`}.
              </div>
            )}

            {/* Quick preview table */}
            {extracted && extracted.rows.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-[#e0e5dc] dark:border-white/10">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#eaeee6] text-[#1e242b] dark:bg-slate-800/80 dark:text-slate-200">
                    <tr>
                      {extracted.headers.slice(0, 10).map((h) => (
                        <th key={h} className="whitespace-nowrap px-3 py-2 font-semibold">
                          {h}
                        </th>
                      ))}
                      {extracted.headers.length > 10 && (
                        <th className="whitespace-nowrap px-3 py-2 font-semibold text-[#5c6670]">
                          +{extracted.headers.length - 10} more
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e0e5dc] bg-white dark:divide-white/5 dark:bg-slate-900/40">
                    {extracted.rows.slice(0, 5).map((row, idx) => (
                      <tr key={idx}>
                        {extracted.headers.slice(0, 10).map((h) => (
                          <td key={h} className="max-w-[180px] truncate px-3 py-1.5 text-[#1e242b] dark:text-slate-300">
                            {row[h] || '—'}
                          </td>
                        ))}
                        {extracted.headers.length > 10 && <td className="px-3 py-1.5 text-[#5c6670]">…</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* STEP 2: Configure Combine Conditions */}
      {workbook && extracted && (
        <Card className="p-4 sm:p-5">
          <SectionHeader
            title="2. Combine Conditions & Column Mapping"
            subtitle="Choose how rows are joined, define multi-key fallback matching rules, and pick which columns to attach."
          />

          {/* Join Type */}
          <div className="mb-5">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#5c6670] dark:text-slate-400">
              Join Type
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {JOIN_TYPE_OPTIONS.map((opt) => {
                const active = joinType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setJoinType(opt.id)}
                    className={`rounded-xl border p-3 text-left transition-all ${
                      active
                        ? 'border-[#1e242b] bg-[#1e242b] text-white dark:border-sky-400/50 dark:bg-sky-500/20 dark:text-sky-100'
                        : 'border-[#e0e5dc] bg-white text-[#1e242b] hover:bg-[#eaeee6]/60 dark:border-white/10 dark:bg-slate-800/40 dark:text-slate-200'
                    }`}
                  >
                    <div className="text-xs font-bold">{opt.label}</div>
                    <div className={`mt-0.5 text-[11px] leading-snug ${active ? 'text-white/80 dark:text-sky-200/80' : 'text-[#5c6670] dark:text-slate-400'}`}>
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Match Rules Fallback Chain */}
          <div className="mb-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-[#5c6670] dark:text-slate-400">
                Match Rules (Tried in Order)
              </div>
              <Button size="sm" variant="secondary" onClick={addRule}>
                <Plus className="h-3.5 w-3.5" />
                Add Rule
              </Button>
            </div>

            <div className="space-y-2">
              {rules.map((rule, idx) => (
                <div
                  key={rule.id}
                  className="flex flex-wrap items-center gap-2 rounded-xl border border-[#e0e5dc] bg-[#eaeee6]/50 p-2.5 dark:border-white/10 dark:bg-slate-800/40"
                >
                  <Badge variant={idx === 0 ? 'blue' : 'default'}>#{idx + 1}</Badge>

                  <select
                    value={rule.baseKey}
                    onChange={(e) => updateRule(rule.id, { baseKey: e.target.value })}
                    className="rounded-lg border border-[#d4dacd] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1e242b] dark:border-white/15 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {baseKeys.map((k) => (
                      <option key={k.value} value={k.value}>
                        Base: {k.label}
                      </option>
                    ))}
                  </select>

                  <span className="text-xs font-bold text-[#5c6670]">↔</span>

                  <select
                    value={rule.secondaryKey}
                    onChange={(e) => updateRule(rule.id, { secondaryKey: e.target.value })}
                    className="max-w-[220px] rounded-lg border border-[#d4dacd] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1e242b] dark:border-white/15 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {extracted.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>

                  <select
                    value={rule.mode}
                    onChange={(e) => updateRule(rule.id, { mode: e.target.value as MatchMode })}
                    className="rounded-lg border border-[#d4dacd] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1e242b] dark:border-white/15 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {MATCH_MODE_OPTIONS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>

                  {rule.mode === 'fuzzy' && (
                    <div className="flex items-center gap-1.5 text-xs text-[#5c6670] dark:text-slate-300">
                      <input
                        type="range"
                        min={55}
                        max={98}
                        value={Math.round(rule.fuzzyThreshold * 100)}
                        onChange={(e) =>
                          updateRule(rule.id, { fuzzyThreshold: Number(e.target.value) / 100 })
                        }
                        className="w-20"
                      />
                      <span className="w-9 font-mono font-semibold">
                        {Math.round(rule.fuzzyThreshold * 100)}%
                      </span>
                    </div>
                  )}

                  <div className="ml-auto flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveRule(idx, -1)}
                      disabled={idx === 0}
                      className="rounded-lg p-1 text-[#5c6670] hover:bg-white disabled:opacity-30 dark:hover:bg-slate-700"
                      aria-label="Move rule up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveRule(idx, 1)}
                      disabled={idx === rules.length - 1}
                      className="rounded-lg p-1 text-[#5c6670] hover:bg-white disabled:opacity-30 dark:hover:bg-slate-700"
                      aria-label="Move rule down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeRule(rule.id)}
                      disabled={rules.length <= 1}
                      className="rounded-lg p-1 text-red-600 hover:bg-red-50 disabled:opacity-30 dark:hover:bg-red-500/15"
                      aria-label="Remove rule"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Conflict Resolution & Prefix */}
          <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#5c6670] dark:text-slate-400">
                When Same Column Already Exists
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {CONFLICT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setConflictPolicy(opt.value)}
                    title={opt.desc}
                    className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                      conflictPolicy === opt.value
                        ? 'border-[#5880da] bg-[#bcdbfa]/55 font-bold text-[#1e242b] dark:border-sky-400/50 dark:bg-sky-500/20 dark:text-sky-200'
                        : 'border-[#e0e5dc] bg-white font-medium text-[#5c6670] hover:bg-[#eaeee6]/50 dark:border-white/10 dark:bg-slate-800/40 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-[#5c6670] dark:text-slate-400">
                Optional Column Prefix
              </label>
              <input
                type="text"
                value={columnPrefix}
                onChange={(e) => setColumnPrefix(e.target.value)}
                placeholder="e.g. Details_"
                className="w-full rounded-xl border border-[#d4dacd] bg-white px-3 py-2 text-xs text-[#1e242b] dark:border-white/15 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Column Selection */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-[#5c6670] dark:text-slate-400">
                Columns to Attach ({selectedColumns.length}/{extracted.headers.length})
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5c6670]" />
                  <input
                    type="text"
                    value={colSearch}
                    onChange={(e) => setColSearch(e.target.value)}
                    placeholder="Filter columns..."
                    className="w-40 rounded-lg border border-[#d4dacd] bg-white py-1 pl-7 pr-2 text-xs dark:border-white/15 dark:bg-slate-800"
                  />
                </div>
                <Button size="sm" variant="secondary" onClick={() => setSelectedColumns([...extracted.headers])}>
                  All
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const rec = extracted.headers.filter((h) => RECOMMENDED_COL_RE.test(h));
                    setSelectedColumns(rec.length > 0 ? rec : [...extracted.headers]);
                  }}
                >
                  Recommended
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setSelectedColumns([])}>
                  Clear
                </Button>
              </div>
            </div>

            <div className="grid max-h-52 grid-cols-2 gap-1.5 overflow-y-auto rounded-xl border border-[#e0e5dc] bg-white/70 p-2.5 sm:grid-cols-3 lg:grid-cols-4 dark:border-white/10 dark:bg-slate-900/40">
              {filteredHeaders.map((h) => {
                const checked = selectedColumns.includes(h);
                return (
                  <label
                    key={h}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors ${
                      checked
                        ? 'bg-[#bcdbfa]/45 font-semibold text-[#1e242b] dark:bg-sky-500/20 dark:text-sky-100'
                        : 'text-[#5c6670] hover:bg-[#eaeee6] dark:text-slate-400 dark:hover:bg-slate-800'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleColumn(h)}
                    />
                    <span className="truncate">{h}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </Card>
      )}

      {/* STEP 3: Review Matches & Resolve Unmatched Records */}
      {workbook && extracted && preview && (
        <Card className="p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <SectionHeader
              title="3. Review Matches & Resolve Unmatched Records"
              subtitle="Inspect auto-matched pairs and decide what to do for every record where no match was found."
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                exportUnmatchedReportCsv(
                  dataset.students,
                  extracted.rows,
                  extracted.headers,
                  preview,
                )
              }
            >
              <Download className="h-3.5 w-3.5" />
              Unmatched Report CSV
            </Button>
          </div>

          {/* KPI Summary (Clickable) */}
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => setReviewTab('matched')}
              className={`cursor-pointer rounded-2xl border p-3 text-left transition-all hover:shadow-sm ${
                reviewTab === 'matched'
                  ? 'border-emerald-400 bg-emerald-50 ring-2 ring-emerald-300/60 dark:border-emerald-400/50 dark:bg-emerald-500/20'
                  : 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/25 dark:bg-emerald-500/10'
              }`}
            >
              <div className="text-[11px] font-semibold uppercase text-emerald-800 dark:text-emerald-300">
                Matched
              </div>
              <div className="text-2xl font-bold text-emerald-900 dark:text-emerald-100">
                {preview.matched.length + uniqueManualLinkCount}
              </div>
              <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                {uniqueManualLinkCount > 0
                  ? `+${uniqueManualLinkCount} manual · click to view`
                  : 'Click to inspect'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setReviewTab('unmatched_base')}
              className={`cursor-pointer rounded-2xl border p-3 text-left transition-all hover:shadow-sm ${
                reviewTab === 'unmatched_base'
                  ? 'border-amber-400 bg-amber-50 ring-2 ring-amber-300/60 dark:border-amber-400/50 dark:bg-amber-500/20'
                  : 'border-amber-200 bg-amber-50/70 dark:border-amber-500/25 dark:bg-amber-500/10'
              }`}
            >
              <div className="text-[11px] font-semibold uppercase text-amber-800 dark:text-amber-300">
                Unmatched Base
              </div>
              <div className="text-2xl font-bold text-amber-900 dark:text-amber-100">
                {preview.unmatchedBase.length}
              </div>
              <div className="text-[11px] text-amber-700 dark:text-amber-300">
                {skippedBaseCount} skipped · click to resolve
              </div>
            </button>

            <button
              type="button"
              onClick={() => setReviewTab('unmatched_sec')}
              className={`cursor-pointer rounded-2xl border p-3 text-left transition-all hover:shadow-sm ${
                reviewTab === 'unmatched_sec'
                  ? 'border-sky-400 bg-sky-50 ring-2 ring-sky-300/60 dark:border-sky-400/50 dark:bg-sky-500/20'
                  : 'border-sky-200 bg-sky-50/70 dark:border-sky-500/25 dark:bg-sky-500/10'
              }`}
            >
              <div className="text-[11px] font-semibold uppercase text-sky-800 dark:text-sky-300">
                Unmatched File
              </div>
              <div className="text-2xl font-bold text-sky-900 dark:text-sky-100">
                {preview.unmatchedSecondary.length}
              </div>
              <div className="text-[11px] text-sky-700 dark:text-sky-300">
                {addedNewCount} add · {skippedSecCount} skip · click to view
              </div>
            </button>

            <button
              type="button"
              onClick={() => setShowDuplicatesPanel((v) => !v)}
              className={`cursor-pointer rounded-2xl border p-3 text-left transition-all hover:shadow-sm ${
                showDuplicatesPanel
                  ? 'border-[#5880da] bg-[#bcdbfa]/45 ring-2 ring-[#5880da]/35 dark:border-sky-400/50 dark:bg-sky-500/20'
                  : 'border-[#e0e5dc] bg-[#eaeee6]/70 dark:border-white/10 dark:bg-slate-800/60'
              }`}
            >
              <div className="text-[11px] font-semibold uppercase text-[#5c6670] dark:text-slate-400">
                Duplicate Keys
              </div>
              <div className="text-2xl font-bold text-[#1e242b] dark:text-slate-100">
                {preview.duplicateBaseCount + preview.duplicateSecondaryCount}
              </div>
              <div className="text-[11px] text-[#5c6670] dark:text-slate-400">
                Base {preview.duplicateBaseCount} · File {preview.duplicateSecondaryCount} · click to view
              </div>
            </button>
          </div>

          {showDuplicatesPanel && (
            <div className="mb-4 rounded-2xl border border-[#a9ccf5] bg-[#bcdbfa]/20 p-3.5 dark:border-sky-400/30 dark:bg-sky-500/10">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#1e242b] dark:text-sky-100">
                  Duplicated Records ({preview.duplicateKeys.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setShowDuplicatesPanel(false)}
                  className="rounded-lg p-1 text-[#5c6670] hover:bg-white/60 dark:hover:bg-slate-800"
                  aria-label="Close duplicated records"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {preview.duplicateKeys.length === 0 ? (
                <div className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  No duplicated records found.
                </div>
              ) : (
                <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                  {preview.duplicateKeys.map((grp, idx) => (
                    <div
                      key={`${grp.source}-${grp.keyValue}-${idx}`}
                      className="rounded-xl border border-[#e0e5dc] bg-white p-2.5 text-xs dark:border-white/10 dark:bg-slate-900/60"
                    >
                      <div className="mb-1.5 flex flex-wrap items-center gap-2">
                        <Badge variant={grp.source === 'base' ? 'amber' : 'blue'}>
                          {grp.source === 'base' ? 'Result PDF' : 'Connected File'}
                        </Badge>
                        <span className="font-mono font-bold text-[#1e242b] dark:text-slate-100">
                          {grp.keyValue}
                        </span>
                      </div>
                      <ul className="space-y-1 pl-1">
                        {grp.entries.map((e) => (
                          <li key={e.index} className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="font-medium text-[#1e242b] dark:text-slate-200">{e.label}</span>
                            <span className="text-[#5c6670] dark:text-slate-400">{e.subLabel}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tabs + Search */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setReviewTab('unmatched_base')}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  reviewTab === 'unmatched_base'
                    ? 'bg-[#1e242b] text-white dark:bg-sky-500/25 dark:text-sky-100'
                    : 'bg-[#eaeee6] text-[#5c6670] dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                Unmatched Base ({preview.unmatchedBase.length})
              </button>
              <button
                type="button"
                onClick={() => setReviewTab('unmatched_sec')}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  reviewTab === 'unmatched_sec'
                    ? 'bg-[#1e242b] text-white dark:bg-sky-500/25 dark:text-sky-100'
                    : 'bg-[#eaeee6] text-[#5c6670] dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                Unmatched Connected ({preview.unmatchedSecondary.length})
              </button>
              <button
                type="button"
                onClick={() => setReviewTab('matched')}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  reviewTab === 'matched'
                    ? 'bg-[#1e242b] text-white dark:bg-sky-500/25 dark:text-sky-100'
                    : 'bg-[#eaeee6] text-[#5c6670] dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                Matched ({preview.matched.length})
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5c6670]" />
              <input
                type="text"
                value={reviewSearch}
                onChange={(e) => setReviewSearch(e.target.value)}
                placeholder="Search records..."
                className="w-52 rounded-xl border border-[#d4dacd] bg-white py-1.5 pl-8 pr-3 text-xs dark:border-white/15 dark:bg-slate-800"
              />
            </div>
          </div>

          {/* Unmatched Base Tab */}
          {reviewTab === 'unmatched_base' && (
            <div className="space-y-2">
              {preview.unmatchedBase.length > 0 && (() => {
                const counts: Record<UnmatchedBaseReason, number> = {
                  WITHDRAWN: 0,
                  ATKT_OR_OLD_BATCH: 0,
                  FAIL_BACKLOG: 0,
                  ABSENT: 0,
                  REGULAR_MISSING: 0,
                };
                for (const u of preview.unmatchedBase) counts[u.reason]++;
                const reasonPills: Array<{ id: UnmatchedBaseReason; label: string; badge: 'amber' | 'blue' | 'red' | 'default' }> = [
                  { id: 'WITHDRAWN', label: 'Withdrawn', badge: 'amber' },
                  { id: 'ATKT_OR_OLD_BATCH', label: 'ATKT / Old Batch', badge: 'blue' },
                  { id: 'FAIL_BACKLOG', label: 'Fail / Backlog', badge: 'red' },
                  { id: 'ABSENT', label: 'Absent', badge: 'amber' },
                  { id: 'REGULAR_MISSING', label: 'Regular (Check)', badge: 'default' },
                ];
                return (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#e0e5dc] bg-white/70 px-3 py-2 text-xs dark:border-white/10 dark:bg-slate-800/40">
                      <span className="mr-1 font-semibold text-[#5c6670] dark:text-slate-300">
                        Why unmatched?
                      </span>
                      <button
                        type="button"
                        onClick={() => setUnmatchedReasonFilter('ALL')}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                          unmatchedReasonFilter === 'ALL'
                            ? 'bg-[#1e242b] text-white dark:bg-sky-500/30 dark:text-sky-100'
                            : 'bg-[#eaeee6] text-[#5c6670] dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        All ({preview.unmatchedBase.length})
                      </button>
                      {reasonPills.map((p) =>
                        counts[p.id] > 0 ? (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setUnmatchedReasonFilter(p.id)}
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                              unmatchedReasonFilter === p.id
                                ? 'bg-[#5880da] text-white dark:bg-sky-500/40 dark:text-white'
                                : 'bg-[#eaeee6] text-[#1e242b] hover:bg-[#bcdbfa]/60 dark:bg-slate-900 dark:text-slate-200'
                            }`}
                          >
                            {p.label} ({counts[p.id]})
                          </button>
                        ) : null,
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#eaeee6]/60 px-3 py-2 text-xs dark:bg-slate-800/40">
                      <span className="font-semibold text-[#5c6670] dark:text-slate-300">Bulk action:</span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const next: Record<number, BaseUnmatchedAction> = {};
                          preview.unmatchedBase.forEach((u) => { next[u.baseIndex] = { type: 'keep_as_is' }; });
                          setBaseDecisions(next);
                        }}
                      >
                        Keep All as-is
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const next: Record<number, BaseUnmatchedAction> = {};
                          preview.unmatchedBase.forEach((u) => { next[u.baseIndex] = { type: 'skip' }; });
                          setBaseDecisions(next);
                        }}
                      >
                        Skip All
                      </Button>
                      {counts.WITHDRAWN > 0 && (
                        <>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              setBaseDecisions((prev) => {
                                const next = { ...prev };
                                preview.unmatchedBase
                                  .filter((u) => u.reason === 'WITHDRAWN')
                                  .forEach((u) => { next[u.baseIndex] = { type: 'keep_as_withdrawn' }; });
                                return next;
                              })
                            }
                          >
                            Keep Withdrawn ({counts.WITHDRAWN})
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              setBaseDecisions((prev) => {
                                const next = { ...prev };
                                preview.unmatchedBase
                                  .filter((u) => u.reason === 'WITHDRAWN')
                                  .forEach((u) => { next[u.baseIndex] = { type: 'skip' }; });
                                return next;
                              })
                            }
                          >
                            Skip Withdrawn ({counts.WITHDRAWN})
                          </Button>
                        </>
                      )}
                      {counts.ATKT_OR_OLD_BATCH > 0 && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            setBaseDecisions((prev) => {
                              const next = { ...prev };
                              preview.unmatchedBase
                                .filter((u) => u.reason === 'ATKT_OR_OLD_BATCH')
                                .forEach((u) => { next[u.baseIndex] = { type: 'keep_as_atkt' }; });
                              return next;
                            })
                          }
                        >
                          Keep as ATKT ({counts.ATKT_OR_OLD_BATCH})
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })()}

              {preview.unmatchedBase.length === 0 ? (
                <div className="rounded-xl bg-emerald-50/70 p-4 text-center text-xs font-medium text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
                  Every student in your base dataset matched a record!
                </div>
              ) : (
                <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                  {preview.unmatchedBase
                    .filter((entry) => {
                      if (unmatchedReasonFilter !== 'ALL' && entry.reason !== unmatchedReasonFilter) return false;
                      if (!q) return true;
                      const s = dataset.students[entry.baseIndex];
                      return `${s.name} ${s.seatNo} ${s.spId} ${entry.reasonLabel}`.toLowerCase().includes(q);
                    })
                    .slice(0, 120)
                    .map((entry) => {
                      const stu = dataset.students[entry.baseIndex];
                      const decision = baseDecisions[entry.baseIndex] ?? { type: 'keep_as_is' };
                      const keyField = primaryRule?.baseKey ?? 'spId';
                      const keyVal =
                        baseKeyOverrides[entry.baseIndex]?.[keyField] ?? getBaseFieldValue(stu, keyField);
                      const reasonVariant =
                        entry.reason === 'WITHDRAWN' || entry.reason === 'ABSENT'
                          ? 'amber'
                          : entry.reason === 'ATKT_OR_OLD_BATCH'
                            ? 'blue'
                            : entry.reason === 'FAIL_BACKLOG'
                              ? 'red'
                              : 'default';

                      return (
                        <div
                          key={entry.baseIndex}
                          className="rounded-xl border border-[#e0e5dc] bg-white p-3 dark:border-white/10 dark:bg-slate-900/50"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-[200px] flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-[#1e242b] dark:text-slate-100">
                                  {stu.name}
                                </span>
                                <Badge>{stu.seatNo}</Badge>
                                <Badge variant="blue">{stu.group}</Badge>
                                <Badge variant={reasonVariant}>{entry.reasonLabel}</Badge>
                                {decision.type === 'manual_link' && (
                                  <Badge variant="lime">Manually Linked</Badge>
                                )}
                                {decision.type === 'keep_as_atkt' && (
                                  <Badge variant="blue">Keep as ATKT</Badge>
                                )}
                                {decision.type === 'keep_as_withdrawn' && (
                                  <Badge variant="amber">Keep as Withdrawn</Badge>
                                )}
                                {decision.type === 'skip' && <Badge variant="red">Will Skip</Badge>}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#5c6670] dark:text-slate-400">
                                <span>SP ID: {stu.spId || '—'}</span>
                                <span>·</span>
                                <span className="flex items-center gap-1">
                                  Edit {keyField}:
                                  <input
                                    type="text"
                                    value={keyVal}
                                    onChange={(e) =>
                                      setBaseKeyOverrides((prev) => ({
                                        ...prev,
                                        [entry.baseIndex]: {
                                          ...(prev[entry.baseIndex] ?? {}),
                                          [keyField]: e.target.value,
                                        },
                                      }))
                                    }
                                    className="w-32 rounded border border-[#d4dacd] bg-[#f7f9f5] px-1.5 py-0.5 text-xs text-[#1e242b] dark:border-white/15 dark:bg-slate-800 dark:text-slate-100"
                                  />
                                </span>
                              </div>
                            </div>

                            {/* Action Selector */}
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                value={decision.type === 'manual_link' ? `link:${decision.secIndex}` : decision.type}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val === 'keep_as_is') {
                                    setBaseDecisions((prev) => ({ ...prev, [entry.baseIndex]: { type: 'keep_as_is' } }));
                                  } else if (val === 'keep_as_atkt') {
                                    setBaseDecisions((prev) => ({ ...prev, [entry.baseIndex]: { type: 'keep_as_atkt' } }));
                                  } else if (val === 'keep_as_withdrawn') {
                                    setBaseDecisions((prev) => ({ ...prev, [entry.baseIndex]: { type: 'keep_as_withdrawn' } }));
                                  } else if (val === 'skip') {
                                    setBaseDecisions((prev) => ({ ...prev, [entry.baseIndex]: { type: 'skip' } }));
                                  } else if (val.startsWith('link:')) {
                                    const secIdx = Number(val.slice(5));
                                    setBaseDecisions((prev) => ({
                                      ...prev,
                                      [entry.baseIndex]: { type: 'manual_link', secIndex: secIdx },
                                    }));
                                  }
                                }}
                                className="rounded-lg border border-[#d4dacd] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1e242b] dark:border-white/15 dark:bg-slate-800 dark:text-slate-100"
                              >
                                <option value="keep_as_is">Keep as-is (blank extra)</option>
                                <option value="keep_as_atkt">Keep as ATKT</option>
                                <option value="keep_as_withdrawn">Keep as Withdrawn</option>
                                <option value="skip">Skip / Remove row</option>
                                {decision.type === 'manual_link' && (
                                  <option value={`link:${decision.secIndex}`}>
                                    Linked: {secNameCol ? extracted.rows[decision.secIndex]?.[secNameCol] : `Row ${decision.secIndex + 1}`}
                                  </option>
                                )}
                                <optgroup label="Link to unmatched row...">
                                  {preview.unmatchedSecondary.slice(0, 50).map((u) => (
                                    <option key={u.secIndex} value={`link:${u.secIndex}`}>
                                      {secNameCol ? extracted.rows[u.secIndex]?.[secNameCol] || `Row ${u.secIndex + 1}` : `Row ${u.secIndex + 1}`}
                                      {secIdCol && extracted.rows[u.secIndex]?.[secIdCol] ? ` (${extracted.rows[u.secIndex][secIdCol]})` : ''}
                                    </option>
                                  ))}
                                </optgroup>
                              </select>
                            </div>
                          </div>

                          {/* Suggested Candidates */}
                          {entry.suggestions.length > 0 && decision.type !== 'manual_link' && (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#e0e5dc]/70 pt-2 dark:border-white/5">
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5880da] dark:text-sky-400">
                                <Sparkles className="h-3 w-3" /> Suggestions:
                              </span>
                              {entry.suggestions.map((cand) => (
                                <button
                                  key={cand.index}
                                  type="button"
                                  onClick={() =>
                                    setBaseDecisions((prev) => ({
                                      ...prev,
                                      [entry.baseIndex]: { type: 'manual_link', secIndex: cand.index },
                                    }))
                                  }
                                  className="inline-flex items-center gap-1 rounded-full border border-[#a9ccf5] bg-[#bcdbfa]/35 px-2.5 py-0.5 text-[11px] font-medium text-[#1e242b] hover:bg-[#bcdbfa]/70 dark:border-sky-400/30 dark:bg-sky-500/15 dark:text-sky-200"
                                >
                                  <Check className="h-3 w-3" />
                                  {cand.label} ({cand.reason})
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {/* Unmatched Secondary Tab */}
          {reviewTab === 'unmatched_sec' && (
            <div className="space-y-2">
              {preview.unmatchedSecondary.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#eaeee6]/60 px-3 py-2 text-xs dark:bg-slate-800/40">
                  <span className="font-semibold text-[#5c6670] dark:text-slate-300">Bulk action:</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const next: Record<number, SecondaryUnmatchedAction> = {};
                      preview.unmatchedSecondary.forEach((u) => { next[u.secIndex] = { type: 'add_new' }; });
                      setSecDecisions(next);
                    }}
                  >
                    Add All as New Rows
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const next: Record<number, SecondaryUnmatchedAction> = {};
                      preview.unmatchedSecondary.forEach((u) => { next[u.secIndex] = { type: 'skip' }; });
                      setSecDecisions(next);
                    }}
                  >
                    Skip All
                  </Button>
                </div>
              )}

              {preview.unmatchedSecondary.length === 0 ? (
                <div className="rounded-xl bg-emerald-50/70 p-4 text-center text-xs font-medium text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
                  Every row in the connected file matched a base student!
                </div>
              ) : (
                <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                  {preview.unmatchedSecondary
                    .filter((entry) => {
                      if (!q) return true;
                      const row = extracted.rows[entry.secIndex];
                      return Object.values(row).join(' ').toLowerCase().includes(q);
                    })
                    .slice(0, 120)
                    .map((entry) => {
                      const row = extracted.rows[entry.secIndex];
                      const decision =
                        secDecisions[entry.secIndex] ??
                        (joinType === 'full' || joinType === 'right' || joinType === 'append'
                          ? { type: 'add_new' }
                          : { type: 'skip' });
                      const keyField = primaryRule?.secondaryKey ?? secIdCol;
                      const keyVal = secKeyOverrides[entry.secIndex]?.[keyField] ?? row[keyField] ?? '';

                      return (
                        <div
                          key={entry.secIndex}
                          className="rounded-xl border border-[#e0e5dc] bg-white p-3 dark:border-white/10 dark:bg-slate-900/50"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-[200px] flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-[#1e242b] dark:text-slate-100">
                                  {secNameCol ? row[secNameCol] || `Row #${entry.secIndex + 1}` : `Row #${entry.secIndex + 1}`}
                                </span>
                                {secIdCol && row[secIdCol] && <Badge>{row[secIdCol]}</Badge>}
                                {decision.type === 'add_new' && <Badge variant="blue">Will Add New</Badge>}
                                {decision.type === 'manual_link' && <Badge variant="lime">Manually Linked</Badge>}
                                {decision.type === 'skip' && <Badge>Will Skip</Badge>}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#5c6670] dark:text-slate-400">
                                {keyField && (
                                  <span className="flex items-center gap-1">
                                    Edit {keyField}:
                                    <input
                                      type="text"
                                      value={keyVal}
                                      onChange={(e) =>
                                        setSecKeyOverrides((prev) => ({
                                          ...prev,
                                          [entry.secIndex]: {
                                            ...(prev[entry.secIndex] ?? {}),
                                            [keyField]: e.target.value,
                                          },
                                        }))
                                      }
                                      className="w-32 rounded border border-[#d4dacd] bg-[#f7f9f5] px-1.5 py-0.5 text-xs text-[#1e242b] dark:border-white/15 dark:bg-slate-800 dark:text-slate-100"
                                    />
                                  </span>
                                )}
                              </div>
                            </div>

                            <select
                              value={decision.type === 'manual_link' ? `link:${decision.baseIndex}` : decision.type}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === 'skip') {
                                  setSecDecisions((prev) => ({ ...prev, [entry.secIndex]: { type: 'skip' } }));
                                } else if (val === 'add_new') {
                                  setSecDecisions((prev) => ({ ...prev, [entry.secIndex]: { type: 'add_new' } }));
                                } else if (val.startsWith('link:')) {
                                  const bIdx = Number(val.slice(5));
                                  setSecDecisions((prev) => ({
                                    ...prev,
                                    [entry.secIndex]: { type: 'manual_link', baseIndex: bIdx },
                                  }));
                                }
                              }}
                              className="rounded-lg border border-[#d4dacd] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1e242b] dark:border-white/15 dark:bg-slate-800 dark:text-slate-100"
                            >
                              <option value="skip">Skip (do not add)</option>
                              <option value="add_new">Add as new row</option>
                              {decision.type === 'manual_link' && (
                                <option value={`link:${decision.baseIndex}`}>
                                  Linked: {dataset.students[decision.baseIndex]?.name}
                                </option>
                              )}
                              <optgroup label="Link to unmatched base student...">
                                {preview.unmatchedBase.slice(0, 50).map((u) => (
                                  <option key={u.baseIndex} value={`link:${u.baseIndex}`}>
                                    {dataset.students[u.baseIndex]?.name} ({dataset.students[u.baseIndex]?.seatNo})
                                  </option>
                                ))}
                              </optgroup>
                            </select>
                          </div>

                          {entry.suggestions.length > 0 && decision.type !== 'manual_link' && (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#e0e5dc]/70 pt-2 dark:border-white/5">
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5880da] dark:text-sky-400">
                                <Sparkles className="h-3 w-3" /> Suggestions:
                              </span>
                              {entry.suggestions.map((cand) => (
                                <button
                                  key={cand.index}
                                  type="button"
                                  onClick={() =>
                                    setSecDecisions((prev) => ({
                                      ...prev,
                                      [entry.secIndex]: { type: 'manual_link', baseIndex: cand.index },
                                    }))
                                  }
                                  className="inline-flex items-center gap-1 rounded-full border border-[#a9ccf5] bg-[#bcdbfa]/35 px-2.5 py-0.5 text-[11px] font-medium text-[#1e242b] hover:bg-[#bcdbfa]/70 dark:border-sky-400/30 dark:bg-sky-500/15 dark:text-sky-200"
                                >
                                  <Check className="h-3 w-3" />
                                  {cand.label} ({cand.reason})
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {/* Matched Tab */}
          {reviewTab === 'matched' && (() => {
            const checkCount = preview.matched.filter((m) => m.hasNameConflict || m.score < 0.99).length;
            const rowsToShow = preview.matched.filter((m) => {
              if (matchedFilter === 'CHECK' && !m.hasNameConflict && m.score >= 0.99) return false;
              if (!q) return true;
              const s = dataset.students[m.baseIndex];
              const r = extracted.rows[m.secIndex];
              const sName = secNameCol ? r[secNameCol] ?? '' : '';
              return `${s.name} ${s.seatNo} ${s.spId} ${sName} ${m.ruleLabel}`.toLowerCase().includes(q);
            });
            return (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setMatchedFilter('ALL')}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                      matchedFilter === 'ALL'
                        ? 'bg-[#1e242b] text-white dark:bg-sky-500/30 dark:text-sky-100'
                        : 'bg-[#eaeee6] text-[#5c6670] dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    All Matched ({preview.matched.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMatchedFilter('CHECK')}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                      matchedFilter === 'CHECK'
                        ? 'bg-amber-500 text-white'
                        : checkCount > 0
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                          : 'bg-[#eaeee6] text-[#5c6670] dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    Needs Check ({checkCount})
                  </button>
                </div>

                <div className="max-h-[420px] overflow-auto rounded-xl border border-[#e0e5dc] dark:border-white/10">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-[#eaeee6] text-[#1e242b] dark:bg-slate-800 dark:text-slate-200">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Base Student</th>
                        <th className="px-3 py-2 font-semibold">Connected Row</th>
                        <th className="px-3 py-2 font-semibold">Matched By</th>
                        <th className="px-3 py-2 font-semibold">Name Check</th>
                        <th className="px-3 py-2 font-semibold">Confidence</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e0e5dc] bg-white dark:divide-white/5 dark:bg-slate-900/40">
                      {rowsToShow.slice(0, 200).map((m) => {
                        const s = dataset.students[m.baseIndex];
                        const r = extracted.rows[m.secIndex];
                        const nameSimPct = m.nameSim !== null && m.nameSim !== undefined ? Math.round(m.nameSim * 100) : null;
                        return (
                          <tr
                            key={`${m.baseIndex}-${m.secIndex}`}
                            className={m.hasNameConflict ? 'bg-amber-50/70 dark:bg-amber-500/10' : ''}
                          >
                            <td className="px-3 py-2">
                              <div className="font-semibold text-[#1e242b] dark:text-slate-100">{s.name}</div>
                              <div className="text-[11px] text-[#5c6670]">
                                Seat {s.seatNo} · SP ID {s.spId || '—'} · {s.group}
                              </div>
                            </td>
                            <td className="px-3 py-2">
                              <div className="font-medium text-[#1e242b] dark:text-slate-200">
                                {secNameCol ? r[secNameCol] || `Row ${m.secIndex + 1}` : `Row ${m.secIndex + 1}`}
                              </div>
                              <div className="text-[11px] text-[#5c6670]">
                                Key: {m.secKeyVal || '—'}
                                {r.DIVISION ? ` · ${r.DIVISION}` : ''}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-[#5c6670] dark:text-slate-300">{m.ruleLabel}</td>
                            <td className="px-3 py-2">
                              {nameSimPct === null ? (
                                <span className="text-[#9ca3af]">—</span>
                              ) : m.hasNameConflict ? (
                                <Badge variant="amber">Check Name ({nameSimPct}%)</Badge>
                              ) : (
                                <Badge variant="lime">{nameSimPct}% match</Badge>
                              )}
                            </td>
                            <td className="px-3 py-2">
                              <Badge variant={m.score >= 0.99 && !m.hasNameConflict ? 'lime' : m.score >= 0.85 ? 'blue' : 'amber'}>
                                {Math.round(m.score * 100)}%
                              </Badge>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </Card>
      )}

      {/* STEP 4: Apply & Export */}
      {workbook && extracted && preview && (
        <Card className="p-4 sm:p-5">
          <SectionHeader
            title="4. Apply & Export Combined Data"
            subtitle="Apply immediately to view connected columns inside Student Profile and Students table, or download as CSV / Excel."
          />

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={handleApplyToApp} disabled={selectedColumns.length === 0}>
              <CheckCircle2 className="h-4 w-4" />
              Apply Combined Dataset to App
            </Button>
            <Button variant="secondary" onClick={handleExportCsv}>
              <Download className="h-4 w-4" />
              Download Combined CSV
            </Button>
            <Button variant="secondary" onClick={() => void handleExportExcel()}>
              <FileSpreadsheet className="h-4 w-4" />
              Download Combined Excel (.xlsx)
            </Button>
            {(preview.unmatchedBase.length > 0 || preview.unmatchedSecondary.length > 0) && (
              <span className="inline-flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                Unmatched rows follow your actions selected in Step 3.
              </span>
            )}
            {Object.keys(baseDecisions).length + Object.keys(secDecisions).length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setBaseDecisions({});
                  setSecDecisions({});
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#5c6670] hover:text-[#1e242b] dark:text-slate-400"
              >
                <X className="h-3 w-3" /> Reset decisions
              </button>
            )}
          </div>
        </Card>
      )}

      {/* Quick link to the dedicated Connected Analysis section */}
      {(dataset.summary.extraColumns?.length ?? 0) > 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="text-xs text-[#5c6670] dark:text-slate-300">
            <strong className="text-[#1e242b] dark:text-slate-100">Connected Data Analysis</strong> is now in its own dedicated section for Gender-wise, Category-wise, Blood Group, Cross-Tab, and custom column breakdowns.
          </div>
          <Button size="sm" onClick={() => onNavigate('connected_analysis')}>
            Open Connected Analysis
          </Button>
        </Card>
      )}
      {/* Apply Confirmation Modal Popup */}
      <Modal
        open={applyModalData !== null}
        title="Combined Dataset Applied!"
        onClose={() => setApplyModalData(null)}
        maxWidth="max-w-lg"
      >
        {applyModalData && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <div className="font-bold">All sections updated successfully!</div>
                <div className="text-xs opacity-90">
                  Your connected columns are now active across Student Profile, Connected Analysis, and Exports.
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-center sm:grid-cols-3">
              <div className="rounded-xl border border-[#e0e5dc] bg-[#f7f9f5] p-3 dark:border-white/10 dark:bg-slate-800/60">
                <div className="text-[11px] font-semibold uppercase text-[#5c6670] dark:text-slate-400">
                  Total Students
                </div>
                <div className="text-xl font-bold text-[#1e242b] dark:text-slate-100">
                  {applyModalData.totalRows}
                </div>
              </div>
              <div className="rounded-xl border border-[#e0e5dc] bg-[#f7f9f5] p-3 dark:border-white/10 dark:bg-slate-800/60">
                <div className="text-[11px] font-semibold uppercase text-[#5c6670] dark:text-slate-400">
                  Matched
                </div>
                <div className="text-xl font-bold text-emerald-700 dark:text-emerald-400">
                  {applyModalData.matchedCount}
                </div>
              </div>
              <div className="rounded-xl border border-[#e0e5dc] bg-[#f7f9f5] p-3 dark:border-white/10 dark:bg-slate-800/60">
                <div className="text-[11px] font-semibold uppercase text-[#5c6670] dark:text-slate-400">
                  Extra Columns
                </div>
                <div className="text-xl font-bold text-[#5880da] dark:text-sky-400">
                  {applyModalData.attachedCols}
                </div>
              </div>
            </div>

            {(applyModalData.atktCount > 0 || applyModalData.withdrawnCount > 0 || applyModalData.skippedCount > 0) && (
              <div className="flex flex-wrap gap-2 text-xs">
                {applyModalData.atktCount > 0 && (
                  <Badge variant="blue">{applyModalData.atktCount} marked ATKT</Badge>
                )}
                {applyModalData.withdrawnCount > 0 && (
                  <Badge variant="amber">{applyModalData.withdrawnCount} marked Withdrawn</Badge>
                )}
                {applyModalData.skippedCount > 0 && (
                  <Badge variant="red">{applyModalData.skippedCount} skipped</Badge>
                )}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 border-t border-[#e0e5dc] pt-3 dark:border-white/10">
              <Button variant="secondary" size="sm" onClick={() => setApplyModalData(null)}>
                Stay Here
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setApplyModalData(null);
                  onNavigate('students');
                }}
              >
                View Students
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setApplyModalData(null);
                  onNavigate('connected_analysis');
                }}
              >
                Open Connected Analysis
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
