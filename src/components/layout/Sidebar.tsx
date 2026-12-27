import React from 'react';
import {
  UploadCloud,
  LayoutDashboard,
  Users,
  UserCircle,
  BookOpen,
  ClipboardList,
  Trophy,
  AlertTriangle,
  GitCompare,
  BarChart3,
  FileDown,
  GraduationCap,
  Link2,
  PieChart,
  X,
} from 'lucide-react';
import type { AppPage } from '../../types/filters';

export const NAV_ITEMS: Array<{ id: AppPage; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'upload', label: 'Upload', icon: UploadCloud },
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'students', label: 'Students', icon: Users },
  { id: 'profile', label: 'Student Profile', icon: UserCircle },
  { id: 'subjects', label: 'Subject Analysis', icon: BookOpen },
  { id: 'marks', label: 'Marks Analysis', icon: ClipboardList },
  { id: 'toppers', label: 'Toppers', icon: Trophy },
  { id: 'risk', label: 'Fail / At Risk', icon: AlertTriangle },
  { id: 'compare', label: 'Compare', icon: GitCompare },
  { id: 'charts', label: 'Charts', icon: BarChart3 },
  { id: 'combine', label: 'Connect / Merge', icon: Link2 },
  { id: 'connected_analysis', label: 'Connected Analysis', icon: PieChart },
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
      <div className="flex items-center justify-between px-5 py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1e242b] text-white shadow-sm dark:bg-blue-600">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-bold leading-tight tracking-tight text-[#1e242b] dark:text-slate-100">
              Result Analyzer
            </div>
            <div className="text-[11px] font-medium text-[#5c6670] dark:text-slate-400">
              100% Client-Side
            </div>
          </div>
        </div>
        <button
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-lg p-1 text-slate-500 hover:bg-[#eaeee6] lg:hidden dark:hover:bg-slate-800"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label="Main navigation">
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
              className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm transition-all focus:outline-none focus:ring-2 focus:ring-[#5880da]/35 ${
                active
                  ? 'bg-[#eaeee6] font-bold text-[#1e242b] dark:bg-sky-500/20 dark:text-sky-200 dark:ring-1 dark:ring-sky-400/25'
                  : locked
                    ? 'font-medium text-slate-400 hover:bg-[#eaeee6]/50 dark:text-slate-600 dark:hover:bg-white/5'
                    : 'font-medium text-[#5c6670] hover:bg-[#eaeee6]/70 hover:text-[#1e242b] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white'
              }`}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 border-r border-white/70 bg-[#f7f9f5]/75 backdrop-blur-xl lg:block dark:border-white/10 dark:bg-slate-900/60">
        {navContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] border-r border-white/70 bg-[#f7f9f5]/90 shadow-xl backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/85">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
