import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { AppPage, DrilldownState, GlobalFilters } from './types/filters';
import { useData } from './context/DataContext';
import { useFilters } from './context/FilterContext';
import { Sidebar, NAV_ITEMS } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { GlobalFilterBar, AdvancedFilterPanel } from './components/layout/GlobalFilterBar';
import { DrilldownModal } from './components/charts/DrilldownModal';
import { Card, ProgressBar } from './components/ui';
import { UploadPage } from './pages/UploadPage';
import { DashboardPage } from './pages/DashboardPage';
import { StudentsPage } from './pages/StudentsPage';
import { StudentProfilePage } from './pages/StudentProfilePage';
import { SubjectAnalysisPage } from './pages/SubjectAnalysisPage';
import { MarksAnalysisPage } from './pages/MarksAnalysisPage';
import { ToppersPage } from './pages/ToppersPage';
import { FailAtRiskPage } from './pages/FailAtRiskPage';
import { ComparePage } from './pages/ComparePage';
import { ChartsPage } from './pages/ChartsPage';
import { CombineDataPage } from './pages/CombineDataPage';
import { ConnectedAnalysisPage } from './pages/ConnectedAnalysisPage';
import { ReportsPage } from './pages/ReportsPage';

export default function App() {
  const { dataset, loading, progress, progressLabel } = useData();
  const { filters, setFilters } = useFilters();
  const hasData = Boolean(dataset && dataset.students.length > 0);
  const filtersRef = useRef<GlobalFilters>(filters);
  filtersRef.current = filters;

  const [activePage, setActivePage] = useState<AppPage>('dashboard');
  const activePageRef = useRef<AppPage>(activePage);
  activePageRef.current = activePage;
  /**
   * Hierarchical stack of in-section cross-page jumps
   * (e.g. Dashboard -> Toppers -> Profile). Cleared when choosing a section
   * directly from the left sidebar.
   */
  const [navStack, setNavStack] = useState<Array<{ page: AppPage; preJumpFilters?: GlobalFilters }>>([]);
  const navStackRef = useRef<Array<{ page: AppPage; preJumpFilters?: GlobalFilters }>>(navStack);
  navStackRef.current = navStack;
  const pendingPreJumpFiltersRef = useRef<GlobalFilters | undefined>(undefined);
  const [selectedSeatNo, setSelectedSeatNo] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showFilterBar, setShowFilterBar] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const [advFilterOpen, setAdvFilterOpen] = useState(false);
  const [drilldown, setDrilldown] = useState<DrilldownState | null>(null);

  const originEntry = navStack.length > 0 ? navStack[navStack.length - 1] : null;
  const originPage = originEntry?.page ?? null;

  // Sync browser Back/Forward with in-app pages and restore pre-jump filters when returning
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!window.history.state?.page) {
      window.history.replaceState({ page: 'dashboard', stackLen: 0 }, '', window.location.href);
    }
    const onPopState = (e: PopStateEvent) => {
      const target = e.state?.page as AppPage | undefined;
      if (!target) return;
      const targetStackLen = typeof e.state?.stackLen === 'number' ? e.state.stackLen : 0;
      const prev = navStackRef.current;
      if (targetStackLen < prev.length) {
        const popped = prev[targetStackLen];
        if (popped?.preJumpFilters) {
          setFilters(popped.preJumpFilters);
        }
        setNavStack(prev.slice(0, targetStackLen));
      }
      setActivePage(target);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [setFilters]);

  /** Save current filters before a Dashboard card/breakdown applies a temporary filter. */
  const capturePreJumpFilters = useCallback(() => {
    pendingPreJumpFiltersRef.current = { ...filtersRef.current };
  }, []);

  /** Sidebar navigation: switches section directly and clears the back stack. */
  const navigateFromSidebar = useCallback((nextPage: AppPage) => {
    if (activePageRef.current === nextPage) return;
    pendingPreJumpFiltersRef.current = undefined;
    setNavStack([]);
    setActivePage(nextPage);
    if (typeof window !== 'undefined') {
      window.history.pushState({ page: nextPage, stackLen: 0 }, '', `#${nextPage}`);
    }
  }, []);

  /**
   * In-page cross-section jump (e.g. Dashboard -> Toppers -> Profile): pushes
   * the current section ONCE onto the hierarchical back stack (safe in React StrictMode).
   */
  const navigateFromSection = useCallback((nextPage: AppPage) => {
    const current = activePageRef.current;
    if (current === nextPage) return;
    const savedFilters = pendingPreJumpFiltersRef.current;
    pendingPreJumpFiltersRef.current = undefined;
    const prev = navStackRef.current;
    const nextStack =
      prev.length > 0 && prev[prev.length - 1].page === current
        ? prev
        : [...prev, { page: current, preJumpFilters: savedFilters }];
    setNavStack(nextStack);
    setActivePage(nextPage);
    if (typeof window !== 'undefined') {
      window.history.pushState({ page: nextPage, stackLen: nextStack.length }, '', `#${nextPage}`);
    }
  }, []);

  const returnToOrigin = useCallback(() => {
    const prev = navStackRef.current;
    if (prev.length === 0) return;
    const entry = prev[prev.length - 1];
    const nextStack = prev.slice(0, -1);
    if (entry.preJumpFilters) {
      setFilters(entry.preJumpFilters);
    }
    setNavStack(nextStack);
    setActivePage(entry.page);
    if (typeof window !== 'undefined') {
      window.history.pushState(
        { page: entry.page, stackLen: nextStack.length },
        '',
        `#${entry.page}`,
      );
    }
  }, [setFilters]);

  const handleSelectStudent = useCallback(
    (seatNo: string) => {
      setSelectedSeatNo(seatNo);
      navigateFromSection('profile');
    },
    [navigateFromSection],
  );

  // Allow Escape key to close mobile menu / advanced filters or navigate back 1 level
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (drilldown) return; // Modal handles Escape itself
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (mobileMenuOpen) {
        setMobileMenuOpen(false);
        return;
      }
      if (advFilterOpen) {
        setAdvFilterOpen(false);
        return;
      }
      if (navStackRef.current.length > 0) {
        e.preventDefault();
        returnToOrigin();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drilldown, mobileMenuOpen, advFilterOpen, returnToOrigin]);

  const originLabel = originPage
    ? (NAV_ITEMS.find((n) => n.id === originPage)?.label ?? originPage)
    : null;

  return (
    <div className="flex min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <Sidebar
        activePage={activePage}
        onSelectPage={navigateFromSidebar}
        hasData={hasData}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Header + Quick Filter Bar (stays fixed on scroll) */}
        <div className="no-print sticky top-0 z-40">
          <Header
            activePage={activePage}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            showFilterBar={showFilterBar}
            onToggleFilterBar={() => setShowFilterBar((v) => !v)}
            hasData={hasData}
            onNavigate={navigateFromSidebar}
          />
          {hasData && showFilterBar && activePage !== 'upload' && activePage !== 'combine' && (
            <GlobalFilterBar
              advOpen={advFilterOpen}
              onToggleAdv={() => setAdvFilterOpen((o) => !o)}
            />
          )}
        </div>

        {/* Advanced Filter Panel (NOT sticky — scrolls away naturally with page) */}
        {hasData && showFilterBar && advFilterOpen && activePage !== 'upload' && activePage !== 'combine' && (
          <AdvancedFilterPanel />
        )}

        <main className="mx-auto w-full max-w-[1600px] flex-1 p-2.5 sm:p-4 lg:p-6">
          {/* Contextual shortcut shown ONLY when navigating from inside one section to another */}
          {originPage && originLabel && activePage !== 'charts' && (
            <div className="no-print mb-4">
              <button
                type="button"
                onClick={returnToOrigin}
                className="inline-flex items-center gap-2 rounded-xl border border-[#a9ccf5] bg-[#bcdbfa]/55 px-3 py-1.5 text-xs font-semibold text-[#1e242b] transition-colors hover:bg-[#bcdbfa]/90 dark:border-sky-400/25 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/25"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Go to {originLabel}
              </button>
            </div>
          )}

          {loading && activePage !== 'upload' && (
            <Card className="mb-4 p-4">
              <ProgressBar value={progress} label={progressLabel || 'Loading dataset...'} />
            </Card>
          )}

          {activePage === 'upload' && <UploadPage onNavigate={navigateFromSection} />}
          {activePage === 'dashboard' && (
            <DashboardPage
              onNavigate={navigateFromSection}
              onSelectStudent={handleSelectStudent}
              onBeforeFilteredJump={capturePreJumpFilters}
              onOpenDrilldown={setDrilldown}
            />
          )}
          {activePage === 'students' && (
            <StudentsPage
              onNavigate={navigateFromSection}
              onSelectStudent={handleSelectStudent}
            />
          )}
          {activePage === 'profile' && (
            <StudentProfilePage
              selectedSeatNo={selectedSeatNo}
              onSelectStudent={handleSelectStudent}
              onNavigate={navigateFromSection}
            />
          )}
          {activePage === 'subjects' && (
            <SubjectAnalysisPage
              onNavigate={navigateFromSection}
              onSelectStudent={handleSelectStudent}
              onOpenDrilldown={setDrilldown}
            />
          )}
          {activePage === 'marks' && (
            <MarksAnalysisPage
              onNavigate={navigateFromSection}
              onSelectStudent={handleSelectStudent}
              onOpenDrilldown={setDrilldown}
            />
          )}
          {activePage === 'toppers' && (
            <ToppersPage
              onNavigate={navigateFromSection}
              onSelectStudent={handleSelectStudent}
            />
          )}
          {activePage === 'risk' && (
            <FailAtRiskPage
              onNavigate={navigateFromSection}
              onSelectStudent={handleSelectStudent}
            />
          )}
          {activePage === 'compare' && <ComparePage onNavigate={navigateFromSection} />}
          {activePage === 'charts' && (
            <ChartsPage
              onNavigate={navigateFromSection}
              onOpenDrilldown={setDrilldown}
              backControl={
                originPage && originLabel ? (
                  <button
                    type="button"
                    onClick={returnToOrigin}
                    className="no-print inline-flex items-center gap-2 rounded-xl border border-[#a9ccf5] bg-[#bcdbfa]/55 px-3 py-1.5 text-xs font-semibold text-[#1e242b] transition-colors hover:bg-[#bcdbfa]/90 dark:border-sky-400/25 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/25"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Go to {originLabel}
                  </button>
                ) : undefined
              }
            />
          )}
          {activePage === 'combine' && <CombineDataPage onNavigate={navigateFromSection} />}
          {activePage === 'connected_analysis' && (
            <ConnectedAnalysisPage
              onNavigate={navigateFromSection}
              onSelectStudent={handleSelectStudent}
              onOpenDrilldown={setDrilldown}
            />
          )}
          {activePage === 'reports' && <ReportsPage onNavigate={navigateFromSection} />}
        </main>
      </div>

      <DrilldownModal
        drilldown={drilldown}
        allStudents={dataset?.students ?? []}
        onClose={() => setDrilldown(null)}
        onViewStudent={handleSelectStudent}
      />
    </div>
  );
}
