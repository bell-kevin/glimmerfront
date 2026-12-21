import type { ScoreEntry } from '../game/scores.ts';

export function HighScoreTable({ table, highlight = -1 }: { table: ScoreEntry[]; highlight?: number }) {
  if (table.length === 0) {
    return <p className="text-slate-300">No scores yet. Yours could be the first.</p>;
  }
  return (
    <ol className="space-y-1">
      {table.map((row, i) => (
        <li
          key={`${row.date}-${i}`}
          className={`flex flex-wrap items-baseline gap-x-3 rounded-lg px-3 py-1.5 ${
            i === highlight ? 'bg-amber-300/20 text-amber-100 ring-1 ring-amber-300/60' : 'bg-white/5'
          }`}
        >
          <span className="w-6 shrink-0 text-right font-bold text-slate-400">{i + 1}</span>
          <span className="min-w-0 flex-1 truncate font-semibold">{row.name}</span>
          <span className="font-mono font-bold tabular-nums">{row.score.toLocaleString('en-US')}</span>
          <span className="w-full pl-9 text-sm text-slate-400 sm:w-auto sm:pl-0">wave {row.wave}</span>
        </li>
      ))}
    </ol>
  );
}
