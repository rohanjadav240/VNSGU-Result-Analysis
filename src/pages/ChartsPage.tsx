import React, { useMemo, useRef, useState } from 'react';
import { Download, FileText, Sparkles } from 'lucide-react';
import { getDatasetSubjectCodes, type SubjectCode } from '../types/student';
import { GRADE_ORDER, getSubjectName } from '../types/schema';
import { formatActiveFilters, type AppPage, type DrilldownState } from '../types/filters';
import { useFilters } from '../context/FilterContext';
import { useTheme } from '../context/ThemeContext';
import { computeAllSubjectStats } from '../lib/analytics/subjectStats';
import { computeOverviewStats, mean, pearsonCorrelation } from '../lib/analytics/stats';
import { getSgpaDelta } from '../lib/analytics/derivedColumns';
import {
  insightBoxplot,
  insightCorrelationHeatmap,
  insightGenderComparison,
  insightGradeDistribution,
  insightGroupComparison,
  insightInternalVsExternal,
  insightResultDonut,
  insightSemesterTrend,
  insightSgpaHistogram,
  insightSubjectAvg,
  insightSubjectPassPct,
  insightTheoryVsPractical,
} from '../lib/analytics/insights';
import {
  aggregateValues,
  computeTrendLine,
  extractCategoryValue,
  extractNumericValue,
  formatMeasureValue,
  getFieldLabel,
  getValidAggregations,
  getValidXFields,
  getValidYMeasures,
  isPercentMeasure,
  SPLIT_BY_OPTIONS,
  type BuilderAgg,
  type BuilderChartType,
  type BuilderSortOrder,
  type BuilderSplitBy,
  type BuilderXField,
  type BuilderYMeasure,
} from '../lib/analytics/chartBuilder';
import { EChartWrapper, type EChartHandle } from '../components/charts/EChartWrapper';
import { Button, Card, EmptyState } from '../components/ui';
import { downloadDataUrl, exportAllChartsPdf, type ChartPdfItem } from '../lib/exports/chartExport';

const SGPA_BINS = [
  { label: '< 4', min: 0, max: 4 },
  { label: '4–5', min: 4, max: 5 },
  { label: '5–6', min: 5, max: 6 },
  { label: '6–7', min: 6, max: 7 },
  { label: '7–8', min: 7, max: 8 },
  { label: '8–9', min: 8, max: 9 },
  { label: '9–10', min: 9, max: 10.01 },
];

