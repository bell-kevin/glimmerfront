import { parseScores, type ScoreEntry } from '../game/scores.ts';
import { load, save } from './storage.ts';

const KEY = 'glimmerfront.scores';
const NAME_KEY = 'glimmerfront.lastName';

export function loadScores(): ScoreEntry[] {
  return parseScores(load(KEY));
}

export function saveScores(table: ScoreEntry[]): void {
  save(KEY, JSON.stringify(table));
}

export function loadLastName(): string {
  return load(NAME_KEY) ?? '';
}

export function saveLastName(name: string): void {
  save(NAME_KEY, name);
}
