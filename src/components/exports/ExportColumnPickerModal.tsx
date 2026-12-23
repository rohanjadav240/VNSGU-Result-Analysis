import { useEffect, useState } from 'react';
import { Download, FileText, CheckSquare, Square } from 'lucide-react';
import { Modal } from '../ui';

export interface ExportColumnDef {
  id: string;
  label: string;
  group?: string;
}

export function ExportColumnPickerModal({
  open,
  format,
  title,
  columns,
  defaultColumnIds,
  onClose,
  onConfirm,
}: {
  open: boolean;
  format: 'csv' | 'pdf' | 'xlsx';
  title: string;
  columns: ExportColumnDef[];
  defaultColumnIds: string[];
  onClose: () => void;
  onConfirm: (selectedColumnIds: string[]) => void;
}) {
  const [mode, setMode] = useState<'default' | 'manual'>('default');
  const [selected, setSelected] = useState<string[]>(defaultColumnIds);

  useEffect(() => {
    if (open) {
      setMode('default');
      setSelected(defaultColumnIds);
    }
  }, [open, defaultColumnIds]);

  const toggle = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  // Preserve canonical column order on export
  const orderedSelected = columns
    .filter((c) => selected.includes(c.id))
    .map((c) => c.id);

  const effectiveColumns = mode === 'default' ? defaultColumnIds : orderedSelected;

  const grouped = columns.reduce<Record<string, ExportColumnDef[]>>((acc, col) => {
    const g = col.group || 'General';
    if (!acc[g]) acc[g] = [];
    acc[g].push(col);
    return acc;
  }, {});

  const formatLabel = format === 'xlsx' ? 'EXCEL' : format.toUpperCase();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Download ${formatLabel} — Choose Columns`}
      subtitle={title}
      maxWidth="max-w-xl"
    >
      <div className="space-y-4">
        {/* 2 Mode Options: Default vs Manual */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setMode('default')}
            className={`rounded-2xl border p-3.5 text-left transition-all backdrop-blur-md ${
              mode === 'default'
                ? 'border-white/20 bg-[#1e242b]/90 text-white shadow-[0_10px_24px_rgba(30,36,43,0.28),inset_0_1px_0_rgba(255,255,255,0.18)] dark:border-sky-400/45 dark:bg-sky-500/25 dark:text-sky-100'
                : 'border-white/75 bg-white/55 text-[#1e242b] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] hover:bg-white/75 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:bg-white/10'
            }`}
          >
            <div className="text-sm font-bold">Default Columns</div>
            <div className="mt-0.5 text-[11px] opacity-80">
              Export the {defaultColumnIds.length} recommended columns for this view.
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMode('manual')}
            className={`rounded-2xl border p-3.5 text-left transition-all backdrop-blur-md ${
              mode === 'manual'
                ? 'border-white/20 bg-[#1e242b]/90 text-white shadow-[0_10px_24px_rgba(30,36,43,0.28),inset_0_1px_0_rgba(255,255,255,0.18)] dark:border-sky-400/45 dark:bg-sky-500/25 dark:text-sky-100'
                : 'border-white/75 bg-white/55 text-[#1e242b] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] hover:bg-white/75 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:bg-white/10'
            }`}
          >
            <div className="text-sm font-bold">Manual Columns</div>
            <div className="mt-0.5 text-[11px] opacity-80">
              Pick exact columns you want ({orderedSelected.length} selected).
            </div>
          </button>
        </div>

        {/* Default columns preview */}
        {mode === 'default' && (
          <div className="rounded-2xl border border-white/75 bg-white/55 p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-md dark:border-white/10 dark:bg-white/[0.05]">
            <div className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[#5c6670] dark:text-slate-400">
              Included Default Columns ({defaultColumnIds.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {defaultColumnIds.map((id) => {
                const col = columns.find((c) => c.id === id);
                if (!col) return null;
                return (
                  <span
                    key={id}
                    className="inline-flex items-center rounded-full border border-[#a9ccf5] bg-[#bcdbfa]/45 px-2.5 py-0.5 text-[11px] font-semibold text-[#1e242b] dark:border-sky-400/25 dark:bg-sky-500/15 dark:text-sky-200"
                  >
                    {col.label}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* Manual column checkboxes */}
        {mode === 'manual' && (
          <div className="space-y-3 rounded-2xl border border-white/75 bg-white/55 p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-md dark:border-white/10 dark:bg-white/[0.05]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e6ebe0] pb-2 text-xs dark:border-slate-800">
              <span className="font-semibold text-[#1e242b] dark:text-slate-200">
                Selected: {orderedSelected.length} / {columns.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelected(columns.map((c) => c.id))}
                  className="font-semibold text-[#5880da] hover:underline dark:text-sky-400"
                >
                  Select All
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => setSelected(defaultColumnIds)}
                  className="font-semibold text-[#5c6670] hover:underline dark:text-slate-300"
                >
                  Default
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => setSelected([])}
                  className="font-semibold text-red-600 hover:underline dark:text-rose-400"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="max-h-64 space-y-3 overflow-y-auto pr-1">
              {Object.entries(grouped).map(([groupName, cols]) => (
                <div key={groupName}>
                  <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-[#5c6670] dark:text-slate-400">
                    {groupName}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {cols.map((col) => {
                      const checked = selected.includes(col.id);
                      return (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() => toggle(col.id)}
                          className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition-colors ${
                            checked
                              ? 'border-[#5880da] bg-[#bcdbfa]/45 text-[#1e242b] dark:border-sky-400/50 dark:bg-sky-500/20 dark:text-sky-100'
                              : 'border-[#dfe5d9] bg-white/80 text-[#5c6670] hover:bg-[#eaeee6] dark:border-white/10 dark:bg-slate-800/50 dark:text-slate-300'
                          }`}
                        >
                          {checked ? (
                            <CheckSquare className="h-3.5 w-3.5 shrink-0 text-[#5880da] dark:text-sky-400" />
                          ) : (
                            <Square className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          )}
                          <span className="truncate">{col.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer actions */}
        <div className="flex items-center justify-end gap-2 border-t border-[#e6ebe0] pt-3 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#d7ddd0] bg-white px-3.5 py-2 text-xs font-semibold text-[#1e242b] hover:bg-[#eaeee6] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={effectiveColumns.length === 0}
            onClick={() => {
              onConfirm(effectiveColumns);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1e242b] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2c343e] disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            {format === 'pdf' ? (
              <FileText className="h-3.5 w-3.5" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Download {formatLabel} ({effectiveColumns.length})
          </button>
        </div>
      </div>
    </Modal>
  );
}
