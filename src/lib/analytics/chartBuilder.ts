import type { StudentRecord, SubjectCode } from '../../types/student';
import { getDatasetSubjectCodes } from '../../types/student';
import { getBacklogCount, getPerformanceTier, getSgpaDelta, hasGraceMarks } from './derivedColumns';
import { mean } from './stats';

export type BuilderChartType =
  | 'bar'
  | 'stackedBar'
  | 'horizontalBar'
  | 'line'
  | 'area'
  | 'pie'
  | 'donut'
  | 'scatter';

export type BuilderXField =
  | 'group'
  | 'gender'
  | 'result'
  | 'batch'
  | 'examType'
  | 'tier'
  | 'backlogs'
  | 'grace'
  | 'ordinance'
  | 'sgpaBand'
  | 'sgpa'
  | 'percentage'
  | 'examTotal'
  | 'internalTotal'
  | 'externalTotal'
  | SubjectCode;

export type BuilderYMeasure =
  | 'count'
  | 'passPct'
  | 'failPct'
  | 'sgpa'
  | 'percentage'
  | 'examTotal'
  | 'internalTotal'
  | 'externalTotal'
  | 'backlogs'
  | 'sgpaDelta'
  | SubjectCode;

export type BuilderAgg = 'count' | 'avg' | 'median' | 'max' | 'min' | 'sum';
export type BuilderSplitBy = 'none' | 'group' | 'gender' | 'result' | 'batch' | 'tier' | 'grace';
export type BuilderSortOrder = 'label' | 'valueDesc' | 'valueAsc';

export interface BuilderOptionItem<T extends string> {
  value: T;
  label: string;
}

export const CATEGORICAL_X_FIELDS: Array<BuilderOptionItem<BuilderXField>> = [
  { value: 'group', label: 'Group' },
  { value: 'gender', label: 'Gender' },
  { value: 'result', label: 'Result' },
  { value: 'batch', label: 'Batch' },
  { value: 'examType', label: 'Exam Type' },
  { value: 'tier', label: 'Performance Tier' },
  { value: 'backlogs', label: 'Backlog Count' },
  { value: 'sgpaBand', label: 'SGPA Band' },
  { value: 'grace', label: 'Grace Status' },
  { value: 'ordinance', label: 'Ordinance Status' },
];

export const SPLIT_BY_OPTIONS: Array<BuilderOptionItem<BuilderSplitBy>> = [
  { value: 'none', label: 'None' },
  { value: 'group', label: 'Group' },
  { value: 'gender', label: 'Gender' },
  { value: 'result', label: 'Result' },
  { value: 'batch', label: 'Batch' },
  { value: 'tier', label: 'Performance Tier' },
  { value: 'grace', label: 'Grace Status' },
];

export function getValidXFields(
  chartType: BuilderChartType,
  students?: StudentRecord[],
): Array<BuilderOptionItem<BuilderXField>> {
  if (chartType !== 'scatter') return CATEGORICAL_X_FIELDS;
  const codes = getDatasetSubjectCodes(students ?? []);
  return [
    { value: 'internalTotal', label: 'Internal Total (275)' },
    { value: 'externalTotal', label: 'External Total (275)' },
    { value: 'examTotal', label: 'Exam Total (550)' },
    { value: 'percentage', label: 'Overall Percentage (%)' },
    { value: 'sgpa', label: 'SGPA (Passed)' },
    ...codes.map((c) => ({ value: c as BuilderXField, label: `${c} (%)` })),
  ];
}

export function getValidYMeasures(
  chartType: BuilderChartType,
  students?: StudentRecord[],
): Array<BuilderOptionItem<BuilderYMeasure>> {
  const codes = getDatasetSubjectCodes(students ?? []);
  const numericMeasures: Array<BuilderOptionItem<BuilderYMeasure>> = [
    { value: 'sgpa', label: 'SGPA (Passed)' },
    { value: 'percentage', label: 'Overall Percentage (%)' },
    { value: 'examTotal', label: 'Exam Total (550)' },
    { value: 'internalTotal', label: 'Internal Total (275)' },
    { value: 'externalTotal', label: 'External Total (275)' },
    { value: 'backlogs', label: 'Backlog Count' },
    { value: 'sgpaDelta', label: 'SGPA Change (Δ vs Prev)' },
    ...codes.map((c) => ({ value: c as BuilderYMeasure, label: `${c} (%)` })),
  ];

  if (chartType === 'scatter') return numericMeasures;
  if (chartType === 'pie' || chartType === 'donut') {
    return [{ value: 'count', label: 'Student Count' }];
  }
  return [
    { value: 'count', label: 'Student Count' },
    { value: 'passPct', label: 'Pass Rate (%)' },
    { value: 'failPct', label: 'Fail Rate (%)' },
    ...numericMeasures,
  ];
}

export function getValidAggregations(
  chartType: BuilderChartType,
  yMeasure: BuilderYMeasure,
): Array<BuilderOptionItem<BuilderAgg>> {
  if (chartType === 'scatter') return [];
  if (yMeasure === 'count' || yMeasure === 'passPct' || yMeasure === 'failPct') {
    return [{ value: 'count', label: yMeasure === 'count' ? 'Count' : 'Rate (%)' }];
  }
  if (yMeasure === 'backlogs') {
    return [
      { value: 'avg', label: 'Average' },
      { value: 'sum', label: 'Total Sum' },
      { value: 'max', label: 'Highest' },
      { value: 'median', label: 'Median' },
    ];
  }
  return [
    { value: 'avg', label: 'Average' },
    { value: 'median', label: 'Median' },
    { value: 'max', label: 'Highest' },
    { value: 'min', label: 'Lowest' },
  ];
}

