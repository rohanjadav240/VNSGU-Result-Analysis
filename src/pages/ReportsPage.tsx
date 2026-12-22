import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Users, Package } from 'lucide-react';
import { useFilters } from '../context/FilterContext';
import { computeAllSubjectStats } from '../lib/analytics/subjectStats';
import { rankPassedStudents } from '../lib/analytics/ranking';
import {
  getBacklogStudents,
  getFailedSubjectBreakdown,
  getFallingSgpaStudents,
  getNearFailEntries,
} from '../lib/analytics/risk';
import { Button, Card, EmptyState, ProgressBar } from '../components/ui';
import {
  exportFullAnalysisExcel,
  exportRiskExcel,
  exportStudentsExcel,
  exportSubjectAnalysisExcel,
  exportToppersExcel,
} from '../lib/exports/excelExport';
import {
  exportFullAnalysisPdf,
  exportRiskPdf,
  exportStudentsPdf,
  exportSubjectAnalysisPdf,
  exportToppersPdf,
} from '../lib/exports/pdfExport';
import { exportBulkReportCardsPdf } from '../lib/exports/reportCardPdf';
import { formatActiveFilters, type AppPage } from '../types/filters';

export function ReportsPage({ onNavigate }: { onNavigate: (page: AppPage) => void }) {
  const { filteredStudents, filteredGroups, overallRankMap, groupRankMaps, filters } = useFilters();
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkPct, setBulkPct] = useState(0);
  const [bulkLabel, setBulkLabel] = useState('');

  const subjectStatsByGroup = useMemo(() => {
    const out: Record<string, ReturnType<typeof computeAllSubjectStats>> = {};
    for (const g of filteredGroups) {
      out[g] = computeAllSubjectStats(filteredStudents, g);
    }
    return out;
  }, [filteredStudents, filteredGroups]);

  const riskData = useMemo(
    () => ({
      backlogs: getBacklogStudents(filteredStudents),
      failedSubjects: getFailedSubjectBreakdown(filteredStudents),
      nearFail: getNearFailEntries(filteredStudents, 3),
      falling: getFallingSgpaStudents(filteredStudents),
    }),
    [filteredStudents],
  );

  if (filteredStudents.length === 0) {
    return (
      <EmptyState
        title="No data to export"
        description="Upload a result file or clear active filters to generate downloadable reports."
        onUploadClick={() => onNavigate('upload')}
      />
    );
  }

  const defaultCols = [
    'rank', 'seatNo', 'spId', 'name', 'gender', 'group', 'batch', 'result',
    'sgpa', 'extTotal', 'intTotal', 'examTotal', 'percentage', 'failedSubjects', 'graceMarks',
  ];

  const handleBulkPdf = async () => {
    setBulkBusy(true);
    setBulkPct(0);
    setBulkLabel(`Preparing 0 / ${filteredStudents.length}...`);
    try {
      await exportBulkReportCardsPdf(filteredStudents, {
        overallRankMap,
        groupRankMaps,
        subjectStatsByGroup,
        onProgress: (pct, curr, total) => {
          setBulkPct(pct);
          setBulkLabel(`Generating report card ${curr} of ${total}...`);
        },
      });
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="border-blue-200 bg-blue-50/50 p-4 dark:border-blue-900 dark:bg-blue-950/30">
        <div className="text-xs font-semibold text-blue-800 dark:text-blue-300">
          Active Filters Included in All Exports:
        </div>
        <div className="mt-0.5 text-sm font-medium text-blue-900 dark:text-blue-100">
          {formatActiveFilters(filters)} ({filteredStudents.length} students)
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <ReportCard
          icon={Package}
          title="Full Analysis Report"
          description="Multi-sheet Excel workbook or multi-page A4 PDF containing Summary, Students, Subject Analysis per group, and Backlogs."
          onExcel={() =>
            exportFullAnalysisExcel(filteredStudents, overallRankMap, subjectStatsByGroup, riskData, filters)
          }
          onPdf={() =>
            exportFullAnalysisPdf(filteredStudents, subjectStatsByGroup, riskData.backlogs, filters)
          }
        />

        <ReportCard
          icon={Users}
          title="Filtered Student Table"
          description="Complete roster with ranks, SP ID (text), SGPA, totals, recalculated percentage, failed subjects, and grace marks."
          onExcel={() =>
            exportStudentsExcel(filteredStudents, {
              filters,
              visibleColumnIds: defaultCols,
              rankMap: overallRankMap,
            })
          }
          onPdf={() =>
            exportStudentsPdf(filteredStudents, {
              filters,
              visibleColumnIds: defaultCols,
              rankMap: overallRankMap,
            })
          }
        />

        <ReportCard
          icon={FileSpreadsheet}
          title="Subject Analysis"
          description="Group-isolated subject metrics (Data Science and General never mixed), pass %, averages, highs, and lows."
          onExcel={() =>
            filteredGroups.forEach((g) =>
              exportSubjectAnalysisExcel(subjectStatsByGroup[g] ?? [], g, filters),
            )
          }
          onPdf={() =>
            filteredGroups.forEach((g) =>
              exportSubjectAnalysisPdf(subjectStatsByGroup[g] ?? [], g, filters),
            )
          }
        />

        <ReportCard
          icon={FileText}
          title="Toppers & Fail / At Risk"
          description="Top 10 overall & group toppers, or full backlog, failed subject, near-fail, and falling SGPA reports."
          onExcel={() =>
            exportToppersExcel(
              [
                { title: 'Overall Top 10', rows: rankPassedStudents(filteredStudents, 10) },
                ...filteredGroups.map((g) => ({
                  title: `${g} Top 10`,
                  rows: rankPassedStudents(filteredStudents.filter((s) => s.group === g), 10),
                })),
              ],
              filters,
            )
          }
          onPdf={() => exportRiskPdf(riskData, filters)}
          excelLabel="Toppers Excel"
          pdfLabel="Risk PDF"
        />
      </div>

      {/* Extra quick risk Excel + Bulk report cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="p-5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Fail / At-Risk Workbook (Excel)
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Four-sheet Excel file: Backlogs, Failed Subjects, Within 3 Marks, and Falling SGPA.
          </p>
          <div className="mt-4 flex gap-2">
            <Button size="sm" onClick={() => exportRiskExcel(riskData, filters)}>
              <Download className="h-3.5 w-3.5" />
              Risk Excel
            </Button>
            <Button
              size="sm"
              onClick={() =>
                exportToppersPdf(
                  [
                    { title: 'Overall Top 10', rows: rankPassedStudents(filteredStudents, 10) },
                    ...filteredGroups.map((g) => ({
                      title: `${g} Top 10`,
                      rows: rankPassedStudents(filteredStudents.filter((s) => s.group === g), 10),
                    })),
                  ],
                  filters,
                )
              }
            >
              <FileText className="h-3.5 w-3.5" />
              Toppers PDF
            </Button>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Bulk Student Report Cards (One PDF)
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Generates one A4 report card page for each of the <strong>{filteredStudents.length}</strong> filtered students, clearly marked "Unofficial - generated from uploaded data".
          </p>
          <div className="mt-4">
            {bulkBusy ? (
              <ProgressBar value={bulkPct} label={bulkLabel} />
            ) : (
              <Button variant="primary" size="sm" onClick={handleBulkPdf}>
                <FileText className="h-3.5 w-3.5" />
                Generate Bulk Report Cards PDF ({filteredStudents.length})
              </Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

function ReportCard({
  icon: Icon,
  title,
  description,
  onExcel,
  onPdf,
  excelLabel = 'Download Excel',
  pdfLabel = 'Download PDF',
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  onExcel: () => void;
  onPdf: () => void;
  excelLabel?: string;
  pdfLabel?: string;
}) {
  return (
    <Card className="flex flex-col justify-between p-5">
      <div>
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400">
          <Icon className="h-5 w-5" />
        </div>
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{title}</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {description}
        </p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" onClick={onExcel}>
          <Download className="h-3.5 w-3.5" />
          {excelLabel}
        </Button>
        <Button size="sm" variant="primary" onClick={onPdf}>
          <FileText className="h-3.5 w-3.5" />
          {pdfLabel}
        </Button>
      </div>
    </Card>
  );
}
