import type { StudentRecord } from '../../types/student';

export interface GroupMetricRow {
  label: string;
  count: number;
  passed: number;
  failed: number;
  absent: number;
  withdrawn: number;
  passRate: number;
  avgSgpa: number | null;
  avgPct: number | null;
  withGrace: number;
  withOrdinance: number;
  topperName: string;
  /** All students tied for the highest SGPA (rank #1), sorted by percentage ascending. */
  toppers: Array<{ seatNo: string; name: string; sgpa: number | null; percentage: number | null }>;
  topperScore: string;
  maleCount: number;
  femaleCount: number;
}

export interface ColumnCoverage {
  column: string;
  filled: number;
  total: number;
  fillPct: number;
  uniqueValues: number;
}

export interface CrossTabCell {
  count: number;
  passRate: number;
  avgPct: number | null;
}

export interface CrossTabResult {
  rowLabel: string;
  colLabel: string;
  rows: string[];
  cols: string[];
  cells: Record<string, Record<string, CrossTabCell>>;
}

export interface ConnectedAnalyticsSummary {
  totalStudents: number;
  connectedCount: number;
  unconnectedCount: number;
  coveragePct: number;
  columnCoverage: ColumnCoverage[];
  genderStats: GroupMetricRow[];
  detectedDivisionCol: string | null;
  divisions: string[];
  divisionStats: GroupMetricRow[];
  divisionByGender: CrossTabResult | null;
  divisionByCategory: CrossTabResult | null;
  divisionByGroup: CrossTabResult | null;
  detectedCategoryCol: string | null;
  categoryStats: GroupMetricRow[];
  detectedBloodGroupCol: string | null;
  bloodGroupStats: GroupMetricRow[];
  categoryByGender: CrossTabResult | null;
  categoryByGroup: CrossTabResult | null;
  /** Connected columns with 2..20 unique values suitable for dropdown breakdown. */
  analyzableColumns: string[];
}

/** Normalize category aliases so e.g. SEBC(OBC)/OBC merge into SEBC and OPEN/GEN merge into GENERAL. */
export function normalizeCategoryValue(raw: string): string {
  const cleaned = (raw ?? '').replace(/\s+/g, ' ').trim().toUpperCase();
  if (!cleaned) return '';
  const compact = cleaned.replace(/[^A-Z0-9]/g, '');
  if (compact === 'SEBCOBC' || compact === 'OBCSEBC' || compact === 'OBC' || compact === 'SEBC') return 'SEBC';
  if (compact === 'OPEN' || compact === 'GEN' || compact === 'GENERALOPEN' || compact === 'GENERAL') return 'GENERAL';
  if (compact === 'SC') return 'SC';
  if (compact === 'ST') return 'ST';
  if (compact === 'EWS') return 'EWS';
  return cleaned;
}

export function getSegmentValue(s: StudentRecord, raw: string, isCategory = false): string {
  const cleaned = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (cleaned) return isCategory ? normalizeCategoryValue(cleaned) : cleaned.toUpperCase();
  const res = String(s.result ?? '').toUpperCase();
  const matchStatus = (s.extraFields?.['MATCH STATUS'] ?? '').trim().toUpperCase();
  if (matchStatus === 'ATKT' || res === 'ATKT') return 'ATKT';
  if (matchStatus === 'WITHDRAWN' || res === 'WITHDRAWN') return 'WITHDRAWN';
  return 'Not Specified';
}

export function normalizeGender(raw: string): string {
  const u = (raw ?? '').trim().toUpperCase();
  if (!u) return 'Not Specified';
  if (u === 'F' || u.startsWith('FEM')) return 'Female';
  if (u === 'M' || u.startsWith('MAL')) return 'Male';
  return u;
}

function isPassed(s: StudentRecord): boolean {
  return String(s.result).toUpperCase() === 'PASS';
}
function isFailed(s: StudentRecord): boolean {
  return String(s.result).toUpperCase() === 'FAIL';
}
function isAbsent(s: StudentRecord): boolean {
  return String(s.result).toUpperCase() === 'ABSENT';
}
function isWithdrawn(s: StudentRecord): boolean {
  return String(s.result).toUpperCase() === 'WITHDRAWN';
}

