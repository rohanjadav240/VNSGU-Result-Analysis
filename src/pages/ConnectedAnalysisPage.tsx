import { useMemo, useState } from 'react';
import { BarChart3, Link2, PieChart, Table2 } from 'lucide-react';
import type { AppPage, DrilldownState } from '../types/filters';
import { useData } from '../context/DataContext';
import { useFilters } from '../context/FilterContext';
import { Button, Card, EmptyState } from '../components/ui';
import { ConnectedRecordsAnalytics } from '../components/analytics/ConnectedRecordsAnalytics';
import { ConnectedChartsPanel } from '../components/analytics/ConnectedChartsPanel';

export function ConnectedAnalysisPage({
  onNavigate,
  onSelectStudent,
  onOpenDrilldown,
}: {
  onNavigate: (page: AppPage) => void;
  onSelectStudent?: (seatNo: string) => void;
  onOpenDrilldown?: (d: DrilldownState) => void;
}) {
  const { dataset } = useData();
  const { filteredStudents } = useFilters();
  const [activeTab, setActiveTab] = useState<'analysis' | 'charts'>('analysis');

  const filteredDataset = useMemo(() => {
    if (!dataset) return null;
    return {
      ...dataset,
      students: filteredStudents,
      summary: {
        ...dataset.summary,
        totalRows: filteredStudents.length,
      },
    };
  }, [dataset, filteredStudents]);

  if (!dataset || dataset.students.length === 0 || !filteredDataset) {
    return (
      <EmptyState
        title="No result data loaded"
        description="Upload a result file first, then connect additional student details to explore category, gender, blood group, and custom column analytics."
        onUploadClick={() => onNavigate('upload')}
      />
    );
  }

  const extraCount = dataset.summary.extraColumns?.length ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-[#1e242b] dark:text-slate-100">
            <PieChart className="h-5 w-5 text-[#5880da] dark:text-sky-400" />
            Connected Data Analysis
          </h1>
          <p className="text-xs text-[#5c6670] dark:text-slate-400">
            Dedicated breakdown of gender-wise, category-wise, blood group, cross-tab, and custom connected-column performance.
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => onNavigate('combine')}>
          <Link2 className="h-3.5 w-3.5" />
          {extraCount > 0 ? 'Manage / Connect More Files' : 'Connect a File'}
        </Button>
      </div>

      {extraCount === 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <div>
            <strong>No extra file connected yet.</strong> Showing built-in gender analysis below. Connect a student details file (`.xlsx`, `.csv`, or `.pdf`) to unlock Category, Blood Group, Coverage, and custom column analytics.
          </div>
          <Button size="sm" onClick={() => onNavigate('combine')}>
            <Link2 className="h-3.5 w-3.5" />
            Go to Connect / Merge
          </Button>
        </Card>
      )}

      {/* Section Switcher: Tables vs Charts */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('analysis')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
            activeTab === 'analysis'
              ? 'bg-[#1e242b] text-white shadow-sm dark:bg-sky-500/25 dark:text-sky-100'
              : 'border border-[#e0e5dc] bg-white/80 text-[#5c6670] hover:bg-[#eaeee6] dark:border-white/10 dark:bg-slate-800/60 dark:text-slate-300'
          }`}
        >
          <Table2 className="h-3.5 w-3.5" />
          Analysis
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('charts')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
            activeTab === 'charts'
              ? 'bg-[#1e242b] text-white shadow-sm dark:bg-sky-500/25 dark:text-sky-100'
              : 'border border-[#e0e5dc] bg-white/80 text-[#5c6670] hover:bg-[#eaeee6] dark:border-white/10 dark:bg-slate-800/60 dark:text-slate-300'
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5" />
          Charts
        </button>
      </div>

      {activeTab === 'analysis' ? (
        <ConnectedRecordsAnalytics
          dataset={filteredDataset}
          onSelectStudent={onSelectStudent}
          onOpenDrilldown={onOpenDrilldown}
          title={
            extraCount > 0
              ? `Analysis across ${extraCount} Connected Column(s)`
              : 'Result Breakdown (Connect a file for more dimensions)'
          }
        />
      ) : (
        <ConnectedChartsPanel dataset={filteredDataset} onOpenDrilldown={onOpenDrilldown} />
      )}
    </div>
  );
}