export function ChartsPage({
  onNavigate,
  onOpenDrilldown,
  backControl,
}: {
  onNavigate: (page: AppPage) => void;
  onOpenDrilldown: (drilldown: DrilldownState) => void;
  backControl?: React.ReactNode;
}) {
  const { filteredStudents, filteredGroups, filters, pageState } = useFilters();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Harmonized LeadNest light palette vs luminous glass-ready dark palette
  const P = useMemo(
    () =>
      isDark
        ? {
            pass: '#34d399', // Luminous mint emerald
            fail: '#fb7185', // Soft glowing coral rose
            warn: '#fbbf24', // Warm gold amber
            warnAlt: '#f59e0b',
            orange: '#fb923c',
            primary: '#60a5fa', // Crisp electric sky blue
            secondary: '#818cf8', // Soft luminous indigo
            accent: '#a78bfa', // Pastel violet
            cyan: '#38bdf8', // Bright cyan
            sky: '#7dd3fc',
            skyBorder: '#38bdf8',
            muted: '#64748b',
            neutralMid: '#1e293b',
            heatLow: '#fb7185',
            heatHigh: '#60a5fa',
            series: ['#60a5fa', '#34d399', '#a78bfa', '#fbbf24', '#38bdf8', '#fb7185', '#818cf8'],
            pieBorder: '#0f172a',
          }
        : {
            pass: '#b6e865', // LeadNest lime (#C9F17E tuned for crisp contrast)
            fail: '#ec6b68', // Soft coral red that pairs with sage/blue/lime
            warn: '#f5d64e', // LeadNest warm yellow
            warnAlt: '#e6bf32',
            orange: '#f29f4b',
            primary: '#5880da', // LeadNest signature blue
            secondary: '#1e242b', // LeadNest charcoal ink
            accent: '#8bbff5', // LeadNest periwinkle sky
            cyan: '#7b9de6', // Soft periwinkle blue
            sky: '#bcdbfa', // Exact LeadNest sky blue
            skyBorder: '#5880da',
            muted: '#a2adb8',
            neutralMid: '#f7f9f5', // Exact LeadNest card white
            heatLow: '#ec6b68',
            heatHigh: '#5880da',
            series: ['#5880da', '#b6e865', '#92c3f7', '#1e242b', '#f5d64e', '#7b9de6', '#ec6b68'],
            pieBorder: '#f7f9f5',
          },
    [isDark],
  );
  const subjectGroup = pageState.chartsSubjectGroup;
  const effectiveGroup = filteredGroups.includes(subjectGroup)
    ? subjectGroup
    : filteredGroups[0] ?? 'Data Science';

  const chartRefs = useRef<Record<string, EChartHandle | null>>({});

  // Custom Chart Builder state
  const [bType, setBType] = useState<BuilderChartType>('bar');
  const [bX, setBX] = useState<BuilderXField>('group');
  const [bY, setBY] = useState<BuilderYMeasure>('sgpa');
  const [bAgg, setBAgg] = useState<BuilderAgg>('avg');
  const [bSplit, setBSplit] = useState<BuilderSplitBy>('gender');
  const [bSort, setBSort] = useState<BuilderSortOrder>('label');
  const [bShowLabels, setBShowLabels] = useState(true);
  const [bShowRefLine, setBShowRefLine] = useState(true);

  const validX = getValidXFields(bType, filteredStudents);
  const validY = getValidYMeasures(bType, filteredStudents);

  const safeBX = validX.some((x) => x.value === bX) ? bX : validX[0].value;
  const safeBY = validY.some((y) => y.value === bY) ? bY : validY[0].value;
  const validAgg = getValidAggregations(bType, safeBY);
  const safeBAgg = validAgg.length === 0 ? 'avg' : validAgg.some((a) => a.value === bAgg) ? bAgg : validAgg[0].value;
  const safeBSplit = bSplit === safeBX ? 'none' : bSplit;

  const groupStudents = useMemo(
    () => filteredStudents.filter((s) => s.group === effectiveGroup),
    [filteredStudents, effectiveGroup],
  );
  const activeCodes = useMemo(
    () => getDatasetSubjectCodes(groupStudents.length > 0 ? groupStudents : filteredStudents),
    [groupStudents, filteredStudents],
  );
  const subjectStats = useMemo(
    () => computeAllSubjectStats(filteredStudents, effectiveGroup),
    [filteredStudents, effectiveGroup],
  );

  // 1. Result Donut
  const resultDonut = useMemo(() => {
    const ov = computeOverviewStats(filteredStudents);
    const data = [
      { name: 'PASS', value: ov.passCount, itemStyle: { color: P.pass } },
      { name: 'FAIL', value: ov.failCount, itemStyle: { color: P.fail } },
      { name: 'ABSENT', value: ov.absentCount, itemStyle: { color: P.warnAlt } },
      { name: 'WITHDRAWN', value: ov.withdrawnCount, itemStyle: { color: P.warn } },
    ].filter((d) => d.value > 0);
    return {
      option: {
        tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
        legend: { bottom: 0 },
        series: [
          {
            type: 'pie',
            radius: ['45%', '72%'],
            center: ['50%', '45%'],
            itemStyle: { borderRadius: 6, borderColor: P.pieBorder, borderWidth: 2 },
            label: { formatter: '{b}\n{c}' },
            data,
          },
        ],
      },
      insight: insightResultDonut(filteredStudents),
      onClick: (p: { name?: string }) => {
        if (!p.name) return;
        const seats = filteredStudents.filter((s) => s.result === p.name).map((s) => s.seatNo);
        onOpenDrilldown({ title: `Result: ${p.name}`, seatNos: seats });
      },
    };
  }, [filteredStudents, onOpenDrilldown, P]);

  // 2. SGPA Histogram
  const sgpaHist = useMemo(() => {
    const passed = filteredStudents.filter((s) => s.result === 'PASS' && s.sgpaNum !== null);
    const counts = SGPA_BINS.map(
      (bin) => passed.filter((s) => s.sgpaNum! >= bin.min && s.sgpaNum! < bin.max).length,
    );
    return {
      option: {
        tooltip: { trigger: 'axis' },
        grid: { top: 20, left: 40, right: 16, bottom: 32 },
        xAxis: { type: 'category', data: SGPA_BINS.map((b) => b.label), name: 'SGPA' },
        yAxis: { type: 'value' },
        series: [
          {
            name: 'Students',
            type: 'bar',
            data: counts,
            itemStyle: { color: P.primary, borderRadius: [6, 6, 0, 0] },
          },
        ],
      },
      insight: insightSgpaHistogram(filteredStudents),
      onClick: (p: { name?: string }) => {
        const bin = SGPA_BINS.find((b) => b.label === p.name);
        if (!bin) return;
        const seats = passed
          .filter((s) => s.sgpaNum! >= bin.min && s.sgpaNum! < bin.max)
          .map((s) => s.seatNo);
        onOpenDrilldown({ title: `SGPA Range: ${bin.label}`, seatNos: seats });
      },
    };
  }, [filteredStudents, onOpenDrilldown, P]);

  // 3. Grade Distribution Stacked Bar
  const gradeBar = useMemo(() => {
    const activeGrades = GRADE_ORDER.filter((g) =>
      subjectStats.some((s) => (s.gradeDistribution[g || 'Blank'] ?? 0) > 0),
    );
    return {
      option: {
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
        legend: { bottom: 0, type: 'scroll' },
        grid: { top: 20, left: 40, right: 16, bottom: 52 },
        xAxis: { type: 'category', data: subjectStats.map((s) => s.code) },
        yAxis: { type: 'value' },
        series: activeGrades.map((g) => {
          const label = g || 'Blank';
          return {
            name: label,
            type: 'bar',
            stack: 'total',
            data: subjectStats.map((s) => s.gradeDistribution[label] ?? 0),
          };
        }),
      },
      insight: insightGradeDistribution(subjectStats),
      onClick: (p: { name?: string; seriesName?: string }) => {
        const code = p.name as SubjectCode;
        if (!code || !p.seriesName) return;
        const seats = groupStudents
          .filter((s) => (s.subjects[code]?.grade.trim() || 'Blank') === p.seriesName)
          .map((s) => s.seatNo);
        onOpenDrilldown({
          title: `${effectiveGroup} · ${code} Grade: ${p.seriesName}`,
          seatNos: seats,
        });
      },
    };
  }, [subjectStats, groupStudents, effectiveGroup, onOpenDrilldown, P]);

  // 4. Subject Pass % Bar
  const subjPassBar = useMemo(
    () => ({
      option: {
        tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${v}%` },
        grid: { top: 20, left: 48, right: 16, bottom: 32 },
        xAxis: { type: 'category', data: subjectStats.map((s) => s.code) },
        yAxis: { type: 'value', max: 100, axisLabel: { formatter: '{value}%' } },
        series: [
          {
            name: 'Pass %',
            type: 'bar',
            data: subjectStats.map((s) => Number(s.passPercentage.toFixed(2))),
            itemStyle: { color: P.pass, borderRadius: [6, 6, 0, 0] },
          },
        ],
      },
      insight: insightSubjectPassPct(subjectStats),
      onClick: (p: { name?: string }) => {
        const code = p.name as SubjectCode;
        if (!code) return;
        const seats = groupStudents
          .filter((s) => s.subjects[code]?.status.toUpperCase() === 'FAIL')
          .map((s) => s.seatNo);
        onOpenDrilldown({
          title: `${effectiveGroup} · ${code} Failed Students`,
          subtitle: 'Showing failed students in this subject',
          seatNos: seats,
        });
      },
    }),
    [subjectStats, groupStudents, effectiveGroup, onOpenDrilldown],
  );

  // 5. Subject Avg % Bar
  const subjAvgBar = useMemo(
    () => ({
      option: {
        tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${v}%` },
        grid: { top: 20, left: 48, right: 16, bottom: 32 },
        xAxis: { type: 'category', data: subjectStats.map((s) => s.code) },
        yAxis: { type: 'value', max: 100, axisLabel: { formatter: '{value}%' } },
        series: [
          {
            name: 'Avg %',
            type: 'bar',
            data: subjectStats.map((s) =>
              s.avgPercentage !== null ? Number(s.avgPercentage.toFixed(2)) : 0,
            ),
            itemStyle: { color: P.accent, borderRadius: [6, 6, 0, 0] },
          },
        ],
      },
      insight: insightSubjectAvg(subjectStats),
    }),
    [subjectStats, P],
  );

  // 6. Internal vs External Scatter
  const intExtScatter = useMemo(() => {
    const passPts: Array<[number, number, string, string]> = [];
    const failPts: Array<[number, number, string, string]> = [];
    for (const s of filteredStudents) {
      if (s.internalTotal.num === null || s.externalTotal.num === null) continue;
      const pt: [number, number, string, string] = [
        s.internalTotal.num,
        s.externalTotal.num,
        s.name,
        s.seatNo,
      ];
      if (s.result === 'PASS') passPts.push(pt);
      else failPts.push(pt);
    }
    return {
      option: {
        tooltip: {
          trigger: 'item',
          formatter: (p: { data: [number, number, string, string] }) =>
            `<strong>${p.data[2]}</strong> (Seat ${p.data[3]})<br/>Internal: ${p.data[0]} · External: ${p.data[1]}`,
        },
        legend: { bottom: 0 },
        grid: { top: 20, left: 60, right: 24, bottom: 68 },
        xAxis: {
          type: 'value',
          name: 'Internal',
          nameLocation: 'middle',
          nameGap: 26,
          nameTextStyle: { fontWeight: 600 },
          max: 275,
        },
        yAxis: {
          type: 'value',
          name: 'External',
          nameLocation: 'middle',
          nameGap: 42,
          nameTextStyle: { fontWeight: 600 },
          max: 275,
        },
        series: [
          { name: 'PASS', type: 'scatter', data: passPts, symbolSize: 7, itemStyle: { color: isDark ? '#16a34a99' : '#5880dacc' } },
          { name: 'FAIL/Other', type: 'scatter', data: failPts, symbolSize: 8, itemStyle: { color: isDark ? '#dc2626cc' : '#ec6b68dd' } },
        ],
      },
      insight: insightInternalVsExternal(filteredStudents),
      onClick: (p: { data?: [number, number, string, string] }) => {
        if (p.data?.[3]) {
          onOpenDrilldown({ title: `Selected Student: ${p.data[2]}`, seatNos: [p.data[3]] });
        }
      },
    };
  }, [filteredStudents, onOpenDrilldown, P]);

  // 7. Theory vs Practical Bar
  const thPrBar = useMemo(() => {
    const thpr = subjectStats.filter((s) => s.hasTheoryPractical);
    return {
      option: {
        tooltip: { trigger: 'axis' },
        legend: { bottom: 0 },
        grid: { top: 20, left: 44, right: 16, bottom: 48 },
        xAxis: { type: 'category', data: thpr.map((s) => s.code) },
        yAxis: { type: 'value' },
        series: [
          {
            name: 'Avg Theory',
            type: 'bar',
            data: thpr.map((s) => (s.avgTh !== null ? Number(s.avgTh.toFixed(1)) : 0)),
            itemStyle: { color: P.primary, borderRadius: [5, 5, 0, 0] },
          },
          {
            name: 'Avg Practical',
            type: 'bar',
            data: thpr.map((s) => (s.avgPr !== null ? Number(s.avgPr.toFixed(1)) : 0)),
            itemStyle: { color: P.pass, borderRadius: [5, 5, 0, 0] },
          },
        ],
      },
      insight: insightTheoryVsPractical(subjectStats),
    };
  }, [subjectStats]);

  // 8. Boxplot of Subject Marks (%)
  const boxplot = useMemo(
    () => ({
      option: {
        tooltip: { trigger: 'item' },
        grid: { top: 20, left: 48, right: 16, bottom: 32 },
        xAxis: { type: 'category', data: subjectStats.map((s) => s.code) },
        yAxis: { type: 'value', max: 100, axisLabel: { formatter: '{value}%' } },
        series: [
          {
            name: 'Marks %',
            type: 'boxplot',
            data: subjectStats.map((s) => s.fiveNumPct?.map((v) => Number(v.toFixed(1))) ?? [0, 0, 0, 0, 0]),
            itemStyle: { color: P.sky, borderColor: P.skyBorder },
          },
        ],
      },
      insight: insightBoxplot(subjectStats),
    }),
    [subjectStats, P],
  );

  // 9. Semester SGPA Trend Line
  const semTrend = useMemo(() => {
    const maxSem = filteredStudents[0]?.semesters.length ?? 5;
    const labels: string[] = [];
    const avgs: Array<number | null> = [];
    for (let s = 1; s <= maxSem; s++) {
      labels.push(`Sem ${s}`);
      const vals = filteredStudents
        .map((st) => st.semesters.find((x) => x.semester === s)?.sgpaNum)
        .filter((v): v is number => v !== null && v !== undefined);
      avgs.push(vals.length > 0 ? Number(mean(vals)!.toFixed(2)) : null);
    }
    const numericAvgs = avgs.filter((v): v is number => v !== null);
    const minY = numericAvgs.length > 0 ? Math.max(0, Math.floor(Math.min(...numericAvgs) - 0.6)) : 0;
    return {
      option: {
        tooltip: { trigger: 'axis' },
        grid: { top: 20, left: 44, right: 20, bottom: 32 },
        xAxis: { type: 'category', data: labels },
        yAxis: { type: 'value', min: minY, max: 10 },
        series: [
          {
            name: 'Cohort Avg SGPA',
            type: 'line',
            smooth: true,
            symbolSize: 8,
            data: avgs,
            itemStyle: { color: P.primary },
            lineStyle: { width: 3 },
            areaStyle: isDark ? undefined : { color: '#bcdbfa66' },
          },
        ],
      },
      insight: insightSemesterTrend(filteredStudents),
    };
  }, [filteredStudents, P]);

  // 10. Group Comparison
  const groupCmp = useMemo(() => {
    const groups = Array.from(new Set(filteredStudents.map((s) => s.group))).filter(Boolean).sort();
    const passRates = groups.map((g) =>
      Number(computeOverviewStats(filteredStudents.filter((s) => s.group === g)).passPercentage.toFixed(2)),
    );
    const avgSgpas = groups.map((g) =>
      Number(((computeOverviewStats(filteredStudents.filter((s) => s.group === g)).avgSgpa ?? 0) * 10).toFixed(2)),
    );
    return {
      option: {
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
        legend: { bottom: 0 },
        grid: { top: 20, left: 44, right: 16, bottom: 48 },
        xAxis: { type: 'category', data: groups },
        yAxis: { type: 'value', max: 100 },
        series: [
          { name: 'Pass %', type: 'bar', data: passRates, itemStyle: { color: P.pass, borderRadius: [5, 5, 0, 0] } },
          { name: 'Avg SGPA (×10)', type: 'bar', data: avgSgpas, itemStyle: { color: P.primary, borderRadius: [5, 5, 0, 0] } },
        ],
      },
      insight: insightGroupComparison(filteredStudents),
      onClick: (p: { name?: string }) => {
        if (!p.name) return;
        const seats = filteredStudents.filter((s) => s.group === p.name).map((s) => s.seatNo);
        onOpenDrilldown({ title: `Group: ${p.name}`, seatNos: seats });
      },
    };
  }, [filteredStudents, onOpenDrilldown, P]);

  // 11. Gender Comparison
  const genderCmp = useMemo(() => {
    const genders = Array.from(new Set(filteredStudents.map((s) => s.gender))).filter(Boolean).sort();
    const passRates = genders.map((g) =>
      Number(computeOverviewStats(filteredStudents.filter((s) => s.gender === g)).passPercentage.toFixed(2)),
    );
    const avgSgpas = genders.map((g) =>
      Number(((computeOverviewStats(filteredStudents.filter((s) => s.gender === g)).avgSgpa ?? 0) * 10).toFixed(2)),
    );
    return {
      option: {
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
        legend: { bottom: 0 },
        grid: { top: 20, left: 44, right: 16, bottom: 48 },
        xAxis: { type: 'category', data: genders },
        yAxis: { type: 'value', max: 100 },
        series: [
          { name: 'Pass %', type: 'bar', data: passRates, itemStyle: { color: P.pass, borderRadius: [5, 5, 0, 0] } },
          { name: 'Avg SGPA (×10)', type: 'bar', data: avgSgpas, itemStyle: { color: P.cyan, borderRadius: [5, 5, 0, 0] } },
        ],
      },
      insight: insightGenderComparison(filteredStudents),
      onClick: (p: { name?: string }) => {
        if (!p.name) return;
        const seats = filteredStudents.filter((s) => s.gender === p.name).map((s) => s.seatNo);
        onOpenDrilldown({ title: `Gender: ${p.name}`, seatNos: seats });
      },
    };
  }, [filteredStudents, onOpenDrilldown, P]);

  // 12. SGPA Change (vs Previous Sem)
  const sgpaProgressChart = useMemo(() => {
    const increased: typeof filteredStudents = [];
    const unchanged: typeof filteredStudents = [];
    const decreased: typeof filteredStudents = [];
    const noPrev: typeof filteredStudents = [];

    for (const s of filteredStudents) {
      const d = getSgpaDelta(s);
      if (d === null) noPrev.push(s);
      else if (d > 0.001) increased.push(s);
      else if (d < -0.001) decreased.push(s);
      else unchanged.push(s);
    }

    const buckets = [
      { label: 'Increased', list: increased, color: P.pass },
      { label: 'Unchanged', list: unchanged, color: P.primary },
      { label: 'Decreased', list: decreased, color: P.fail },
      { label: 'No Prev Sem', list: noPrev, color: P.muted },
    ];
    const comparable = increased.length + unchanged.length + decreased.length;
    const incPct = comparable > 0 ? ((increased.length / comparable) * 100).toFixed(1) : '0.0';
    return {
      option: {
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
        grid: { top: 28, left: 44, right: 16, bottom: 36 },
        xAxis: { type: 'category', data: buckets.map((b) => b.label) },
        yAxis: { type: 'value' },
        series: [
          {
            name: 'Students',
            type: 'bar',
            label: { show: true, position: 'top', fontWeight: 600 },
            data: buckets.map((b) => ({
              value: b.list.length,
              itemStyle: { color: b.color, borderRadius: [5, 5, 0, 0] },
            })),
          },
        ],
      },
      insight:
        comparable > 0
          ? `${increased.length} of ${comparable} comparable students (${incPct}%) improved their SGPA vs the previous semester; ${decreased.length} dropped.`
          : 'No students in this selection have both a numeric current and previous semester SGPA to compare.',
      onClick: (p: { name?: string }) => {
        const hit = buckets.find((b) => b.label === p.name);
        if (!hit) return;
        onOpenDrilldown({
          title: `SGPA Change: ${hit.label}`,
          seatNos: hit.list.map((s) => s.seatNo),
        });
      },
    };
  }, [filteredStudents, onOpenDrilldown, P]);

  // 13. Subject Correlation Heatmap
  const corrHeatmap = useMemo(() => {
    const matrix: Array<[number, number, number]> = [];
    activeCodes.forEach((c1, i) => {
      activeCodes.forEach((c2, j) => {
        const xs: number[] = [];
        const ys: number[] = [];
        for (const s of groupStudents) {
          const v1 = s.subjects[c1]?.percentage ?? null;
          const v2 = s.subjects[c2]?.percentage ?? null;
          if (v1 !== null && v2 !== null) {
            xs.push(v1);
            ys.push(v2);
          }
        }
        const r = i === j ? 1 : pearsonCorrelation(xs, ys) ?? 0;
        matrix.push([i, j, Number(r.toFixed(2))]);
      });
    });
    const labels = activeCodes.map((c) => `${c}`);
    return {
      option: {
        tooltip: {
          position: 'top',
          formatter: (p: { data: [number, number, number] }) => {
            const c1 = activeCodes[p.data[0]];
            const c2 = activeCodes[p.data[1]];
            const n1 = groupStudents[0]?.subjects[c1]?.name ?? getSubjectName(effectiveGroup, c1);
            const n2 = groupStudents[0]?.subjects[c2]?.name ?? getSubjectName(effectiveGroup, c2);
            return `${n1} vs ${n2}: r = ${p.data[2]}`;
          },
        },
        grid: { top: 12, left: 50, right: 56, bottom: 32 },
        xAxis: { type: 'category', data: labels },
        yAxis: { type: 'category', data: labels },
        visualMap: {
          min: -1,
          max: 1,
          orient: 'vertical',
          right: 0,
          top: 'center',
          textStyle: { color: isDark ? '#cbd5e1' : '#1e242b' },
          inRange: {
            color: isDark
              ? ['#9f1239', '#1e293b', '#2563eb', '#2dd4bf']
              : [P.heatLow, P.neutralMid, P.heatHigh],
          },
        },
        series: [
          {
            type: 'heatmap',
            data: matrix,
            itemStyle: {
              borderColor: isDark ? '#0f172a' : '#f7f9f5',
              borderWidth: 2,
              borderRadius: 4,
            },
            label: {
              show: true,
              fontSize: 10,
              fontWeight: 600,
              color: isDark ? '#f8fafc' : '#1e242b',
            },
          },
        ],
      },
      insight: insightCorrelationHeatmap(labels, matrix),
    };
  }, [groupStudents, activeCodes, effectiveGroup, P]);

  // 14. Backlog Count Distribution
  const backlogDist = useMemo(() => {
    const buckets = [
      { key: '0', label: '0 Backlogs', color: P.pass, match: (n: number) => n === 0 },
      { key: '1', label: '1 Backlog', color: P.warn, match: (n: number) => n === 1 },
      { key: '2', label: '2 Backlogs', color: P.orange, match: (n: number) => n === 2 },
      { key: '3+', label: '3+ Backlogs', color: P.fail, match: (n: number) => n >= 3 },
    ];
    const data = buckets.map((b) => ({
      name: b.label,
      value: filteredStudents.filter((s) => b.match(s.failedSubjects.length)).length,
      itemStyle: { color: b.color, borderRadius: [5, 5, 0, 0] },
    }));
    const withBacklog = filteredStudents.filter((s) => s.failedSubjects.length > 0).length;
    return {
      option: {
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
        grid: { top: 20, left: 40, right: 16, bottom: 32 },
        xAxis: { type: 'category', data: buckets.map((b) => b.label) },
        yAxis: { type: 'value' },
        series: [{ name: 'Students', type: 'bar', data }],
      },
      insight: `${filteredStudents.length - withBacklog} students have 0 backlogs, while ${withBacklog} have 1 or more failed subjects.`,
      onClick: (p: { name?: string }) => {
        const b = buckets.find((x) => x.label === p.name);
        if (!b) return;
        const seats = filteredStudents
          .filter((s) => b.match(s.failedSubjects.length))
          .map((s) => s.seatNo);
        onOpenDrilldown({ title: `Backlog Distribution: ${b.label}`, seatNos: seats });
      },
    };
  }, [filteredStudents, onOpenDrilldown, P]);

  // 15. Performance Tier Breakdown
  const perfTiers = useMemo(() => {
    const tiers = [
      { label: 'Distinction (75%+)', color: P.pass, test: (s: (typeof filteredStudents)[number]) => s.result === 'PASS' && (s.percentage ?? 0) >= 75 },
      { label: 'First Class (60–75%)', color: P.primary, test: (s: (typeof filteredStudents)[number]) => s.result === 'PASS' && (s.percentage ?? 0) >= 60 && (s.percentage ?? 0) < 75 },
      { label: 'Second Class (50–60%)', color: P.sky, test: (s: (typeof filteredStudents)[number]) => s.result === 'PASS' && (s.percentage ?? 0) >= 50 && (s.percentage ?? 0) < 60 },
      { label: 'Pass Class (<50%)', color: P.muted, test: (s: (typeof filteredStudents)[number]) => s.result === 'PASS' && (s.percentage ?? 0) < 50 },
      { label: 'Fail / AB / WD', color: P.fail, test: (s: (typeof filteredStudents)[number]) => s.result !== 'PASS' },
    ];
    const data = tiers.map((t) => ({
      name: t.label,
      value: filteredStudents.filter(t.test).length,
      itemStyle: { color: t.color },
    })).filter((d) => d.value > 0);
    const distCount = filteredStudents.filter(tiers[0].test).length;
    const distPct = filteredStudents.length > 0 ? ((distCount / filteredStudents.length) * 100).toFixed(1) : '0.0';
    return {
      option: {
        tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
        legend: { bottom: 0, type: 'scroll' },
        series: [{ type: 'pie', radius: ['42%', '68%'], center: ['50%', '43%'], data }],
      },
      insight: `${distCount} students (${distPct}%) earned Distinction (75%+ overall percentage).`,
      onClick: (p: { name?: string }) => {
        const t = tiers.find((x) => x.label === p.name);
        if (!t) return;
        const seats = filteredStudents.filter(t.test).map((s) => s.seatNo);
        onOpenDrilldown({ title: `Performance Tier: ${t.label}`, seatNos: seats });
      },
    };
  }, [filteredStudents, onOpenDrilldown, P]);

  // 16. Group × Gender Matrix
  const groupGenderMatrix = useMemo(() => {
    const combos: Array<{ label: string; group: string; gender: string }> = [];
    const groups = Array.from(new Set(filteredStudents.map((s) => s.group))).filter(Boolean).sort();
    const genders = Array.from(new Set(filteredStudents.map((s) => s.gender))).filter(Boolean).sort();
    for (const g of groups) {
      for (const gen of genders) {
        combos.push({ label: `${g === 'Data Science' ? 'DS' : g === 'General' ? 'Gen' : g} · ${gen}`, group: g, gender: gen });
      }
    }
    const stats = combos.map((c) => {
      const sub = filteredStudents.filter((s) => s.group === c.group && s.gender === c.gender);
      return { ...c, st: computeOverviewStats(sub) };
    });
    const best = [...stats].filter((x) => x.st.avgSgpa !== null).sort((a, b) => (b.st.avgSgpa ?? 0) - (a.st.avgSgpa ?? 0))[0];
    return {
      option: {
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
        legend: { bottom: 0 },
        grid: { top: 20, left: 48, right: 16, bottom: 48 },
        xAxis: { type: 'category', data: stats.map((x) => x.label) },
        yAxis: { type: 'value', max: 100 },
        series: [
          {
            name: 'Pass %',
            type: 'bar',
            data: stats.map((x) => Number(x.st.passPercentage.toFixed(2))),
            itemStyle: { color: P.pass, borderRadius: [5, 5, 0, 0] },
          },
          {
            name: 'Avg SGPA (×10)',
            type: 'bar',
            data: stats.map((x) => Number(((x.st.avgSgpa ?? 0) * 10).toFixed(2))),
            itemStyle: { color: P.primary, borderRadius: [5, 5, 0, 0] },
          },
        ],
      },
      insight: best
        ? `${best.label} leads with an average SGPA of ${best.st.avgSgpa?.toFixed(2)} and ${best.st.passPercentage.toFixed(1)}% pass rate.`
        : 'Not enough subgroup data to compare Group × Gender cohorts.',
      onClick: (p: { name?: string }) => {
        const match = stats.find((x) => x.label === p.name);
        if (!match) return;
        const seats = filteredStudents
          .filter((s) => s.group === match.group && s.gender === match.gender)
          .map((s) => s.seatNo);
        onOpenDrilldown({ title: `Cohort: ${match.label}`, seatNos: seats });
      },
    };
  }, [filteredStudents, onOpenDrilldown, P]);

  // 17. SGPA vs Exam Total Scatter
  const sgpaTotalScatter = useMemo(() => {
    const groups = Array.from(new Set(filteredStudents.map((s) => s.group))).filter(Boolean).sort();
    const palette = P.series;
    const series = groups.map((g, gi) => ({
      name: g,
      type: 'scatter',
      symbolSize: 8,
      itemStyle: { color: palette[gi % palette.length] },
      data: filteredStudents
        .filter((s) => s.group === g && s.result === 'PASS' && s.sgpaNum !== null && s.examTotal.num !== null)
        .map((s) => [s.examTotal.num!, s.sgpaNum!, s.name, s.seatNo]),
    }));
    return {
      option: {
        tooltip: {
          trigger: 'item',
          formatter: (p: { data: [number, number, string, string] }) =>
            `<strong>${p.data[2]}</strong> (Seat ${p.data[3]})<br/>Total: ${p.data[0]}/550 · SGPA: ${p.data[1]}`,
        },
        legend: { bottom: 0 },
        grid: { top: 20, left: 60, right: 24, bottom: 68 },
        xAxis: {
          type: 'value',
          name: 'Total (550)',
          nameLocation: 'middle',
          nameGap: 26,
          nameTextStyle: { fontWeight: 600 },
          min: 'dataMin',
        },
        yAxis: {
          type: 'value',
          name: 'SGPA',
          nameLocation: 'middle',
          nameGap: 40,
          nameTextStyle: { fontWeight: 600 },
          min: 'dataMin',
          max: 10,
        },
        series,
      },
      insight: 'Shows how closely overall marks (out of 550) translate into credit-weighted SGPA for passed students.',
      onClick: (p: { data?: [number, number, string, string] }) => {
        if (p.data?.[3]) {
          onOpenDrilldown({ title: `Selected Student: ${p.data[2]}`, seatNos: [p.data[3]] });
        }
      },
    };
  }, [filteredStudents, onOpenDrilldown, P]);

  // 18. Grace Marks & Ordinance Impact
  const graceImpact = useMemo(() => {
    const withGrace = filteredStudents.filter((s) => s.graceMarks.trim() !== '');
    const noGrace = filteredStudents.filter((s) => s.graceMarks.trim() === '');
    const withOrd = filteredStudents.filter((s) => s.ordinance.trim() !== '');
    const labels = ['With Grace', 'No Grace', 'With Ordinance'];
    const counts = [withGrace.length, noGrace.length, withOrd.length];
    return {
      option: {
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
        grid: { top: 28, left: 40, right: 16, bottom: 32 },
        xAxis: { type: 'category', data: labels },
        yAxis: { type: 'value' },
        series: [
          {
            name: 'Students',
            type: 'bar',
            label: { show: true, position: 'top', fontWeight: 600 },
            data: counts.map((v, i) => ({
              value: v,
              itemStyle: {
                color: [P.warn, P.primary, P.secondary][i],
                borderRadius: [5, 5, 0, 0],
              },
            })),
          },
        ],
      },
      insight: `${withGrace.length} students received grace marks and ${withOrd.length} carry an ordinance notation in this selection.`,
      onClick: (p: { name?: string }) => {
        const list =
          p.name === 'With Grace'
            ? withGrace
            : p.name === 'No Grace'
              ? noGrace
              : withOrd;
        onOpenDrilldown({
          title: `Grace / Ordinance: ${p.name}`,
          seatNos: list.map((s) => s.seatNo),
        });
      },
    };
  }, [filteredStudents, onOpenDrilldown, P]);

  // Custom Builder (advanced, accurate, clickable, with trend/average line & insight)
  const builderResult = useMemo(() => {
    const xLabel = getFieldLabel(safeBX, filteredStudents);
    const yLabel = getFieldLabel(safeBY, filteredStudents);
    const aggLabel = validAgg.find((a) => a.value === safeBAgg)?.label ?? '';
    const palette = P.series;

    if (bType === 'scatter') {
      const splitValues =
        safeBSplit === 'none'
          ? ['All']
          : Array.from(new Set(filteredStudents.map((s) => extractCategoryValue(s, safeBSplit)))).sort();

      const allNumericPts: Array<[number, number]> = [];
      const series: Array<Record<string, unknown>> = splitValues.map((sv, idx) => {
        const data: Array<[number, number, string, string]> = [];
        for (const s of filteredStudents) {
          if (safeBSplit !== 'none' && extractCategoryValue(s, safeBSplit) !== sv) continue;
          const x = extractNumericValue(s, safeBX);
          const y = extractNumericValue(s, safeBY);
          if (x !== null && y !== null) {
            data.push([x, y, s.name, s.seatNo]);
            allNumericPts.push([x, y]);
          }
        }
        return {
          name: sv === 'All' ? 'Students' : sv,
          type: 'scatter',
          symbolSize: 8,
          itemStyle: { color: `${palette[idx % palette.length]}cc` },
          data,
        };
      });

      const trend = bShowRefLine ? computeTrendLine(allNumericPts) : null;
      if (trend) {
        series.push({
          name: `Trend (R²=${trend.r2.toFixed(2)})`,
          type: 'line',
          symbol: 'none',
          lineStyle: { type: 'dashed', width: 2, color: '#94a3b8' },
          data: trend.linePoints,
          tooltip: { show: false },
        });
      }

      const r =
        allNumericPts.length >= 2
          ? pearsonCorrelation(
              allNumericPts.map((p) => p[0]),
              allNumericPts.map((p) => p[1]),
            )
          : null;

      return {
        option: {
          tooltip: {
            trigger: 'item',
            formatter: (p: { data?: [number, number, string, string]; seriesName?: string }) => {
              if (!p.data || p.data.length < 4) return '';
              return `<strong>${p.data[2]}</strong> (Seat ${p.data[3]})<br/>${xLabel}: ${formatMeasureValue(p.data[0], safeBX as BuilderYMeasure)}<br/>${yLabel}: ${formatMeasureValue(p.data[1], safeBY)}`;
            },
          },
          legend: { bottom: 0, type: 'scroll' },
          grid: { top: 24, left: 68, right: 24, bottom: 72 },
          xAxis: {
            type: 'value',
            name: xLabel,
            nameLocation: 'middle',
            nameGap: 28,
            nameTextStyle: { fontWeight: 600 },
            min: 'dataMin',
          },
          yAxis: {
            type: 'value',
            name: yLabel,
            nameLocation: 'middle',
            nameGap: 48,
            nameTextStyle: { fontWeight: 600 },
            min: 'dataMin',
          },
          series,
        },
        insight:
          allNumericPts.length >= 2 && r !== null
            ? `Plotted ${allNumericPts.length} students comparing ${xLabel} vs ${yLabel}. Pearson correlation r = ${r.toFixed(2)}${trend ? ` (R² = ${trend.r2.toFixed(2)})` : ''} — ${Math.abs(r) >= 0.7 ? 'strong' : Math.abs(r) >= 0.4 ? 'moderate' : 'weak'} ${r >= 0 ? 'positive' : 'negative'} relationship.`
            : `Plotted ${allNumericPts.length} valid data point${allNumericPts.length === 1 ? '' : 's'} for ${xLabel} vs ${yLabel}.`,
        onClick: (p: unknown) => {
          const data = (p as { data?: [number, number, string, string] })?.data;
          if (data?.[3]) {
            onOpenDrilldown({ title: `Selected Student: ${data[2]}`, seatNos: [data[3]] });
          }
        },
      };
    }

    const rawCategories = Array.from(
      new Set(filteredStudents.map((s) => extractCategoryValue(s, safeBX))),
    );

    const computeMetric = (subset: typeof filteredStudents): number | null => {
      if (subset.length === 0) return null;
      if (safeBY === 'count') return subset.length;
      if (safeBY === 'passPct') {
        return Number(((subset.filter((x) => x.result === 'PASS').length / subset.length) * 100).toFixed(2));
      }
      if (safeBY === 'failPct') {
        return Number(((subset.filter((x) => x.result === 'FAIL').length / subset.length) * 100).toFixed(2));
      }
      const vals = subset
        .map((s) => extractNumericValue(s, safeBY))
        .filter((v): v is number => v !== null);
      return aggregateValues(vals, safeBAgg);
    };

    const categoriesWithTotal = rawCategories.map((cat) => {
      const subset = filteredStudents.filter((s) => extractCategoryValue(s, safeBX) === cat);
      return { cat, val: computeMetric(subset) ?? 0, count: subset.length };
    });

    if (bSort === 'valueDesc') categoriesWithTotal.sort((a, b) => b.val - a.val);
    else if (bSort === 'valueAsc') categoriesWithTotal.sort((a, b) => a.val - b.val);
    else categoriesWithTotal.sort((a, b) => a.cat.localeCompare(b.cat));

    const categories = categoriesWithTotal.map((c) => c.cat);

    if (bType === 'pie' || bType === 'donut') {
      const data = categoriesWithTotal.map((c, i) => ({
        name: c.cat,
        value: c.count,
        itemStyle: { color: palette[i % palette.length] },
      }));
      const top = [...data].sort((a, b) => b.value - a.value)[0];
      const total = data.reduce((a, b) => a + b.value, 0);
      return {
        option: {
          tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
          legend: { bottom: 0, type: 'scroll' },
          series: [
            {
              type: 'pie',
              radius: bType === 'donut' ? ['44%', '72%'] : '68%',
              center: ['50%', '44%'],
              itemStyle: { borderRadius: 5, borderColor: '#fff', borderWidth: 1.5 },
              label: {
                show: bShowLabels,
                formatter: '{b}: {c} ({d}%)',
              },
              data,
            },
          ],
        },
        insight: top
          ? `"${top.name}" is the largest ${xLabel} segment with ${top.value} of ${total} students (${((top.value / Math.max(1, total)) * 100).toFixed(1)}%).`
          : 'No data available for this selection.',
        onClick: (p: unknown) => {
          const name = (p as { name?: string })?.name;
          if (!name) return;
          const seats = filteredStudents
            .filter((s) => extractCategoryValue(s, safeBX) === name)
            .map((s) => s.seatNo);
          onOpenDrilldown({ title: `${xLabel}: ${name}`, seatNos: seats });
        },
      };
    }

    const splitValues =
      safeBSplit === 'none'
        ? ['All']
        : Array.from(new Set(filteredStudents.map((s) => extractCategoryValue(s, safeBSplit)))).sort();

    const isHorizontal = bType === 'horizontalBar';
    const isStacked = bType === 'stackedBar';
    const eType = bType === 'area' ? 'line' : isHorizontal || isStacked ? 'bar' : bType;

    const allSeriesVals: number[] = [];
    const series: Array<Record<string, unknown>> = splitValues.map((sv, idx) => {
      const data = categories.map((cat) => {
        const subset = filteredStudents.filter(
          (s) =>
            extractCategoryValue(s, safeBX) === cat &&
            (safeBSplit === 'none' || extractCategoryValue(s, safeBSplit) === sv),
        );
        const v = computeMetric(subset);
        if (v !== null) allSeriesVals.push(v);
        return v ?? 0;
      });

      const s: Record<string, unknown> = {
        name: sv === 'All' ? `${yLabel}${aggLabel ? ` (${aggLabel})` : ''}` : sv,
        type: eType,
        smooth: eType === 'line',
        stack: isStacked ? 'total' : undefined,
        areaStyle: bType === 'area' ? { opacity: 0.22 } : undefined,
        itemStyle: {
          color: palette[idx % palette.length],
          borderRadius: eType === 'bar' && !isStacked ? (isHorizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]) : undefined,
        },
        label: {
          show: bShowLabels && !isStacked,
          position: isHorizontal ? 'right' : 'top',
          fontSize: 10,
          formatter: (p: { value: number }) =>
            isPercentMeasure(safeBY) ? `${p.value.toFixed(1)}%` : String(p.value),
        },
        data,
      };
      return s;
    });

    const overallAvg = bShowRefLine && !isStacked && allSeriesVals.length > 1 ? mean(allSeriesVals) : null;
    if (overallAvg !== null && series.length > 0) {
      series[0].markLine = {
        symbol: 'none',
        lineStyle: { type: 'dashed', color: '#94a3b8' },
        label: {
          formatter: `Avg: ${formatMeasureValue(overallAvg, safeBY)}`,
          position: isHorizontal ? 'insideEndTop' : 'insideEndTop',
        },
        data: [isHorizontal ? { xAxis: Number(overallAvg.toFixed(2)) } : { yAxis: Number(overallAvg.toFixed(2)) }],
      };
    }

    const best = [...categoriesWithTotal].sort((a, b) => b.val - a.val)[0];
    const worst = [...categoriesWithTotal].sort((a, b) => a.val - b.val)[0];

    const valueAxis = {
      type: 'value',
      name: `${yLabel}${aggLabel ? ` · ${aggLabel}` : ''}`,
      nameLocation: 'middle',
      nameGap: isHorizontal ? 28 : 48,
      nameTextStyle: { fontWeight: 600 },
      max: isPercentMeasure(safeBY) && !isStacked ? 100 : undefined,
      axisLabel: {
        formatter: isPercentMeasure(safeBY) && !isStacked ? '{value}%' : '{value}',
      },
    };
    const catAxis = {
      type: 'category',
      data: categories,
      name: isHorizontal ? '' : xLabel,
      nameLocation: 'middle',
      nameGap: 30,
      nameTextStyle: { fontWeight: 600 },
    };

    return {
      option: {
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: eType === 'bar' ? 'shadow' : 'line' },
          valueFormatter: (v: number) => formatMeasureValue(v, safeBY),
        },
        legend: { bottom: 0, type: 'scroll' },
        grid: isHorizontal
          ? { top: 24, left: 120, right: 42, bottom: 68 }
          : { top: 28, left: 68, right: 20, bottom: 72 },
        xAxis: isHorizontal ? valueAxis : catAxis,
        yAxis: isHorizontal ? catAxis : valueAxis,
        series,
      },
      insight: best
        ? `Across ${categories.length} ${xLabel} categories${safeBSplit !== 'none' ? ` (split by ${getFieldLabel(safeBSplit, filteredStudents)})` : ''}, overall "${best.cat}" leads with ${formatMeasureValue(best.val, safeBY)}${worst && worst.cat !== best.cat ? ` vs "${worst.cat}" at ${formatMeasureValue(worst.val, safeBY)}` : ''}.`
        : 'No data available for this combination.',
      onClick: (p: unknown) => {
        const param = p as { name?: string; seriesName?: string };
        if (!param.name) return;
        const seats = filteredStudents
          .filter(
            (s) =>
              extractCategoryValue(s, safeBX) === param.name &&
              (safeBSplit === 'none' || !param.seriesName || extractCategoryValue(s, safeBSplit) === param.seriesName),
          )
          .map((s) => s.seatNo);
        onOpenDrilldown({
          title: `${xLabel}: ${param.name}${safeBSplit !== 'none' && param.seriesName ? ` · ${param.seriesName}` : ''}`,
          seatNos: seats,
        });
      },
    };
  }, [filteredStudents, bType, safeBX, safeBY, safeBAgg, safeBSplit, bSort, bShowLabels, bShowRefLine, validAgg, onOpenDrilldown, P]);

  if (filteredStudents.length === 0) {
    return (
      <EmptyState
        title="No charts available"
        description="Upload a result file or clear active filters to generate automatic visualizations."
        onUploadClick={() => onNavigate('upload')}
      />
    );
  }

  const allChartConfigs: Array<{
    id: string;
    title: string;
    option: Record<string, unknown>;
    insight: string;
    height: number;
    span2?: boolean;
    onClick?: (params: unknown) => void;
  }> = [
    { id: 'resultDonut', title: '1. Result Distribution', ...resultDonut, onClick: (p) => resultDonut.onClick(p as { name?: string }), height: 280 },
    { id: 'sgpaHist', title: '2. SGPA Histogram (Passed)', ...sgpaHist, onClick: (p) => sgpaHist.onClick(p as { name?: string }), height: 280 },
    { id: 'gradeBar', title: `3. Grade Distribution (${effectiveGroup})`, ...gradeBar, onClick: (p) => gradeBar.onClick(p as { name?: string; seriesName?: string }), height: 280 },
    { id: 'subjPassBar', title: `4. Subject Pass % (${effectiveGroup})`, ...subjPassBar, onClick: (p) => subjPassBar.onClick(p as { name?: string }), height: 280 },
    { id: 'subjAvgBar', title: `5. Subject Average % (${effectiveGroup})`, ...subjAvgBar, height: 280 },
    { id: 'intExtScatter', title: '6. Internal vs External Scatter', ...intExtScatter, onClick: (p) => intExtScatter.onClick(p as { data?: [number, number, string, string] }), height: 280 },
    { id: 'thPrBar', title: `7. Theory vs Practical (${effectiveGroup})`, ...thPrBar, height: 280 },
    { id: 'boxplot', title: `8. Subject Marks Box Plot (${effectiveGroup}, %)`, ...boxplot, height: 280 },
    { id: 'semTrend', title: '9. Semester SGPA Trend', ...semTrend, height: 280 },
    { id: 'groupCmp', title: '10. Group Comparison', ...groupCmp, onClick: (p) => groupCmp.onClick(p as { name?: string }), height: 280 },
    { id: 'genderCmp', title: '11. Gender Comparison', ...genderCmp, onClick: (p) => genderCmp.onClick(p as { name?: string }), height: 280 },
    { id: 'sgpaProgressChart', title: '12. SGPA Change (vs Previous Sem)', ...sgpaProgressChart, onClick: (p) => sgpaProgressChart.onClick(p as { name?: string }), height: 280 },
    { id: 'corrHeatmap', title: `13. Subject Correlation Heatmap (${effectiveGroup})`, ...corrHeatmap, height: 320, span2: true },
    { id: 'backlogDist', title: '14. Backlog Count Distribution', ...backlogDist, onClick: (p) => backlogDist.onClick(p as { name?: string }), height: 280 },
    { id: 'perfTiers', title: '15. Performance Tier Breakdown', ...perfTiers, onClick: (p) => perfTiers.onClick(p as { name?: string }), height: 280 },
    { id: 'groupGenderMatrix', title: '16. Group × Gender Matrix', ...groupGenderMatrix, onClick: (p) => groupGenderMatrix.onClick(p as { name?: string }), height: 280 },
    { id: 'sgpaTotalScatter', title: '17. SGPA vs Exam Total Scatter', ...sgpaTotalScatter, onClick: (p) => sgpaTotalScatter.onClick(p as { data?: [number, number, string, string] }), height: 280 },
    { id: 'graceImpact', title: '18. Grace Marks & Ordinance Impact', ...graceImpact, onClick: (p) => graceImpact.onClick(p as { name?: string }), height: 280, span2: true },
  ];

  const handleDownloadAllPdf = () => {
    const items: ChartPdfItem[] = [];
    for (const c of allChartConfigs) {
      const url = chartRefs.current[c.id]?.getDataURL(2);
      if (url) items.push({ title: c.title, insight: c.insight, dataUrl: url });
    }
    exportAllChartsPdf(items, formatActiveFilters(filters));
  };

  return (
    <div className="space-y-4">
      {/* Header controls (aligns Go to ... left + Download All Charts right on one line) */}
      <div className={`flex flex-wrap items-center gap-3 ${backControl ? 'justify-between' : 'justify-end'}`}>
        {backControl}
        <Button variant="primary" size="sm" onClick={handleDownloadAllPdf}>
          <FileText className="h-3.5 w-3.5" />
          Download All Charts (PDF)
        </Button>
      </div>

      {/* 13 Automatic Dynamic Charts */}
      <div className="grid grid-cols-1 gap-3.5 sm:gap-5 lg:grid-cols-2">
        {allChartConfigs.map((c) => (
          <Card key={c.id} className={`flex flex-col p-3 sm:p-4 ${c.span2 ? 'lg:col-span-2' : ''}`}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{c.title}</h3>
              <button
                onClick={() => {
                  const url = chartRefs.current[c.id]?.getDataURL(2);
                  if (url) downloadDataUrl(url, `${c.id}.png`);
                }}
                title="Download chart as PNG"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Download className="h-3 w-3" />
                PNG
              </button>
            </div>
            <EChartWrapper
              ref={(el) => {
                chartRefs.current[c.id] = el;
              }}
              option={c.option}
              height={c.height}
              onChartClick={c.onClick}
            />
            <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
              <strong className="text-slate-800 dark:text-slate-100">Insight:</strong> {c.insight}
            </p>
          </Card>
        ))}
      </div>

      {/* Custom Chart Builder */}
      <Card className="p-3.5 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-blue-600" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Custom Chart Builder
              </h3>
              <p className="text-xs text-slate-500">
                Build custom charts across groups, tiers, backlogs, grace status, and subjects — click any bar, slice, or dot to inspect students.
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              const url = chartRefs.current.customBuilder?.getDataURL(2);
              if (url) downloadDataUrl(url, 'custom-chart.png');
            }}
            title="Download custom chart as PNG"
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            PNG
          </button>
        </div>

        <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <SelectField
            label="Chart Type"
            value={bType}
            onChange={(v) => setBType(v as BuilderChartType)}
            options={[
              { value: 'bar', label: 'Bar Chart' },
              { value: 'stackedBar', label: 'Stacked Bar' },
              { value: 'horizontalBar', label: 'Horizontal Bar' },
              { value: 'line', label: 'Line Chart' },
              { value: 'area', label: 'Area Chart' },
              { value: 'pie', label: 'Pie Chart' },
              { value: 'donut', label: 'Donut Chart' },
              { value: 'scatter', label: 'Scatter Plot' },
            ]}
          />
          <SelectField
            label="X Field"
            value={safeBX}
            onChange={(v) => setBX(v as BuilderXField)}
            options={validX}
          />
          <SelectField
            label="Y Measure"
            value={safeBY}
            onChange={(v) => setBY(v as BuilderYMeasure)}
            options={validY}
          />
          {validAgg.length > 0 && (
            <SelectField
              label="Aggregation"
              value={safeBAgg}
              onChange={(v) => setBAgg(v as BuilderAgg)}
              options={validAgg}
            />
          )}
          {bType !== 'pie' && bType !== 'donut' && (
            <SelectField
              label="Split By"
              value={safeBSplit}
              onChange={(v) => setBSplit(v as BuilderSplitBy)}
              options={SPLIT_BY_OPTIONS.filter((o) => o.value === 'none' || o.value !== safeBX)}
            />
          )}
          {bType !== 'scatter' && (
            <SelectField
              label="Sort Order"
              value={bSort}
              onChange={(v) => setBSort(v as BuilderSortOrder)}
              options={[
                { value: 'label', label: 'Label (A → Z)' },
                { value: 'valueDesc', label: 'Value (High → Low)' },
                { value: 'valueAsc', label: 'Value (Low → High)' },
              ]}
            />
          )}
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
          {bType !== 'scatter' && (
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={bShowLabels}
                onChange={(e) => setBShowLabels(e.target.checked)}
                className="accent-blue-600"
              />
              Show data labels
            </label>
          )}
          {bType !== 'pie' && bType !== 'donut' && bType !== 'stackedBar' && (
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={bShowRefLine}
                onChange={(e) => setBShowRefLine(e.target.checked)}
                className="accent-blue-600"
              />
              {bType === 'scatter' ? 'Show trend line (R²)' : 'Show average line'}
            </label>
          )}
        </div>

        <EChartWrapper
          ref={(el) => {
            chartRefs.current.customBuilder = el;
          }}
          option={builderResult.option}
          height={360}
          onChartClick={builderResult.onClick}
        />
        <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
          <strong className="text-slate-800 dark:text-slate-100">Insight:</strong> {builderResult.insight}
        </p>
      </Card>
    </div>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="block text-xs">
      <span className="mb-1 block font-semibold text-slate-600 dark:text-slate-300">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
