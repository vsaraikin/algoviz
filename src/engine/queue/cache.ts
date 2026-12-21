import type { CacheModel, LineState } from './types';

/**
 * A minimal MSI model of the lines that hold head and tail. It counts how often
 * a thread finds its copy gone and has to fetch the line again.
 */
export function newCache(lineCount: number, threads: number): CacheModel {
  return {
    lines: Array.from({ length: lineCount }, () => Array<LineState>(threads).fill('I')),
    misses: Array<number>(threads).fill(0),
  };
}

export const cloneCache = (c: CacheModel): CacheModel => ({
  lines: c.lines.map((l) => [...l]),
  misses: [...c.misses],
});

export function access(c: CacheModel, line: number, thread: number, mode: 'read' | 'write') {
  const row = c.lines[line];
  if (row[thread] === 'I') c.misses[thread]++;
  if (mode === 'write') {
    row.fill('I');
    row[thread] = 'M';
  } else if (row[thread] === 'I') {
    for (let i = 0; i < row.length; i++) if (row[i] === 'M') row[i] = 'S';
    row[thread] = 'S';
  }
}
