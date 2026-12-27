import { useMemo } from 'react';
import type { EChartsCoreOption } from 'echarts';
import type { ParsedDataset, StudentRecord } from '../../types/student';
import type { DrilldownState } from '../../types/filters';
import { computeConnectedAnalytics } from '../../lib/merger/connectedAnalytics';
import { useTheme } from '../../context/ThemeContext';
import { EChartWrapper } from '../charts/EChartWrapper';
import { Card } from '../ui';

function getSeg(s: StudentRecord, raw: string): string {
  const cleaned = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (cleaned) return cleaned.toUpperCase();
  const res = String(s.result ?? '').toUpperCase();
  const ms = (s.extraFields?.['MATCH STATUS'] ?? '').trim().toUpperCase();
  if (ms === 'ATKT' || res === 'ATKT') return 'ATKT';
  if (ms === 'WITHDRAWN' || res === 'WITHDRAWN') return 'WITHDRAWN';
  return 'Not Specified';
}

function normGender(raw: string): string {
  const u = (raw ?? '').trim().toUpperCase();
  if (!u) return 'Not Specified';
  if (u === 'F' || u.startsWith('FEM')) return 'Female';
  if (u === 'M' || u.startsWith('MAL')) return 'Male';
  return u;
}

function ChartCard({
  title,
  subtitle,
  option,
  height = 300,
  onChartClick,
}: {
  title: string;
  subtitle?: string;
  option: EChartsCoreOption;
  height?: number;
  onChartClick?: (params: unknown) => void;
}) {
  return (
    <Card className="p-4">
      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#1e242b] dark:text-slate-100">{title}</h3>
          {subtitle && <p className="text-[11px] text-[#5c6670] dark:text-slate-400">{subtitle}</p>}
        </div>
        {onChartClick && (
          <span className="text-[10px] font-medium text-[#5880da] dark:text-sky-400">
            Click bar/slice for details
          </span>
        )}
      </div>
      <EChartWrapper option={option} height={height} onChartClick={onChartClick} />
    </Card>
  );
}

