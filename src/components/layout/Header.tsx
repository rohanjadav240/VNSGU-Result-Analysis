import { Menu, Moon, Sun, Filter } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useFilters } from '../../context/FilterContext';
import { countActiveGlobalFilters, type AppPage } from '../../types/filters';
import { NAV_ITEMS } from './Sidebar';

export function Header({
  activePage,
  onOpenMobileMenu,
  showFilterBar,
  onToggleFilterBar,
  hasData,
}: {
  activePage: AppPage;
  onOpenMobileMenu: () => void;
  showFilterBar: boolean;
  onToggleFilterBar: () => void;
  hasData: boolean;
}) {
  const { theme, toggleTheme } = useTheme();
  const { filters, filteredStudents } = useFilters();
  const activeCount = countActiveGlobalFilters(filters);
  const currentNav = NAV_ITEMS.find((n) => n.id === activePage);

  return (
    <header className="no-print flex items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md lg:px-6 dark:border-slate-800 dark:bg-slate-900/95">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="min-w-0">
          <h1 className="truncate text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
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

      <div className="flex shrink-0 items-center gap-2">
        {hasData && activePage !== 'upload' && (
          <button
            onClick={onToggleFilterBar}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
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