export function buildGroupMetrics(
  students: StudentRecord[],
  keyFn: (s: StudentRecord) => string,
): GroupMetricRow[] {
  const buckets = new Map<string, StudentRecord[]>();
  for (const s of students) {
    const key = keyFn(s) || 'Not Specified';
    const arr = buckets.get(key);
    if (arr) arr.push(s);
    else buckets.set(key, [s]);
  }

  const rows: GroupMetricRow[] = [];
  for (const [label, list] of buckets.entries()) {
    let passed = 0;
    let failed = 0;
    let absent = 0;
    let withdrawn = 0;
    let withGrace = 0;
    let withOrdinance = 0;
    let maleCount = 0;
    let femaleCount = 0;
    let sgpaSum = 0;
    let sgpaCount = 0;
    let pctSum = 0;
    let pctCount = 0;
    let maxSgpa = -Infinity;
    const passedWithSgpa: StudentRecord[] = [];
    const passedFallback: StudentRecord[] = [];

    for (const s of list) {
      if (isPassed(s)) passed++;
      else if (isFailed(s)) failed++;
      else if (isAbsent(s)) absent++;
      else if (isWithdrawn(s)) withdrawn++;

      if (s.graceMarks && s.graceMarks.trim() !== '') withGrace++;
      if (s.ordinance && s.ordinance.trim() !== '') withOrdinance++;

      const g = normalizeGender(s.gender || s.extraFields?.GENDER || '');
      if (g === 'Male') maleCount++;
      else if (g === 'Female') femaleCount++;

      if (s.sgpaNum !== null) {
        sgpaSum += s.sgpaNum;
        sgpaCount++;
      }
      if (s.percentage !== null) {
        pctSum += s.percentage;
        pctCount++;
      }

      if (isPassed(s)) {
        if (s.sgpaNum !== null) {
          passedWithSgpa.push(s);
          if (s.sgpaNum > maxSgpa) maxSgpa = s.sgpaNum;
        } else {
          passedFallback.push(s);
        }
      }
    }

    // Rank strictly by SGPA — collect ALL students tied at the highest SGPA,
    // ordered by percentage ascending (fallback to highest percentage only if no SGPA exists).
    let topperRecords: StudentRecord[] = [];
    if (passedWithSgpa.length > 0) {
      topperRecords = passedWithSgpa
        .filter((s) => Math.abs((s.sgpaNum ?? 0) - maxSgpa) < 1e-6)
        .sort((a, b) => (a.percentage ?? 999) - (b.percentage ?? 999));
    } else if (passedFallback.length > 0) {
      const maxPct = Math.max(...passedFallback.map((s) => s.percentage ?? -1));
      topperRecords = passedFallback.filter((s) => Math.abs((s.percentage ?? -1) - maxPct) < 1e-6);
    }

    const toppers = topperRecords.map((t) => ({
      seatNo: t.seatNo,
      name: t.name,
      sgpa: t.sgpaNum,
      percentage: t.percentage,
    }));
    const firstTopper = toppers[0] ?? null;

    const total = list.length;
    rows.push({
      label,
      count: total,
      passed,
      failed,
      absent,
      withdrawn,
      passRate: total > 0 ? (passed / total) * 100 : 0,
      avgSgpa: sgpaCount > 0 ? sgpaSum / sgpaCount : null,
      avgPct: pctCount > 0 ? pctSum / pctCount : null,
      withGrace,
      withOrdinance,
      topperName: toppers.length > 0 ? toppers.map((t) => t.name).join(', ') : '—',
      toppers,
      topperScore: firstTopper
        ? firstTopper.sgpa !== null
          ? `${firstTopper.sgpa.toFixed(2)} SGPA`
          : firstTopper.percentage !== null
            ? `${firstTopper.percentage.toFixed(1)}%`
            : '—'
        : '—',
      maleCount,
      femaleCount,
    });
  }

  return rows.sort((a, b) => {
    // Push "Not Specified" to the end
    if (a.label === 'Not Specified') return 1;
    if (b.label === 'Not Specified') return -1;
    return b.count - a.count;
  });
}

export function buildCrossTab(
  students: StudentRecord[],
  rowLabel: string,
  colLabel: string,
  rowKeyFn: (s: StudentRecord) => string,
  colKeyFn: (s: StudentRecord) => string,
): CrossTabResult {
  const rowSet = new Set<string>();
  const colSet = new Set<string>();
  const bucket = new Map<string, StudentRecord[]>();

  for (const s of students) {
    const r = rowKeyFn(s) || 'Not Specified';
    const c = colKeyFn(s) || 'Not Specified';
    rowSet.add(r);
    colSet.add(c);
    const k = `${r}|||${c}`;
    const arr = bucket.get(k);
    if (arr) arr.push(s);
    else bucket.set(k, [s]);
  }

  const rows = Array.from(rowSet).sort((a, b) => {
    if (a === 'Not Specified') return 1;
    if (b === 'Not Specified') return -1;
    return a.localeCompare(b);
  });
  const cols = Array.from(colSet).sort((a, b) => {
    if (a === 'Not Specified') return 1;
    if (b === 'Not Specified') return -1;
    return a.localeCompare(b);
  });

  const cells: Record<string, Record<string, CrossTabCell>> = {};
  for (const r of rows) {
    cells[r] = {};
    for (const c of cols) {
      const list = bucket.get(`${r}|||${c}`) ?? [];
      const passed = list.filter(isPassed).length;
      const pcts = list.map((x) => x.percentage).filter((v): v is number => v !== null);
      cells[r][c] = {
        count: list.length,
        passRate: list.length > 0 ? (passed / list.length) * 100 : 0,
        avgPct: pcts.length > 0 ? pcts.reduce((a, b) => a + b, 0) / pcts.length : null,
      };
    }
  }

  return { rowLabel, colLabel, rows, cols, cells };
}

