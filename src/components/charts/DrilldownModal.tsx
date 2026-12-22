import { useEffect, useMemo, useState } from 'react';
import { Search, RotateCcw, Download, FileText } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Modal, GroupBadge, ResultBadge } from '../ui';
import type { DrilldownState } from '../../types/filters';
import type { StudentRecord } from '../../types/student';
import { formatPercent } from '../../lib/analytics/stats';
import { getSgpaDelta } from '../../lib/analytics/derivedColumns';
import { formatGraceText } from '../../lib/analytics/graceDisplay';

function escapeCsv(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function safeFileName(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'students';
}

function exportDrilldownCsv(title: string, rows: StudentRecord[]) {
  const hasGraceOrOrd = rows.some((s) => s.graceMarks.trim() !== '' || s.ordinance.trim() !== '');
  const headers = [
    'Seat No', 'SP ID', 'Student Name', 'Group', 'Gender', 'SGPA', 'SGPA Δ', 'Total', '%', 'Result',
    ...(hasGraceOrOrd ? ['Grace Marks', 'Ordinance'] : []),
  ];
  const lines = [
    headers.map(escapeCsv).join(','),
    ...rows.map((s) => {
      const d = getSgpaDelta(s);
      return [
        s.seatNo,
        s.spId,
        s.name,
        s.group,
        s.gender,
        s.sgpaRaw || '',
        d !== null ? `${d >= 0 ? '+' : ''}${d.toFixed(2)}` : '',
        s.examTotal.raw || '',
        s.percentage !== null ? `${s.percentage.toFixed(2)}%` : '',
        s.result,
        ...(hasGraceOrOrd ? [formatGraceText(s.graceMarks), s.ordinance] : []),
      ]
        .map(escapeCsv)
        .join(',');
    }),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeFileName(title)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function exportDrilldownPdf(title: string, subtitle: string | undefined, rows: StudentRecord[]) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFontSize(14);
  doc.text(title, 36, 36);
  doc.setFontSize(9);
  doc.setTextColor(100);
  const meta = [subtitle, `${rows.length} students`, `Generated ${new Date().toLocaleDateString()}`]
    .filter(Boolean)
    .join(' · ');
  doc.text(meta, 36, 52);

  const hasGraceOrOrd = rows.some((s) => s.graceMarks.trim() !== '' || s.ordinance.trim() !== '');
  autoTable(doc, {
    startY: 64,
    head: [[
      'Seat No', 'SP ID', 'Student Name', 'Group', 'Gender', 'SGPA', 'SGPA Δ', 'Total', '%', 'Result',
      ...(hasGraceOrOrd ? ['Grace Marks', 'Ordinance'] : []),
    ]],
    body: rows.map((s) => {
      const d = getSgpaDelta(s);
      return [
        s.seatNo,
        s.spId,
        s.name,
        s.group,
        s.gender,
        s.sgpaRaw || '—',
        d !== null ? `${d >= 0 ? '+' : ''}${d.toFixed(2)}` : '—',
        s.examTotal.raw || '—',
        formatPercent(s.percentage),
        s.result,
        ...(hasGraceOrOrd ? [formatGraceText(s.graceMarks) || '—', s.ordinance || '—'] : []),
      ];
    }),
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [37, 99, 235] },
    margin: { left: 36, right: 36 },
  });

  doc.save(`${safeFileName(title)}.pdf`);
}

type SortOption =
  | 'default'
  | 'delta_desc'
  | 'delta_asc'
  | 'sgpa_desc'
  | 'sgpa_lowest_passed'
  | 'sgpa_asc'
  | 'total_desc'
  | 'name_asc';

export function DrilldownModal({
  drilldown,
  allStudents,
  onClose,
  onViewStudent,
}: {
  drilldown: DrilldownState | null;
  allStudents: StudentRecord[];
  onClose: () => void;
  onViewStudent: (seatNo: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [genderFilter, setGenderFilter] = useState('');
  const [resultFilter, setResultFilter] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('default');

  useEffect(() => {
    setSearch('');
    setGroupFilter('');
    setGenderFilter('');
    setResultFilter('');
    setSortBy('default');
  }, [drilldown]);

  const baseMatched = useMemo(() => {
    if (!drilldown) return [];
    const bySeat = new Map(allStudents.map((s) => [s.seatNo, s]));
    const ordered: StudentRecord[] = [];
    for (const seat of drilldown.seatNos) {
      const s = bySeat.get(seat);
      if (s) ordered.push(s);
    }
    return ordered;
  }, [drilldown, allStudents]);

  const groups = useMemo(
    () => Array.from(new Set(baseMatched.map((s) => s.group))).filter(Boolean).sort(),
    [baseMatched],
  );
  const genders = useMemo(
    () => Array.from(new Set(baseMatched.map((s) => s.gender))).filter(Boolean).sort(),
    [baseMatched],
  );
  const results = useMemo(
    () => Array.from(new Set(baseMatched.map((s) => s.result))).filter(Boolean).sort(),
    [baseMatched],
  );

  const matched = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = baseMatched.filter((s) => {
      if (q) {
        const hit =
          s.name.toLowerCase().includes(q) ||
          s.seatNo.toLowerCase().includes(q) ||
          s.spId.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (groupFilter && s.group !== groupFilter) return false;
      if (genderFilter && s.gender !== genderFilter) return false;
      if (resultFilter && s.result !== resultFilter) return false;
      return true;
    });

    if (sortBy === 'delta_desc') {
      return [...filtered].sort((a, b) => (getSgpaDelta(b) ?? -999) - (getSgpaDelta(a) ?? -999));
    }
    if (sortBy === 'delta_asc') {
      return [...filtered].sort((a, b) => (getSgpaDelta(a) ?? 999) - (getSgpaDelta(b) ?? 999));
    }
    if (sortBy === 'sgpa_desc') {
      return [...filtered].sort((a, b) => {
        const aPass = a.result === 'PASS' && a.sgpaNum !== null ? 1 : 0;
        const bPass = b.result === 'PASS' && b.sgpaNum !== null ? 1 : 0;
        if (aPass !== bPass) return bPass - aPass;
        return (b.sgpaNum ?? -1) - (a.sgpaNum ?? -1) || (b.examTotal.num ?? -1) - (a.examTotal.num ?? -1);
      });
    }
    if (sortBy === 'sgpa_lowest_passed') {
      return [...filtered]
        .filter((s) => s.result === 'PASS' && s.sgpaNum !== null)
        .sort((a, b) => (a.sgpaNum ?? 999) - (b.sgpaNum ?? 999) || (a.examTotal.num ?? 999) - (b.examTotal.num ?? 999));
    }
    if (sortBy === 'sgpa_asc') {
      return [...filtered].sort((a, b) => (a.sgpaNum ?? 999) - (b.sgpaNum ?? 999));
    }
    if (sortBy === 'total_desc') {
      return [...filtered].sort((a, b) => (b.examTotal.num ?? -1) - (a.examTotal.num ?? -1));
    }
    if (sortBy === 'name_asc') {
      return [...filtered].sort((a, b) => a.name.localeCompare(b.name));
    }
    return filtered;
  }, [baseMatched, search, groupFilter, genderFilter, resultFilter, sortBy]);

  const hasLocalFilter = Boolean(search.trim() || groupFilter || genderFilter || resultFilter || sortBy !== 'default');
  const showDeltaCol = useMemo(
    () => matched.some((s) => getSgpaDelta(s) !== null),
    [matched],
  );
  const showGraceCols = useMemo(
    () => matched.some((s) => s.graceMarks.trim() !== '' || s.ordinance.trim() !== ''),
    [matched],
  );

  return (
    <Modal
      open={Boolean(drilldown)}
      onClose={onClose}
      title={drilldown?.title ?? ''}
      subtitle={
        drilldown
          ? `${drilldown.subtitle ? `${drilldown.subtitle} · ` : ''}${matched.length}${matched.length !== baseMatched.length ? ` of ${baseMatched.length}` : ''} student${matched.length === 1 ? '' : 's'}`
          : undefined
      }
      maxWidth="max-w-5xl"
    >
      {baseMatched.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div className="relative w-full min-w-0 sm:w-auto sm:min-w-[190px] sm:flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter name, seat no, SP ID..."
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          {groups.length > 1 && (
            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              aria-label="Filter by group"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">All Groups</option>
              {groups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          )}

          {genders.length > 1 && (
            <select
              value={genderFilter}
              onChange={(e) => setGenderFilter(e.target.value)}
              aria-label="Filter by gender"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">All Genders</option>
              {genders.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          )}

          {results.length > 1 && (
            <select
              value={resultFilter}
              onChange={(e) => setResultFilter(e.target.value)}
              aria-label="Filter by result"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">All Results</option>
              {results.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          )}

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Sort students"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="default">Sort: Default</option>
            {showDeltaCol && <option value="delta_desc">SGPA Δ: Biggest Gain First</option>}
            {showDeltaCol && <option value="delta_asc">SGPA Δ: Biggest Drop First</option>}
            <option value="sgpa_desc">Highest Top (SGPA High → Low)</option>
            <option value="sgpa_lowest_passed">Lowest Top (Passed Only)</option>
            <option value="sgpa_asc">SGPA: Low → High (All)</option>
            <option value="total_desc">Total: High → Low</option>
            <option value="name_asc">Name: A → Z</option>
          </select>

          {hasLocalFilter && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setGroupFilter('');
                setGenderFilter('');
                setResultFilter('');
                setSortBy('default');
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}

          <button
            type="button"
            disabled={matched.length === 0}
            onClick={() => exportDrilldownCsv(drilldown?.title ?? 'students', matched)}
            className="inline-flex items-center gap-1 rounded-xl border border-[#d7ddd0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1e242b] hover:bg-[#eaeee6] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>

          <button
            type="button"
            disabled={matched.length === 0}
            onClick={() =>
              exportDrilldownPdf(
                drilldown?.title ?? 'Students',
                drilldown?.subtitle,
                matched,
              )
            }
            className="inline-flex items-center gap-1 rounded-xl border border-transparent bg-[#1e242b] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2c343e] disabled:opacity-50 dark:border-blue-600 dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            <FileText className="h-3.5 w-3.5" />
            PDF
          </button>
        </div>
      )}

      {matched.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">No students match this selection.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#dfe5d9] bg-white/70 dark:rounded-lg dark:border-slate-700 dark:bg-transparent">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#eaeee6] uppercase text-[#5c6670] dark:bg-slate-800 dark:text-slate-400">
              <tr>
                <th className="whitespace-nowrap px-3 py-2.5">Seat No</th>
                <th className="whitespace-nowrap px-3 py-2.5">SP ID</th>
                <th className="whitespace-nowrap px-3 py-2.5">Student Name</th>
                <th className="whitespace-nowrap px-3 py-2.5">Group</th>
                <th className="whitespace-nowrap px-3 py-2.5">Gender</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right">SGPA</th>
                {showDeltaCol && <th className="whitespace-nowrap px-3 py-2.5 text-right">SGPA Δ</th>}
                <th className="whitespace-nowrap px-3 py-2.5 text-right">Total</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right">%</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-center">Result</th>
                {showGraceCols && <th className="whitespace-nowrap px-3 py-2.5">Grace / Ordinance</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e6ebe0] dark:divide-slate-800">
              {matched.map((s) => {
                const delta = getSgpaDelta(s);
                return (
                <tr
                  key={s.seatNo}
                  onClick={() => {
                    onClose();
                    onViewStudent(s.seatNo);
                  }}
                  className="cursor-pointer hover:bg-[#bcdbfa]/30 dark:hover:bg-slate-800/60"
                >
                  <td className="px-3 py-2 font-mono">{s.seatNo}</td>
                  <td className="px-3 py-2 font-mono text-[#5c6670] dark:text-slate-500">{s.spId}</td>
                  <td className="px-3 py-2 font-semibold text-[#5880da] dark:text-blue-400">
                    {s.name}
                  </td>
                  <td className="px-3 py-2">
                    <GroupBadge group={s.group} />
                  </td>
                  <td className="px-3 py-2">{s.gender}</td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">
                    {s.sgpaRaw || '—'}
                  </td>
                  {showDeltaCol && (
                    <td className="px-3 py-2 text-right font-bold tabular-nums whitespace-nowrap">
                      {delta === null ? (
                        <span className="font-normal text-slate-400">—</span>
                      ) : delta > 0 ? (
                        <span className="text-emerald-700 dark:text-emerald-400">
                          +{delta.toFixed(2)}
                        </span>
                      ) : delta < 0 ? (
                        <span className="text-red-600 dark:text-rose-400">
                          {delta.toFixed(2)}
                        </span>
                      ) : (
                        <span className="text-slate-500">0.00</span>
                      )}
                    </td>
                  )}
                  <td className="px-3 py-2 text-right tabular-nums">{s.examTotal.raw || '—'}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatPercent(s.percentage)}</td>
                  <td className="px-3 py-2 text-center">
                    <ResultBadge result={s.result} />
                  </td>
                  {showGraceCols && (
                    <td className="px-3 py-2 text-[11px] whitespace-nowrap">
                      {s.graceMarks.trim() && (
                        <span className="font-medium text-amber-600 dark:text-amber-400">
                          {formatGraceText(s.graceMarks)}
                        </span>
                      )}
                      {s.graceMarks.trim() && s.ordinance.trim() && (
                        <span className="mx-1 text-slate-400">·</span>
                      )}
                      {s.ordinance.trim() && (
                        <span className="font-medium text-violet-600 dark:text-violet-400">
                          {s.ordinance}
                        </span>
                      )}
                      {!s.graceMarks.trim() && !s.ordinance.trim() && (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  )}
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
