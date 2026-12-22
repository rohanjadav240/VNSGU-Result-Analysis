import React, { useRef, useState } from 'react';
import {
  UploadCloud,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Trash2,
  FileSpreadsheet,
  ArrowRight,
  ShieldCheck,
  Download,
  FileText,
  Check,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { useFilters } from '../context/FilterContext';
import { BUNDLED_DATASETS } from '../lib/data/bundledDatasets';
import { Button, Card, ProgressBar } from '../components/ui';
import { parsedDatasetToCsv } from '../lib/parser/pdfParser';
import type { AppPage } from '../types/filters';

export function UploadPage({ onNavigate }: { onNavigate: (page: AppPage) => void }) {
  const {
    dataset,
    activeSourceId,
    loading,
    progress,
    progressLabel,
    error,
    loadFile,
    loadBundledDataset,
    clearData,
  } = useData();
  const { resetFilters } = useFilters();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleLoadBundled = async (id: string) => {
    resetFilters();
    const parsed = await loadBundledDataset(id);
    if (parsed?.summary.valid) {
      onNavigate('dashboard');
    }
  };

  const handleFile = async (file: File | undefined | null) => {
    if (!file) return;
    resetFilters();
    await loadFile(file);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    handleFile(e.dataTransfer.files?.[0]);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Upload University Result File
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Supports university result PDF (`.pdf`, VNSGU ledger), Excel (`.xlsx`, sheet "All Records"), and CSV (`.csv`) files.
          </p>
        </div>
        {dataset && (
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              clearData();
              resetFilters();
              if (inputRef.current) inputRef.current.value = '';
            }}
          >
            <Trash2 className="h-4 w-4" />
            Clear data
          </Button>
        )}
      </div>

      {/* Built-in Result PDFs */}
      <Card className="p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Built-in Result PDFs
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pre-loaded datasets included with this site — click to switch instantly.
            </p>
          </div>
          {activeSourceId === 'manual' && (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
              Using Manual Upload
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {BUNDLED_DATASETS.map((item) => {
            const isActive = activeSourceId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={loading}
                onClick={() => void handleLoadBundled(item.id)}
                className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-all disabled:opacity-60 ${
                  isActive
                    ? 'border-blue-500 bg-blue-50/70 ring-1 ring-blue-500/30 dark:border-blue-500 dark:bg-blue-950/30'
                    : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60 dark:hover:border-blue-600 dark:hover:bg-slate-800'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`rounded-lg p-2 ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.label}
                    </div>
                    <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {item.fileName}
                    </div>
                  </div>
                </div>
                {isActive ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                    <Check className="h-3 w-3" />
                    Active
                  </span>
                ) : (
                  <span className="shrink-0 text-xs font-semibold text-blue-600 dark:text-blue-400">
                    Load →
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Dropzone */}
      <Card
        className={`relative border-2 border-dashed p-5 text-center transition-colors sm:p-10 ${
          dragOver
            ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
            : 'border-slate-300 hover:border-blue-400 dark:border-slate-700 dark:hover:border-blue-500'
        }`}
      >
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          className="flex flex-col items-center"
        >
          <div className="mb-4 rounded-2xl bg-blue-50 p-4 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400">
            <UploadCloud className="h-10 w-10" />
          </div>
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Drag and drop your `.pdf`, `.xlsx`, or `.csv` file here
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            All parsing happens locally inside your browser — zero uploads to any server.
          </p>

          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <Button
            variant="primary"
            className="mt-5"
            onClick={() => inputRef.current?.click()}
            disabled={loading}
          >
            <FileSpreadsheet className="h-4 w-4" />
            Choose File
          </Button>

          <div className="mt-5 flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
            <ShieldCheck className="h-4 w-4" />
            100% client-side privacy guarantee
          </div>
        </div>
      </Card>

      {/* Progress */}
      {loading && (
        <Card className="p-5">
          <ProgressBar value={progress} label={progressLabel || 'Processing...'} />
        </Card>
      )}

      {/* Hard error */}
      {error && (
        <Card className="border-red-300 bg-red-50 p-5 dark:border-red-800 dark:bg-red-950/30">
          <div className="flex items-start gap-3">
            <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
            <div>
              <h3 className="text-sm font-semibold text-red-800 dark:text-red-300">
                Could not load file
              </h3>
              <p className="mt-1 text-sm text-red-700 dark:text-red-200">{error}</p>
            </div>
          </div>
        </Card>
      )}

      {/* Validation summary */}
      {dataset && (
        <Card className="p-6">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center dark:border-slate-700">
            <div className="flex items-center gap-3">
              {dataset.summary.valid ? (
                <CheckCircle2 className="h-7 w-7 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <XCircle className="h-7 w-7 text-red-600 dark:text-red-400" />
              )}
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {dataset.summary.fileName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sheet: {dataset.summary.sheetName} · {dataset.summary.totalColumns} columns ·{' '}
                  {dataset.summary.totalRows} student rows
                </p>
              </div>
            </div>

            {dataset.summary.valid && (
              <div className="flex flex-wrap items-center gap-2">
                {dataset.summary.fileType === 'pdf' && (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      const csv = parsedDatasetToCsv(dataset);
                      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      const baseName = dataset.summary.fileName.replace(/\.pdf$/i, '');
                      a.href = url;
                      a.download = `${baseName}_extracted.csv`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    <Download className="h-4 w-4" />
                    Download CSV
                  </Button>
                )}
                <Button variant="primary" onClick={() => onNavigate('dashboard')}>
                  Open Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatMini label="Students" value={dataset.summary.totalRows} />
            <StatMini
              label="Passed"
              value={dataset.summary.resultCounts.PASS ?? 0}
              tone="text-emerald-600 dark:text-emerald-400"
            />
            <StatMini
              label="Failed"
              value={dataset.summary.resultCounts.FAIL ?? 0}
              tone="text-red-600 dark:text-red-400"
            />
            <StatMini
              label="Absent / Withdrawn"
              value={
                (dataset.summary.resultCounts.ABSENT ?? 0) +
                (dataset.summary.resultCounts.WITHDRAWN ?? 0)
              }
              tone="text-amber-600 dark:text-amber-400"
            />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800/70">
              <div className="font-semibold text-slate-700 dark:text-slate-200">Groups</div>
              <div className="mt-1 flex flex-wrap gap-3 text-slate-600 dark:text-slate-300">
                {Object.entries(dataset.summary.groupCounts).map(([g, c]) => (
                  <span key={g}>
                    {g}: <strong className="tabular-nums">{c}</strong>
                  </span>
                ))}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800/70">
              <div className="font-semibold text-slate-700 dark:text-slate-200">Gender</div>
              <div className="mt-1 flex flex-wrap gap-3 text-slate-600 dark:text-slate-300">
                {Object.entries(dataset.summary.genderCounts).map(([g, c]) => (
                  <span key={g}>
                    {g}: <strong className="tabular-nums">{c}</strong>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {dataset.summary.issues.length > 0 && (
            <div className="mt-5 space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Validation Notes
              </h4>
              {dataset.summary.issues.map((issue, idx) => (
                <div
                  key={idx}
                  className={`flex items-start gap-2 rounded-lg p-3 text-xs ${
                    issue.severity === 'error'
                      ? 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300'
                      : 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                  }`}
                >
                  {issue.severity === 'error' ? (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  )}
                  <span>{issue.message}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function StatMini({
  label,
  value,
  tone = 'text-slate-900 dark:text-slate-100',
}: {
  label: string;
  value: number;
  tone?: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/50">
      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</div>
      <div className={`mt-1 text-2xl font-bold tabular-nums ${tone}`}>{value}</div>
    </div>
  );
}