function findColumn(columns: string[], regex: RegExp): string | null {
  return columns.find((c) => regex.test(c.trim())) ?? null;
}

export function computeConnectedAnalytics(
  students: StudentRecord[],
  extraColumns: string[],
): ConnectedAnalyticsSummary {
  const totalStudents = students.length;
  let connectedCount = 0;

  for (const s of students) {
    const ef = s.extraFields;
    if (ef && Object.values(ef).some((v) => v && v.trim() !== '')) {
      connectedCount++;
    }
  }

  const columnCoverage: ColumnCoverage[] = extraColumns.map((col) => {
    let filled = 0;
    const uniq = new Set<string>();
    for (const s of students) {
      const val = (s.extraFields?.[col] ?? '').trim();
      if (val) {
        filled++;
        uniq.add(val.toUpperCase());
      }
    }
    return {
      column: col,
      filled,
      total: totalStudents,
      fillPct: totalStudents > 0 ? (filled / totalStudents) * 100 : 0,
      uniqueValues: uniq.size,
    };
  });

  const analyzableColumns = columnCoverage
    .filter((c) => c.uniqueValues >= 2 && c.uniqueValues <= 20)
    .map((c) => c.column);

  const detectedGenderCol = findColumn(extraColumns, /\b(GENDER|SEX)\b/i);
  const detectedDivisionCol = findColumn(extraColumns, /^(?:DIV(?:ISION)?|CLASS\s*DIV|SEC(?:TION)?)$/i);
  const detectedCategoryCol = findColumn(extraColumns, /\b(CATEGORY|CASTE|SOCIAL\s*CAT)\b/i);
  const detectedBloodGroupCol = findColumn(extraColumns, /\b(BLOOD\s*GROUP|BLOOD)\b/i);

  const getDivision = (s: StudentRecord) =>
    getSegmentValue(s, detectedDivisionCol ? s.extraFields?.[detectedDivisionCol] ?? '' : '');
  const getGender = (s: StudentRecord) =>
    normalizeGender(s.gender || (detectedGenderCol ? s.extraFields?.[detectedGenderCol] ?? '' : ''));
  const getCategory = (s: StudentRecord) =>
    getSegmentValue(s, detectedCategoryCol ? s.extraFields?.[detectedCategoryCol] ?? '' : '', true);

  const genderStats = buildGroupMetrics(students, getGender);

  const divisionStats = detectedDivisionCol
    ? buildGroupMetrics(students, getDivision).sort((a, b) => {
        if (a.label === 'Not Specified') return 1;
        if (b.label === 'Not Specified') return -1;
        return a.label.localeCompare(b.label, undefined, { numeric: true });
      })
    : [];
  const divisions = divisionStats.map((d) => d.label);

  const divisionByGender = detectedDivisionCol
    ? buildCrossTab(students, detectedDivisionCol, 'Gender', getDivision, getGender)
    : null;
  const divisionByCategory =
    detectedDivisionCol && detectedCategoryCol
      ? buildCrossTab(students, detectedDivisionCol, detectedCategoryCol, getDivision, getCategory)
      : null;
  const divisionByGroup = detectedDivisionCol
    ? buildCrossTab(students, detectedDivisionCol, 'Group', getDivision, (s) => s.group || 'Not Specified')
    : null;

  const categoryStats = detectedCategoryCol
    ? buildGroupMetrics(students, getCategory)
    : [];

  const bloodGroupStats = detectedBloodGroupCol
    ? buildGroupMetrics(students, (s) => getSegmentValue(s, s.extraFields?.[detectedBloodGroupCol] ?? ''))
    : [];

  const categoryByGender = detectedCategoryCol
    ? buildCrossTab(students, detectedCategoryCol, 'Gender', getCategory, getGender)
    : null;

  const categoryByGroup = detectedCategoryCol
    ? buildCrossTab(students, detectedCategoryCol, 'Group', getCategory, (s) => s.group || 'Not Specified')
    : null;

  return {
    totalStudents,
    connectedCount,
    unconnectedCount: Math.max(0, totalStudents - connectedCount),
    coveragePct: totalStudents > 0 ? (connectedCount / totalStudents) * 100 : 0,
    columnCoverage,
    genderStats,
    detectedDivisionCol,
    divisions,
    divisionStats,
    divisionByGender,
    divisionByCategory,
    divisionByGroup,
    detectedCategoryCol,
    categoryStats,
    detectedBloodGroupCol,
    bloodGroupStats,
    categoryByGender,
    categoryByGroup,
    analyzableColumns,
  };
}
