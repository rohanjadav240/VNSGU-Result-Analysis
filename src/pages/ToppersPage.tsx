import { useEffect, useMemo, useState } from 'react';
import { Trophy, Download, FileText } from 'lucide-react';
import { getDatasetSubjectCodes, type SubjectCode } from '../types/student';
import { getSubjectName, SUBJECT_MAX_MARKS } from '../types/schema';
import { useFilters } from '../context/FilterContext';
import { rankPassedStudents, rankSubjectToppers, type RankedStudent } from '../lib/analytics/ranking';
import { formatPercent } from '../lib/analytics/stats';
import { Button, Card, EmptyState, GroupBadge } from '../components/ui';
import { exportToppersExcel } from '../lib/exports/excelExport';
import { exportToppersPdf } from '../lib/exports/pdfExport';
import type { AppPage } from '../types/filters';

type TopperMode = 'overall' | 'group' | 'gender' | 'subject';

export function ToppersPage({
  onNavigate,
  onSelectStudent,
}: {
  onNavigate: (page: AppPage) => void;
  onSelectStudent: (seatNo: string) => void;
}) {
  const { filteredStudents, filteredGroups, availableGenders, filters, pageState, updatePageState } = useFilters();
  const mode = pageState.toppersMode;
  const topN = pageState.toppersTopN;
  const subjectGroup = pageState.toppersSubjectGroup;
  const subjectCode = pageState.toppersSubjectCode as SubjectCode;
  const setMode = (v: TopperMode) => updatePageState({ toppersMode: v });
  const setTopN = (v: number) => updatePageState({ toppersTopN: v });
  const [topNInput, setTopNInput] = useState(String(topN));

  useEffect(() => {
    setTopNInput((prev) => (prev === '' && topN === 0 ? '' : String(topN)));
  }, [topN]);
  const setSubjectGroup = (v: string) => updatePageState({ toppersSubjectGroup: v });
  const setSubjectCode = (v: SubjectCode) => updatePageState({ toppersSubjectCode: v });

  const activeCodes = useMemo(() => getDatasetSubjectCodes(filteredStudents), [filteredStudents]);
  const effectiveSubjectCode = activeCodes.includes(subjectCode)
    ? subjectCode
    : activeCodes[0];
  const effectiveSubjectGroup = filteredGroups.includes(subjectGroup)
    ? subjectGroup
    : filteredGroups[0] ?? 'Data Science';

  const resolveSubjectName = (group: string, code: SubjectCode) =>
    filteredStudents.find((s) => s.group === group)?.subjects[code]?.name ??
    getSubjectName(group, code);

  const sections = useMemo<Array<{ title: string; rows: RankedStudent[]; isSubject?: boolean; maxMarks?: number }>>(() => {
    if (mode === 'overall') {
      return [{ title: `Overall Top ${topN}`, rows: rankPassedStudents(filteredStudents, topN) }];
    }
    if (mode === 'group') {
      return filteredGroups.map((g) => ({
        title: `${g} — Top ${topN}`,
        rows: rankPassedStudents(filteredStudents.filter((s) => s.group === g), topN),
      }));
    }
    if (mode === 'gender') {
      return availableGenders
        .map((g) => ({
          title: `${g} — Top ${topN}`,
          rows: rankPassedStudents(filteredStudents.filter((s) => s.gender === g), topN),
        }))
        .filter((sec) => sec.rows.length > 0);
    }
    const maxMarks = SUBJECT_MAX_MARKS[effectiveSubjectCode] ?? 100;
    return [
      {
        title: `${effectiveSubjectGroup} — ${effectiveSubjectCode}: ${resolveSubjectName(effectiveSubjectGroup, effectiveSubjectCode)} (Top ${topN})`,
        rows: rankSubjectToppers(filteredStudents, effectiveSubjectGroup, effectiveSubjectCode, topN),
        isSubject: true,
        maxMarks,
      },
    ];
  }, [mode, topN, filteredStudents, filteredGroups, availableGenders, effectiveSubjectGroup, effectiveSubjectCode]);

  if (filteredStudents.length === 0) {
    return (
      <EmptyState
        title="No toppers to display"
        description="Upload a result file or adjust global filters."
        onUploadClick={() => onNavigate('upload')}
      />
    );
  }

  return (
    <div className="space-y-5">
      <Card className="p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {(
              [
                ['overall', 'Overall'],
                ['group', 'By Group'],
                ['gender', 'By Gender'],
                ['subject', 'By Subject'],
              ] as Array<[TopperMode, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setMode(id)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 ${
                  mode === id
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}

            <div className="flex items-center gap-1.5 text-xs sm:ml-2">
              <span className="text-slate-500">Top N:</span>
              <input
                type="number"
                min={0}
                max={100}
                value={topNInput}
                onChange={(e) => {
                  const raw = e.target.value;
                  setTopNInput(raw);
                  if (raw === '') {
                    setTopN(0);
                    return;
                  }
                  const n = Number(raw);
                  if (Number.isFinite(n)) {
                    const clamped = Math.max(0, Math.min(100, Math.floor(n)));
                    setTopN(clamped);
                    if (clamped !== n) setTopNInput(String(clamped));
                  }
                }}
                onBlur={() => {
                  if (topNInput.trim() === '') {
                    setTopNInput('0');
                    setTopN(0);
                  }
                }}
                className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            {mode === 'subject' && (
              <>
                <select
                  value={effectiveSubjectGroup}
                  onChange={(e) => setSubjectGroup(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {filteredGroups.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                <select
                  value={effectiveSubjectCode}
                  onChange={(e) => setSubjectCode(e.target.value as SubjectCode)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {activeCodes.map((c) => (
                    <option key={c} value={c}>
                      {c} — {resolveSubjectName(effectiveSubjectGroup, c)}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => exportToppersExcel(sections, filters)}
            >
              <Download className="h-3.5 w-3.5" />
              Excel
            </Button>
            <Button
              size="sm"
              onClick={() => exportToppersPdf(sections, filters)}
            >
              <FileText className="h-3.5 w-3.5" />
              PDF
            </Button>
          </div>
        </div>
      </Card>

      {sections.map((section) => (
        <Card key={section.title} className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-700">
            <Trophy className="h-4 w-4 text-amber-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {section.title}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Rank</th>
                  <th className="px-4 py-2.5">Seat No</th>
                  <th className="px-4 py-2.5">SP ID</th>
                  <th className="px-4 py-2.5">Student Name</th>
                  <th className="px-4 py-2.5">Group</th>
                  <th className="px-4 py-2.5">Gender</th>
                  {section.isSubject ? (
                    <>
                      <th className="px-4 py-2.5 text-right">Subject Marks</th>
                      <th className="px-4 py-2.5 text-right">%</th>
                    </>
                  ) : (
                    <>
                      <th className="px-4 py-2.5 text-right">SGPA</th>
                      <th className="px-4 py-2.5 text-right">Total (550)</th>
                      <th className="px-4 py-2.5 text-right">%</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {section.rows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-6 text-center text-slate-500">
                      No ranked students match this selection.
                    </td>
                  </tr>
                ) : (
                  section.rows.map((r) => (
                    <tr
                      key={`${section.title}-${r.student.seatNo}`}
                      onClick={() => {
                        onSelectStudent(r.student.seatNo);
                        onNavigate('profile');
                      }}
                      className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <td className="px-4 py-2.5 font-bold tabular-nums">
                        {r.rank <= 3 ? (
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                            {r.rank}
                          </span>
                        ) : (
                          `#${r.rank}`
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono">{r.student.seatNo}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-500">{r.student.spId}</td>
                      <td className="px-4 py-2.5 font-medium text-blue-700 dark:text-blue-400">
                        {r.student.name}
                      </td>
                      <td className="px-4 py-2.5">
                        <GroupBadge group={r.student.group} />
                      </td>
                      <td className="px-4 py-2.5">{r.student.gender}</td>
                      {section.isSubject ? (
                        <>
                          <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                            {r.score} / {section.maxMarks}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">
                            {formatPercent((r.score / (section.maxMarks ?? 100)) * 100, 1)}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                            {r.student.sgpaRaw}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">
                            {r.student.examTotal.raw} / 550
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">
                            {formatPercent(r.student.percentage)}
                          </td>
                        </>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      ))}
    </div>
  );
}