export function getFieldLabel(
  field: BuilderXField | BuilderYMeasure | BuilderSplitBy,
  students?: StudentRecord[],
): string {
  const all = [
    ...CATEGORICAL_X_FIELDS,
    ...getValidXFields('scatter', students),
    ...getValidYMeasures('bar', students),
    ...SPLIT_BY_OPTIONS,
  ];
  return all.find((x) => x.value === field)?.label ?? String(field);
}

export function isPercentMeasure(y: BuilderYMeasure): boolean {
  return (
    y === 'passPct' ||
    y === 'failPct' ||
    y === 'percentage' ||
    ['MJ1', 'MJ2', 'MJ3', 'MN1', 'MN2', 'MN', 'AEC', 'SEC', 'VAC'].includes(y)
  );
}

export function extractNumericValue(
  s: StudentRecord,
  field: BuilderXField | BuilderYMeasure,
): number | null {
  switch (field) {
    case 'sgpa':
      return s.result === 'PASS' ? s.sgpaNum : null;
    case 'percentage':
      return s.percentage;
    case 'examTotal':
      return s.examTotal.num;
    case 'internalTotal':
      return s.internalTotal.num;
    case 'externalTotal':
      return s.externalTotal.num;
    case 'backlogs':
      return getBacklogCount(s);
    case 'sgpaDelta':
      return getSgpaDelta(s);
    case 'MJ1':
    case 'MJ2':
    case 'MJ3':
    case 'MN1':
    case 'MN2':
    case 'MN':
    case 'AEC':
    case 'SEC':
    case 'VAC':
      return s.subjects[field]?.percentage ?? null;
    default:
      return null;
  }
}

export function extractCategoryValue(
  s: StudentRecord,
  field: BuilderXField | BuilderSplitBy,
): string {
  switch (field) {
    case 'group':
      return s.group || 'Unknown';
    case 'gender':
      return s.gender || 'Unknown';
    case 'result':
      return s.result || 'Unknown';
    case 'batch':
      return s.batch || 'Unknown';
    case 'examType':
      return s.examType || 'Unknown';
    case 'tier':
      return getPerformanceTier(s);
    case 'backlogs': {
      const n = getBacklogCount(s);
      return n >= 3 ? '3+ Backlogs' : `${n} Backlog${n === 1 ? '' : 's'}`;
    }
    case 'grace':
      return hasGraceMarks(s) ? 'With Grace' : 'No Grace';
    case 'ordinance':
      return s.ordinance.trim() !== '' ? 'With Ordinance' : 'No Ordinance';
    case 'sgpaBand': {
      if (s.result !== 'PASS' || s.sgpaNum === null) return 'Not Passed';
      if (s.sgpaNum >= 9) return '9.0–10.0';
      if (s.sgpaNum >= 8) return '8.0–8.99';
      if (s.sgpaNum >= 7) return '7.0–7.99';
      if (s.sgpaNum >= 6) return '6.0–6.99';
      if (s.sgpaNum >= 5) return '5.0–5.99';
      return '< 5.0';
    }
    default:
      return 'All';
  }
}

export function aggregateValues(values: number[], agg: BuilderAgg): number | null {
  if (values.length === 0) return null;
  if (agg === 'count') return values.length;
  if (agg === 'sum') return Number(values.reduce((a, b) => a + b, 0).toFixed(2));
  if (agg === 'avg') return Number((mean(values) ?? 0).toFixed(2));
  if (agg === 'max') return Number(Math.max(...values).toFixed(2));
  if (agg === 'min') return Number(Math.min(...values).toFixed(2));
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const med = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  return Number(med.toFixed(2));
}

export function formatMeasureValue(val: number | null, y: BuilderYMeasure): string {
  if (val === null || Number.isNaN(val)) return '—';
  if (isPercentMeasure(y)) return `${val.toFixed(2)}%`;
  if (y === 'count') return String(Math.round(val));
  if (y === 'sgpaDelta') return `${val >= 0 ? '+' : ''}${val.toFixed(2)}`;
  return Number.isInteger(val) ? String(val) : val.toFixed(2);
}

/**
 * Simple least-squares trend line for scatter plots.
 * Returns null if fewer than 2 points or zero variance in X.
 */
export function computeTrendLine(
  points: Array<[number, number]>,
): { slope: number; intercept: number; r2: number; linePoints: Array<[number, number]> } | null {
  if (points.length < 2) return null;
  const n = points.length;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const mx = mean(xs);
  const my = mean(ys);
  if (mx === null || my === null) return null;

  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    num += dx * (ys[i] - my);
    den += dx * dx;
  }
  if (den === 0) return null;

  const slope = num / den;
  const intercept = my - slope * mx;
  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    const pred = slope * xs[i] + intercept;
    ssRes += (ys[i] - pred) ** 2;
    ssTot += (ys[i] - my) ** 2;
  }
  const r2 = ssTot === 0 ? 1 : Math.max(0, 1 - ssRes / ssTot);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  return {
    slope,
    intercept,
    r2,
    linePoints: [
      [minX, Number((slope * minX + intercept).toFixed(2))],
      [maxX, Number((slope * maxX + intercept).toFixed(2))],
    ],
  };
}