export function ConnectedChartsPanel({
  dataset,
  onOpenDrilldown,
}: {
  dataset: ParsedDataset;
  onOpenDrilldown?: (d: DrilldownState) => void;
}) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const extraColumns = dataset.summary.extraColumns ?? [];

  const analytics = useMemo(
    () => computeConnectedAnalytics(dataset.students, extraColumns),
    [dataset.students, extraColumns],
  );

  const axisText = isDark ? '#cbd5e1' : '#4b5563';
  const splitLine = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(30,36,43,0.08)';
  const palette = ['#5880da', '#b6e865', '#92c3f7', '#f5d64e', '#7b9de6', '#ec6b68', '#a78bfa', '#34d399'];

  // 1. Division-wise Pass % & Avg SGPA (Dual-axis)
  const divisionPerfOption = useMemo<EChartsCoreOption | null>(() => {
    if (analytics.divisionStats.length === 0) return null;
    const labels = analytics.divisionStats.map((d) => d.label);
    return {
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, textStyle: { color: axisText } },
      grid: { top: 28, left: 45, right: 45, bottom: 48 },
      xAxis: { type: 'category', data: labels, axisLabel: { color: axisText } },
      yAxis: [
        { type: 'value', name: 'Pass %', min: 0, max: 100, axisLabel: { color: axisText, formatter: '{value}%' }, splitLine: { lineStyle: { color: splitLine } } },
        { type: 'value', name: 'Avg SGPA', min: 0, max: 10, axisLabel: { color: axisText }, splitLine: { show: false } },
      ],
      series: [
        {
          name: 'Pass %',
          type: 'bar',
          data: analytics.divisionStats.map((d) => Number(d.passRate.toFixed(1))),
          itemStyle: { color: '#5880da', borderRadius: [8, 8, 0, 0] },
          barMaxWidth: 44,
        },
        {
          name: 'Avg SGPA',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 8,
          data: analytics.divisionStats.map((d) => (d.avgSgpa !== null ? Number(d.avgSgpa.toFixed(2)) : null)),
          itemStyle: { color: '#84cc16' },
          lineStyle: { width: 3 },
        },
      ],
    };
  }, [analytics.divisionStats, axisText, splitLine]);

  // 2. Division-wise Pass vs Fail Stacked Bar
  const divisionPassFailOption = useMemo<EChartsCoreOption | null>(() => {
    if (analytics.divisionStats.length === 0) return null;
    const labels = analytics.divisionStats.map((d) => d.label);
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0, textStyle: { color: axisText } },
      grid: { top: 24, left: 42, right: 16, bottom: 48 },
      xAxis: { type: 'category', data: labels, axisLabel: { color: axisText } },
      yAxis: { type: 'value', axisLabel: { color: axisText }, splitLine: { lineStyle: { color: splitLine } } },
      series: [
        {
          name: 'Passed',
          type: 'bar',
          stack: 'total',
          data: analytics.divisionStats.map((d) => d.passed),
          itemStyle: { color: '#a3e635' },
          barMaxWidth: 44,
        },
        {
          name: 'Failed',
          type: 'bar',
          stack: 'total',
          data: analytics.divisionStats.map((d) => d.failed),
          itemStyle: { color: '#f87171' },
          barMaxWidth: 44,
        },
        {
          name: 'Absent / Other',
          type: 'bar',
          stack: 'total',
          data: analytics.divisionStats.map((d) => d.absent + d.withdrawn),
          itemStyle: { color: '#f5d64e', borderRadius: [6, 6, 0, 0] },
          barMaxWidth: 44,
        },
      ],
    };
  }, [analytics.divisionStats, axisText, splitLine]);

  // 3. Gender-wise Pass vs Fail & Avg SGPA
  const genderOption = useMemo<EChartsCoreOption>(() => {
    const labels = analytics.genderStats.map((g) => g.label);
    return {
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, textStyle: { color: axisText } },
      grid: { top: 28, left: 45, right: 45, bottom: 48 },
      xAxis: { type: 'category', data: labels, axisLabel: { color: axisText } },
      yAxis: [
        { type: 'value', name: 'Students', axisLabel: { color: axisText }, splitLine: { lineStyle: { color: splitLine } } },
        { type: 'value', name: 'Avg SGPA', min: 0, max: 10, axisLabel: { color: axisText }, splitLine: { show: false } },
      ],
      series: [
        {
          name: 'Passed',
          type: 'bar',
          data: analytics.genderStats.map((g) => g.passed),
          itemStyle: { color: '#5880da', borderRadius: [6, 6, 0, 0] },
          barMaxWidth: 36,
        },
        {
          name: 'Failed',
          type: 'bar',
          data: analytics.genderStats.map((g) => g.failed),
          itemStyle: { color: '#f87171', borderRadius: [6, 6, 0, 0] },
          barMaxWidth: 36,
        },
        {
          name: 'Avg SGPA',
          type: 'line',
          yAxisIndex: 1,
          symbolSize: 9,
          data: analytics.genderStats.map((g) => (g.avgSgpa !== null ? Number(g.avgSgpa.toFixed(2)) : null)),
          itemStyle: { color: '#84cc16' },
          lineStyle: { width: 3 },
        },
      ],
    };
  }, [analytics.genderStats, axisText, splitLine]);

  // 4. Category-wise Distribution Donut
  const categoryDonutOption = useMemo<EChartsCoreOption | null>(() => {
    if (analytics.categoryStats.length === 0) return null;
    return {
      tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
      legend: { bottom: 0, textStyle: { color: axisText } },
      color: palette,
      series: [
        {
          name: analytics.detectedCategoryCol ?? 'Category',
          type: 'pie',
          radius: ['42%', '70%'],
          center: ['50%', '44%'],
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 6, borderColor: isDark ? '#0f172a' : '#f7f9f5', borderWidth: 2 },
          label: { color: axisText, formatter: '{b}: {c}' },
          data: analytics.categoryStats.map((c) => ({ name: c.label, value: c.count })),
        },
      ],
    };
  }, [analytics.categoryStats, analytics.detectedCategoryCol, axisText, isDark]);

  // 5. Category-wise Pass % & Avg SGPA
  const categoryPerfOption = useMemo<EChartsCoreOption | null>(() => {
    if (analytics.categoryStats.length === 0) return null;
    return {
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, textStyle: { color: axisText } },
      grid: { top: 28, left: 45, right: 45, bottom: 52 },
      xAxis: {
        type: 'category',
        data: analytics.categoryStats.map((c) => c.label),
        axisLabel: { color: axisText, rotate: analytics.categoryStats.length > 5 ? 18 : 0 },
      },
      yAxis: [
        { type: 'value', name: 'Pass %', min: 0, max: 100, axisLabel: { color: axisText, formatter: '{value}%' }, splitLine: { lineStyle: { color: splitLine } } },
        { type: 'value', name: 'Avg SGPA', min: 0, max: 10, axisLabel: { color: axisText }, splitLine: { show: false } },
      ],
      series: [
        {
          name: 'Pass %',
          type: 'bar',
          data: analytics.categoryStats.map((c) => Number(c.passRate.toFixed(1))),
          itemStyle: { color: '#92c3f7', borderRadius: [8, 8, 0, 0] },
          barMaxWidth: 42,
        },
        {
          name: 'Avg SGPA',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 8,
          data: analytics.categoryStats.map((c) => (c.avgSgpa !== null ? Number(c.avgSgpa.toFixed(2)) : null)),
          itemStyle: { color: '#5880da' },
          lineStyle: { width: 3 },
        },
      ],
    };
  }, [analytics.categoryStats, axisText, splitLine]);

  // 6. Division × Gender Split
  const divGenderOption = useMemo<EChartsCoreOption | null>(() => {
    if (analytics.divisionStats.length === 0) return null;
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0, textStyle: { color: axisText } },
      grid: { top: 24, left: 42, right: 16, bottom: 48 },
      xAxis: {
        type: 'category',
        data: analytics.divisionStats.map((d) => d.label),
        axisLabel: { color: axisText },
      },
      yAxis: { type: 'value', axisLabel: { color: axisText }, splitLine: { lineStyle: { color: splitLine } } },
      series: [
        {
          name: 'Female',
          type: 'bar',
          stack: 'gender',
          data: analytics.divisionStats.map((d) => d.femaleCount),
          itemStyle: { color: '#ec4899' },
          barMaxWidth: 44,
        },
        {
          name: 'Male',
          type: 'bar',
          stack: 'gender',
          data: analytics.divisionStats.map((d) => d.maleCount),
          itemStyle: { color: '#5880da', borderRadius: [6, 6, 0, 0] },
          barMaxWidth: 44,
        },
      ],
    };
  }, [analytics.divisionStats, axisText, splitLine]);

  // 7. Blood Group Distribution
  const bloodOption = useMemo<EChartsCoreOption | null>(() => {
    if (analytics.bloodGroupStats.length === 0) return null;
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { top: 24, left: 42, right: 16, bottom: 36 },
      xAxis: {
        type: 'category',
        data: analytics.bloodGroupStats.map((b) => b.label),
        axisLabel: { color: axisText },
      },
      yAxis: { type: 'value', axisLabel: { color: axisText }, splitLine: { lineStyle: { color: splitLine } } },
      series: [
        {
          name: 'Students',
          type: 'bar',
          data: analytics.bloodGroupStats.map((b) => b.count),
          itemStyle: { color: '#ef4444', borderRadius: [8, 8, 0, 0] },
          barMaxWidth: 38,
        },
      ],
    };
  }, [analytics.bloodGroupStats, axisText, splitLine]);

  // 8. Connected Column Coverage Horizontal Bar
  const coverageOption = useMemo<EChartsCoreOption | null>(() => {
    if (analytics.columnCoverage.length === 0) return null;
    const sorted = [...analytics.columnCoverage].sort((a, b) => a.fillPct - b.fillPct);
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: number) => `${v}%` },
      grid: { top: 16, left: 130, right: 44, bottom: 28 },
      xAxis: { type: 'value', min: 0, max: 100, axisLabel: { color: axisText, formatter: '{value}%' }, splitLine: { lineStyle: { color: splitLine } } },
      yAxis: { type: 'category', data: sorted.map((c) => c.column), axisLabel: { color: axisText, fontSize: 11 } },
      series: [
        {
          name: 'Coverage %',
          type: 'bar',
          data: sorted.map((c) => ({
            value: Number(c.fillPct.toFixed(1)),
            itemStyle: {
              color: c.fillPct >= 90 ? '#22c55e' : c.fillPct >= 60 ? '#5880da' : '#f59e0b',
              borderRadius: [0, 6, 6, 0],
            },
          })),
          label: { show: true, position: 'right', formatter: '{c}%', color: axisText, fontSize: 10 },
          barMaxWidth: 20,
        },
      ],
    };
  }, [analytics.columnCoverage, axisText, splitLine]);

  const detectedGenderCol = extraColumns.find((c) => /\b(GENDER|SEX)\b/i.test(c.trim())) ?? null;
  const openList = (title: string, subtitle: string, list: StudentRecord[], extraField?: string | null) => {
    if (!onOpenDrilldown) return;
    onOpenDrilldown({
      title,
      subtitle: `${subtitle} · ${list.length} student(s)`,
      seatNos: list.map((s) => s.seatNo),
      context: extraField ? { type: 'extra', subjectCode: '', extraField } : undefined,
    });
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {divisionPerfOption && (
        <ChartCard
          title="Division-wise Pass % & Avg SGPA"
          subtitle="Compare pass rate and average SGPA across all divisions."
          option={divisionPerfOption}
          onChartClick={(raw) => {
            const p = raw as { name?: string };
            if (!p.name || !analytics.detectedDivisionCol) return;
            const list = dataset.students.filter((s) => getSeg(s, s.extraFields?.[analytics.detectedDivisionCol!] ?? '') === p.name);
            openList(`${p.name} — All Students`, 'Division-wise Pass % & Avg SGPA', list, analytics.detectedDivisionCol);
          }}
        />
      )}
      {divisionPassFailOption && (
        <ChartCard
          title="Division-wise Pass vs Fail Breakdown"
          subtitle="Exact count of passed, failed, and absent/withdrawn students per division."
          option={divisionPassFailOption}
          onChartClick={(raw) => {
            const p = raw as { name?: string; seriesName?: string };
            if (!p.name || !analytics.detectedDivisionCol) return;
            const divList = dataset.students.filter((s) => getSeg(s, s.extraFields?.[analytics.detectedDivisionCol!] ?? '') === p.name);
            const filtered =
              p.seriesName === 'Passed'
                ? divList.filter((s) => String(s.result).toUpperCase() === 'PASS')
                : p.seriesName === 'Failed'
                  ? divList.filter((s) => String(s.result).toUpperCase() === 'FAIL')
                  : divList.filter((s) => ['ABSENT', 'WITHDRAWN'].includes(String(s.result).toUpperCase()));
            openList(`${p.name} — ${p.seriesName ?? 'Students'}`, 'Division-wise Pass vs Fail', filtered, analytics.detectedDivisionCol);
          }}
        />
      )}
      <ChartCard
        title="Gender-wise Results & Avg SGPA"
        subtitle="Headcount comparison of passed/failed students alongside average SGPA."
        option={genderOption}
        onChartClick={(raw) => {
          const p = raw as { name?: string; seriesName?: string };
          if (!p.name) return;
          const gList = dataset.students.filter((s) => normGender(s.gender || (detectedGenderCol ? s.extraFields?.[detectedGenderCol] ?? '' : '')) === p.name);
          const filtered =
            p.seriesName === 'Passed'
              ? gList.filter((s) => String(s.result).toUpperCase() === 'PASS')
              : p.seriesName === 'Failed'
                ? gList.filter((s) => String(s.result).toUpperCase() === 'FAIL')
                : gList;
          openList(`${p.name} — ${p.seriesName ?? 'Students'}`, 'Gender-wise Results', filtered);
        }}
      />
      {divGenderOption && (
        <ChartCard
          title="Division × Gender Student Split"
          subtitle="Female vs Male student count inside each division."
          option={divGenderOption}
          onChartClick={(raw) => {
            const p = raw as { name?: string; seriesName?: string };
            if (!p.name || !analytics.detectedDivisionCol) return;
            const list = dataset.students.filter(
              (s) =>
                getSeg(s, s.extraFields?.[analytics.detectedDivisionCol!] ?? '') === p.name &&
                (!p.seriesName || normGender(s.gender || (detectedGenderCol ? s.extraFields?.[detectedGenderCol] ?? '' : '')) === p.seriesName),
            );
            openList(`${p.name} — ${p.seriesName ?? 'Students'}`, 'Division × Gender', list, analytics.detectedDivisionCol);
          }}
        />
      )}
      {categoryDonutOption && (
        <ChartCard
          title={`Category Distribution (${analytics.detectedCategoryCol})`}
          subtitle="Share of students across each category."
          option={categoryDonutOption}
          onChartClick={(raw) => {
            const p = raw as { name?: string };
            if (!p.name || !analytics.detectedCategoryCol) return;
            const list = dataset.students.filter((s) => getSeg(s, s.extraFields?.[analytics.detectedCategoryCol!] ?? '') === p.name);
            openList(`${p.name} — Category`, analytics.detectedCategoryCol, list, analytics.detectedCategoryCol);
          }}
        />
      )}
      {categoryPerfOption && (
        <ChartCard
          title={`Category-wise Pass % & Avg SGPA (${analytics.detectedCategoryCol})`}
          subtitle="Performance comparison across categories."
          option={categoryPerfOption}
          onChartClick={(raw) => {
            const p = raw as { name?: string };
            if (!p.name || !analytics.detectedCategoryCol) return;
            const list = dataset.students.filter((s) => getSeg(s, s.extraFields?.[analytics.detectedCategoryCol!] ?? '') === p.name);
            openList(`${p.name} — Category`, analytics.detectedCategoryCol, list, analytics.detectedCategoryCol);
          }}
        />
      )}
      {bloodOption && (
        <ChartCard
          title={`Blood Group Distribution (${analytics.detectedBloodGroupCol})`}
          subtitle="Student count by blood group."
          option={bloodOption}
          onChartClick={(raw) => {
            const p = raw as { name?: string };
            if (!p.name || !analytics.detectedBloodGroupCol) return;
            const list = dataset.students.filter((s) => getSeg(s, s.extraFields?.[analytics.detectedBloodGroupCol!] ?? '') === p.name);
            openList(`${p.name} — Blood Group`, analytics.detectedBloodGroupCol, list, analytics.detectedBloodGroupCol);
          }}
        />
      )}
      {coverageOption && (
        <ChartCard
          title="Connected Column Completeness (%)"
          subtitle="Shows which connected columns are most complete vs missing data."
          option={coverageOption}
          height={Math.max(260, analytics.columnCoverage.length * 28 + 40)}
          onChartClick={(raw) => {
            const p = raw as { name?: string };
            if (!p.name) return;
            const col = p.name;
            const list = dataset.students.filter((s) => Boolean((s.extraFields?.[col] ?? '').trim() !== ''));
            openList(`${col} — Filled`, 'Connected Column Coverage', list, col);
          }}
        />
      )}
    </div>
  );
}
