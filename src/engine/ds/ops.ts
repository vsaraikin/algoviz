/**
 * Helpers shared by the pages that run a list of operations (data structures and
 * trading). An operation list goes into the address as `put.1.10_get.1`: fields
 * are joined by dots and operations by underscores, both of which a URL keeps as is.
 */

export const MAX_OPS = 40;

export function splitOps(text: string | null): string[][] {
  if (!text) return [];
  return text
    .split('_')
    .filter(Boolean)
    .map((op) => op.split('.'));
}

export const joinOps = (ops: readonly (readonly (string | number)[])[]) =>
  ops.map((op) => op.join('.')).join('_');

/** A whole number in [min, max], or null. */
export function int(text: string | undefined, min: number, max: number): number | null {
  if (text === undefined || !/^\d+$/.test(text)) return null;
  const n = Number(text);
  return n >= min && n <= max ? n : null;
}

/** Zero-based index of the only line of `code` that contains `snippet`. */
export function lineOf(code: readonly string[], snippet: string): number {
  const found = code.flatMap((line, i) => (line.includes(snippet) ? [i] : []));
  if (found.length !== 1) throw new Error(`"${snippet}" is on ${found.length} lines`);
  return found[0];
}

/** Every step of an operation run knows which operation it belongs to; -1 is the start. */
export interface OpStep {
  op: number;
}

export interface OpRun<S extends OpStep> {
  steps: S[];
  /** What each operation returned, as the page shows it. */
  results: string[];
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
