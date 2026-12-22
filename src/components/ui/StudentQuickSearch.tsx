import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { StudentRecord } from '../../types/student';

export function StudentQuickSearch({
  students,
  onSelectStudent,
  placeholder = 'Search student by name, seat no, or SP ID...',
}: {
  students: StudentRecord[];
  onSelectStudent: (seatNo: string) => void;
  placeholder?: string;
}) {
  const [query, setQuery] = useState('');

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return students
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.seatNo.toLowerCase().includes(q) ||
          s.spId.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [students, query]);

  return (
    <div className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
      />
      {matches.length > 0 && (
        <div className="absolute left-0 right-0 top-11 z-40 rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
          {matches.map((m) => (
            <button
              key={m.seatNo}
              type="button"
              onClick={() => {
                onSelectStudent(m.seatNo);
                setQuery('');
              }}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <span className="font-medium text-slate-900 dark:text-slate-100">{m.name}</span>
              <span className="ml-2 shrink-0 font-mono text-slate-500">
                {m.seatNo} · {m.result}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
