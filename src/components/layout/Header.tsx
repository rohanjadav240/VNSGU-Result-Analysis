import { useEffect, useRef, useState } from 'react';
import {
  Menu,
  Moon,
  Sun,
  Filter,
  Database,
  ChevronDown,
  Check,
  UploadCloud,
  FileText,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useData } from '../../context/DataContext';
import { useFilters } from '../../context/FilterContext';
import { BUNDLED_DATASETS } from '../../lib/data/bundledDatasets';
import { countActiveGlobalFilters, type AppPage } from '../../types/filters';
import { NAV_ITEMS } from './Sidebar';

export function Header({
  activePage,
  onOpenMobileMenu,
  showFilterBar,
  onToggleFilterBar,
  hasData,
  onNavigate,
}: {
  activePage: AppPage;
  onOpenMobileMenu: () => void;
  showFilterBar: boolean;
  onToggleFilterBar: () => void;
  hasData: boolean;
  onNavigate?: (page: AppPage) => void;
}) {
  const { theme, toggleTheme } = useTheme();
  const { dataset, activeSourceId, loading, loadFile, loadBundledDataset } = useData();
  const { filters, filteredStudents, resetFilters } = useFilters();
  const activeCount = countActiveGlobalFilters(filters);
  const currentNav = NAV_ITEMS.find((n) => n.id === activePage);

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [menuOpen]);

  const activeBundled = BUNDLED_DATASETS.find((d) => d.id === activeSourceId);
  const activeLabel = activeBundled
    ? activeBundled.label
    : dataset
      ? dataset.summary.fileName
      : 'No data';

  const handleSelectBundled = async (id: string) => {
    setMenuOpen(false);
    resetFilters();
    await loadBundledDataset(id);
  };

  const handleManualFile = async (file: File | undefined | null) => {
    if (!file) return;
    setMenuOpen(false);
    resetFilters();
    const parsed = await loadFile(file);
    if (parsed && activePage === 'upload' && onNavigate) {
      onNavigate('dashboard');
    }
  };

  return (
    <header className="no-print relative z-20 flex items-center justify-between gap-1.5 border-b border-white/60 bg-[#f7f9f5]/75 px-2.5 py-2.5 backdrop-blur-xl sm:gap-2 sm:px-4 sm:py-3 lg:px-6 dark:border-white/10 dark:bg-slate-900/60">
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
        <button
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 sm:p-2 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="min-w-0">
          <h1 className="truncate text-base font-bold tracking-tight text-slate-900 sm:text-lg dark:text-slate-100">
            {currentNav?.label ?? 'Result Analyzer'}
          </h1>
          {hasData && (
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              Showing{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {filteredStudents.length}
              </span>{' '}
              students
              {activeCount > 0 ? ` (${activeCount} active filter${activeCount > 1 ? 's' : ''})` : ''}
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        {/* Change Data button + quick switcher */}
        <div ref={menuRef} className="relative">
          <button
            type="button"
            disabled={loading}
            onClick={() => setMenuOpen((o) => !o)}
            className="inline-flex items-center gap-1 rounded-xl border border-[#d7ddd0] bg-white/90 px-2 py-1.5 text-xs font-semibold text-[#1e242b] transition-colors hover:bg-[#eaeee6] disabled:opacity-60 sm:gap-1.5 sm:px-3 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            title={`Active dataset: ${activeLabel}`}
          >
            <Database className="h-3.5 w-3.5 text-[#5880da] dark:text-blue-400" />
            <span className="hidden max-w-[140px] truncate sm:inline">
              {loading ? 'Loading...' : activeLabel}
            </span>
            <span className="rounded-full bg-[#1e242b] px-2 py-0.5 text-[10px] font-semibold text-white dark:bg-blue-900/40 dark:text-blue-300">
              Change
            </span>
            <ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 sm:block" />
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              void handleManualFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          {menuOpen && (
            <div className="fixed left-3 right-3 top-14 z-50 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-72 dark:border-slate-700 dark:bg-slate-900">
              <div className="border-b border-slate-100 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Built-in Result PDFs
              </div>
              <div className="p-1.5">
                {BUNDLED_DATASETS.map((item) => {
                  const isActive = activeSourceId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handleSelectBundled(item.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                        isActive
                          ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0" />
                        <div className="min-w-0">
                          <div className="truncate font-semibold">{item.label}</div>
                          <div className="truncate text-[10px] opacity-75">{item.fileName}</div>
                        </div>
                      </div>
                      {isActive && <Check className="h-4 w-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-slate-100 p-1.5 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-slate-800"
                >
                  <UploadCloud className="h-4 w-4 shrink-0" />
                  Upload Manual File (.pdf, .xlsx, .csv)
                </button>
                {onNavigate && activePage !== 'upload' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onNavigate('upload');
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  >
                    Open full Upload / Data Manager page →
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {hasData && activePage !== 'upload' && (
          <button
            onClick={onToggleFilterBar}
            aria-label="Toggle filters"
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors sm:gap-1.5 sm:px-3 ${
              showFilterBar || activeCount > 0
                ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Filters</span>
            {activeCount > 0 && (
              <span className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {activeCount}
              </span>
            )}
          </button>
        )}

        <button
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          className="rounded-lg border border-slate-300 bg-white p-2 text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>
    </header>
  );
}
