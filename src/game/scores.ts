// The local high score table: the ten best runs on this device.

export interface ScoreEntry {
  name: string;
  score: number;
  wave: number;
  /** When the run ended, as an ISO date string. */
  date: string;
}

export const TABLE_SIZE = 10;
export const NAME_MAX = 12;

/** Trims a name to something tidy, or "Pilot" if nothing is left. */
export function cleanName(name: string): string {
  const printable = Array.from(name)
    .filter((c) => c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127)
    .join('');
  const tidy = printable.replace(/\s+/g, ' ').trim();
  return Array.from(tidy).slice(0, NAME_MAX).join('').trim() || 'Pilot';
}

/** Highest score first; on a tie, the run that got there first stays above. */
export function sortScores(table: ScoreEntry[]): ScoreEntry[] {
  return [...table].sort((a, b) => b.score - a.score || a.date.localeCompare(b.date));
}

/** Whether a score would make the table. Zero never does. */
export function qualifies(table: ScoreEntry[], score: number): boolean {
  if (score <= 0) return false;
  if (table.length < TABLE_SIZE) return true;
  return score > sortScores(table)[TABLE_SIZE - 1].score;
}

/** Adds a run and returns the new table and the row it landed on (or -1). */
export function addScore(table: ScoreEntry[], entry: ScoreEntry): { table: ScoreEntry[]; rank: number } {
  const clean = { ...entry, name: cleanName(entry.name) };
  const next = sortScores([...table, clean]).slice(0, TABLE_SIZE);
  return { table: next, rank: next.indexOf(clean) };
}

/** Reads a stored table, dropping anything that isn't a proper entry. */
export function parseScores(raw: string | null): ScoreEntry[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    const rows = data.filter(
      (r): r is ScoreEntry =>
        typeof r === 'object' &&
        r !== null &&
        typeof r.name === 'string' &&
        Number.isFinite(r.score) &&
        r.score > 0 &&
        Number.isFinite(r.wave) &&
        typeof r.date === 'string',
    );
    return sortScores(rows.map((r) => ({ name: cleanName(r.name), score: Math.floor(r.score), wave: Math.floor(r.wave), date: r.date }))).slice(0, TABLE_SIZE);
  } catch {
    return [];
  }
}
