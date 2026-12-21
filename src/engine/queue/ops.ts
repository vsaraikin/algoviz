import { access } from './cache';
import type { Item, Outcome, QueueState } from './types';

/**
 * Shared-memory operations the queue programs are built from. Each one changes
 * the draft and keeps the bookkeeping (cache lines, lost items) in one place.
 */
export type Index = 'head' | 'tail';

const LINE = { head: 0, tail: 1 } as const;

function touchIndex(s: QueueState, t: number, index: Index, mode: 'read' | 'write') {
  access(s.packed, 0, t, mode);
  access(s.padded, LINE[index], t, mode);
}

const versionKey = (index: Index) => (index === 'head' ? 'headVersion' : 'tailVersion');

export function loadIndex(s: QueueState, t: number, index: Index): number {
  touchIndex(s, t, index, 'read');
  return s[index];
}

/** Loads an index into the thread's private pos. */
export function loadPos(s: QueueState, t: number, index: Index): number {
  const value = loadIndex(s, t, index);
  s.threads[t].pos = value;
  s.threads[t].posVersion = s[versionKey(index)];
  return value;
}

export function storeIndex(s: QueueState, t: number, index: Index, value: number) {
  touchIndex(s, t, index, 'write');
  s[index] = value;
  s[versionKey(index)]++;
}

export type CasResult = { ok: true; aba: boolean } | { ok: false; actual: number };

export function casIndex(s: QueueState, t: number, index: Index, next: number): CasResult {
  touchIndex(s, t, index, 'write');
  const me = s.threads[t];
  if (s[index] !== me.pos) {
    me.pos = s[index];
    me.posVersion = s[versionKey(index)];
    return { ok: false, actual: s[index] };
  }
  const aba = me.posVersion !== s[versionKey(index)];
  s[index] = next;
  s[versionKey(index)]++;
  return { ok: true, aba };
}

export const posOf = (s: QueueState, t: number): number => {
  const { pos } = s.threads[t];
  if (pos === null) throw new Error(`Thread ${t} uses pos before loading it`);
  return pos;
};

export const nextItem = (s: QueueState, t: number): Item => ({
  by: t,
  n: s.threads[t].completed + 1,
});

export const itemName = (i: Item) => `item ${i.n} from P${i.by + 1}`;

/** Writes the thread's item. Overwriting something nobody has read loses it. */
export function writeCell(s: QueueState, t: number, cell: number, name: string) {
  const c = s.cells[cell];
  if (c.mark === 'fresh' && c.value) {
    s.violations.push({
      kind: 'lost',
      cell,
      item: c.value,
      text: `${name} writes over ${itemName(c.value)}, and nobody has read it yet. That item is gone for good.`,
    });
  }
  c.value = nextItem(s, t);
  c.mark = 'fresh';
}

/** Copies a cell out. Reading an unwritten or already read cell is a bug. */
export function readCell(s: QueueState, t: number, cell: number, name: string) {
  const c = s.cells[cell];
  if (c.mark === 'empty') {
    s.violations.push({
      kind: 'garbage',
      cell,
      item: null,
      text: `${name} reads cell ${cell}, but nobody has written it yet. It returns garbage.`,
    });
  } else if (c.mark === 'taken' && c.value) {
    s.violations.push({
      kind: 'duplicate',
      cell,
      item: c.value,
      text: `${name} reads ${itemName(c.value)}, which was already taken. The same item comes out twice.`,
    });
  }
  s.threads[t].held = c.value;
  s.delivered.push({ item: c.value, by: t });
  if (c.mark === 'fresh') c.mark = 'taken';
}

/** Ends a successful push or pop and gets the thread ready for the next one. */
export function complete(s: QueueState, t: number) {
  const me = s.threads[t];
  me.completed++;
  me.pos = null;
  me.posVersion = 0;
  me.held = null;
}

/** Ends an attempt that found the queue full or empty. */
export function giveUp(s: QueueState, t: number) {
  s.threads[t].pos = null;
  s.threads[t].posVersion = 0;
}

export const outcome = (
  kind: Outcome['kind'],
  goto: number,
  touched: Outcome['touched'],
  note: string,
  lines?: number[],
): Outcome => ({ kind, goto, touched, note, lines });
