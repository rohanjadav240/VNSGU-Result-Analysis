import React from 'react';
import {
  UploadCloud,
  LayoutDashboard,
  Users,
  UserCircle,
  BookOpen,
  Trophy,
  AlertTriangle,
  GitCompare,
  BarChart3,
  FileDown,
  GraduationCap,
  X,
} from 'lucide-react';
import type { AppPage } from '../../types/filters';

export const NAV_ITEMS: Array<{ id: AppPage; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'upload', label: 'Upload', icon: UploadCloud },
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'students', label: 'Students', icon: Users },
  { id: 'profile', label: 'Student Profile', icon: UserCircle },
  { id: 'subjects', label: 'Subject Analysis', icon: BookOpen },
  { id: 'toppers', label: 'Toppers', icon: Trophy },
  { id: 'risk', label: 'Fail / At Risk', icon: AlertTriangle },
  { id: 'compare', label: 'Compare', icon: GitCompare },
  { id: 'charts', label: 'Charts', icon: BarChart3 },
  { id: 'reports', label: 'Reports', icon: FileDown },
];

export function Sidebar({
  activePage,
  onSelectPage,
  hasData,
  mobileOpen,
  onCloseMobile,
}: {
  activePage: AppPage;
  onSelectPage: (page: AppPage) => void;
  hasData: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const navContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold leading-tight text-slate-900 dark:text-slate-100">
              Result Analyzer
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              100% Client-Side
            </div>
          </div>
        </div>
        <button
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activePage === id;
          const locked = !hasData && id !== 'upload';
          return (
            <button
              key={id}
              onClick={() => {
                onSelectPage(id);
                onCloseMobile();
              }}
              aria-current={active ? 'page' : undefined}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${
                active
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                  : locked
                    ? 'text-slate-400 hover:bg-slate-50 dark:text-slate-600 dark:hover:bg-slate-800/40'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 px-4 py-3 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
        Student data never leaves your browser.
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="no-print sticky top-0 hidden h-screen w-60 shrink-0 border-r border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-900">
        {navContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] border-r border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
