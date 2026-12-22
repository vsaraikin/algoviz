import { mulberry32 } from '@/lib/random';
import { int, joinOps, lineOf, MAX_OPS, splitOps, type OpRun, type OpStep } from './ops';

export const LRU_CODE = [
  'class LRUCache:',
  '    def __init__(self, capacity):',
  '        self.cap = capacity',
  '        self.map = {}  # key -> node',
  '        self.head, self.tail = Node(), Node()  # empty ends',
  '        self.head.next, self.tail.prev = self.tail, self.head',
  '',
  '    def get(self, key):',
  '        if key not in self.map:',
  '            return -1',
  '        node = self.map[key]',
  '        self._move_to_front(node)',
  '        return node.val',
  '',
  '    def put(self, key, value):',
  '        if key in self.map:',
  '            node = self.map[key]',
  '            node.val = value',
  '            self._move_to_front(node)',
  '            return',
  '        if len(self.map) == self.cap:',
  '            lru = self.tail.prev',
  '            self._unlink(lru)',
  '            del self.map[lru.key]',
  '        node = Node(key, value)',
  '        self.map[key] = node',
  '        self._push_front(node)',
  '',
  '    def _move_to_front(self, node):',
  '        self._unlink(node)',
  '        self._push_front(node)',
  '',
  '    def _unlink(self, node):',
  '        node.prev.next = node.next',
  '        node.next.prev = node.prev',
  '',
  '    def _push_front(self, node):',
  '        node.prev, node.next = self.head, self.head.next',
  '        self.head.next.prev = node',
  '        self.head.next = node',
] as const;

const at = (snippet: string) => lineOf(LRU_CODE, snippet);
const range = (from: string, count: number) =>
  Array.from({ length: count }, (_, i) => at(from) + i);
const INIT = range('def __init__', 5);
const GET = at('def get');
const MISS = [GET, at('if key not in'), at('return -1')];
const FOUND = [GET, GET + 1, GET + 3];
const UNLINK = range('def _unlink', 3);
const PUSH = range('def _push_front', 4);
const MOVE = [...range('def _move_to_front', 3), ...UNLINK, ...PUSH];
const PUT = at('def put');
const IS_KEY = at('if key in self.map');
const CHECK_FULL = at('if len(self.map)');
const CREATE = [CHECK_FULL + 4, CHECK_FULL + 5, CHECK_FULL + 6];

export const LRU_MAX_CAPACITY = 6;
export const LRU_MAX_KEY = 99;
export const LRU_MAX_VALUE = 999;

export type LruOp = { type: 'put'; key: number; value: number } | { type: 'get'; key: number };

export interface LruNode {
  key: number;
  val: number;
}

export type LruKind =
  'init' | 'miss' | 'found' | 'move' | 'update' | 'room' | 'full' | 'evict' | 'insert';

export interface LruStep extends OpStep {
  kind: LruKind;
  lines: number[];
  note: string;
  /** Nodes from head to tail: the most recently used first. */
  list: LruNode[];
  /** The key the map is asked about in this step, present or not. */
  lookup: number | null;
  /** The node this operation works on. */
  touched: number | null;
  /** The least recently used node that is being thrown out. */
  victim: number | null;
}

export const lruOpLabel = (op: LruOp) =>
  op.type === 'put' ? `put(${op.key}, ${op.value})` : `get(${op.key})`;

export function runLru(capacity: number, ops: readonly LruOp[]): OpRun<LruStep> {
  const steps: LruStep[] = [];
  const results: string[] = [];
  let list: LruNode[] = [];
  let op = -1;

  const record = (
    kind: LruKind,
    lines: number[],
    note: string,
    marks: Partial<Pick<LruStep, 'lookup' | 'touched' | 'victim'>> = {},
  ) =>
    steps.push({
      op,
      kind,
      lines,
      note,
      list: list.map((n) => ({ ...n })),
      lookup: marks.lookup ?? null,
      touched: marks.touched ?? null,
      victim: marks.victim ?? null,
    });

  const moveToFront = (key: number) => {
    const i = list.findIndex((n) => n.key === key);
    list = [list[i], ...list.slice(0, i), ...list.slice(i + 1)];
    return i;
  };

  record(
    'init',
    INIT,
    `An empty cache with room for ${capacity}. The map finds a node by its key in one step. The list keeps the order of use: newest next to head, oldest next to tail.`,
  );

  for (const o of ops) {
    op++;
    const { key } = o;
    const node = list.find((n) => n.key === key);
    if (o.type === 'get') {
      if (!node) {
        record(
          'miss',
          MISS,
          `get(${key}): ${key} is not in the map, so return -1. The list does not change.`,
          {
            lookup: key,
          },
        );
        results.push('-1');
        continue;
      }
      record(
        'found',
        FOUND,
        `get(${key}): the map points straight at the node of ${key}, so there is no walk along the list.`,
        { lookup: key, touched: key },
      );
      const was = moveToFront(key);
      record(
        'move',
        [GET + 4, GET + 5, ...MOVE],
        was === 0
          ? `${key} is already the newest, right after head, so moving it changes nothing. Return ${node.val}.`
          : `Unlink ${key} and put it right after head: it is now the most recently used. Return ${node.val}.`,
        { touched: key },
      );
      results.push(String(node.val));
      continue;
    }

    const { value } = o;
    if (node) {
      const old = node.val;
      node.val = value;
      record(
        'update',
        [PUT, IS_KEY, IS_KEY + 1, IS_KEY + 2],
        old === value
          ? `put(${key}, ${value}): ${key} is already in the map, and its value is already ${value}.`
          : `put(${key}, ${value}): ${key} is already in the map. Change its value from ${old} to ${value}.`,
        { lookup: key, touched: key },
      );
      const was = moveToFront(key);
      record(
        'move',
        [IS_KEY + 3, IS_KEY + 4, ...MOVE],
        was === 0
          ? `${key} is already the newest, so the order stays. A write counts as a use too.`
          : `Move ${key} to the front: a write counts as a use, so ${key} is now the newest.`,
        { touched: key },
      );
      results.push('');
      continue;
    }

    if (list.length < capacity) {
      list = [{ key, val: value }, ...list];
      record(
        'room',
        [PUT, IS_KEY, CHECK_FULL, ...CREATE, ...PUSH],
        `put(${key}, ${value}): ${key} is new, and the cache holds ${list.length - 1} of ${capacity}, so there is room. Make a node, add it to the map, and put it after head.`,
        { lookup: key, touched: key },
      );
      results.push('');
      continue;
    }

    const lru = list[list.length - 1];
    record(
      'full',
      [PUT, IS_KEY, CHECK_FULL, CHECK_FULL + 1],
      capacity === 1
        ? `put(${key}, ${value}): ${key} is new, but the cache is full. Its only key, ${lru.key}, is the one before tail, so it has to go.`
        : `put(${key}, ${value}): ${key} is new, but the cache is full (${capacity} of ${capacity}). The least recently used key is ${lru.key}, the node just before tail.`,
      { lookup: key, victim: lru.key },
    );
    list = list.slice(0, -1);
    record(
      'evict',
      [CHECK_FULL + 2, CHECK_FULL + 3, ...UNLINK],
      `Unlink ${lru.key} and delete it from the map. A later get(${lru.key}) returns -1.`,
      { victim: lru.key },
    );
    list = [{ key, val: value }, ...list];
    record(
      'insert',
      [...CREATE, ...PUSH],
      `Make a node for ${key}, add it to the map, and put it after head.`,
      { touched: key },
    );
    results.push('');
  }
  return { steps, results };
}

// The address form: c=2&ops=put.1.1_get.1

export function encodeLruOps(ops: readonly LruOp[]): string {
  return joinOps(ops.map((o) => (o.type === 'put' ? ['put', o.key, o.value] : ['get', o.key])));
}

export function decodeLruOps(text: string | null): LruOp[] | null {
  const out: LruOp[] = [];
  for (const [type, k, v, ...rest] of splitOps(text)) {
    const key = int(k, 0, LRU_MAX_KEY);
    if (key === null || rest.length) return null;
    if (type === 'get' && v === undefined) out.push({ type, key });
    else if (type === 'put') {
      const value = int(v, 0, LRU_MAX_VALUE);
      if (value === null) return null;
      out.push({ type, key, value });
    } else return null;
  }
  return out.length <= MAX_OPS ? out : null;
}

export interface LruPreset {
  id: string;
  name: string;
  capacity: number;
  ops: LruOp[];
}

const put = (key: number, value: number): LruOp => ({ type: 'put', key, value });
const get = (key: number): LruOp => ({ type: 'get', key });

export const LRU_PRESETS: LruPreset[] = [
  {
    id: 'leetcode',
    name: 'LeetCode example',
    capacity: 2,
    ops: [put(1, 1), put(2, 2), get(1), put(3, 3), get(2), put(4, 4), get(1), get(3), get(4)],
  },
  {
    id: 'saved',
    name: 'A get saves a key',
    capacity: 3,
    ops: [put(1, 10), put(2, 20), put(3, 30), get(1), put(4, 40), get(2), get(1)],
  },
  {
    id: 'update',
    name: 'Overwrite',
    capacity: 3,
    ops: [put(5, 50), put(6, 60), put(7, 70), put(5, 55), put(8, 80), get(6), get(5)],
  },
];

export function randomLruOps(seed: number): { capacity: number; ops: LruOp[] } {
  const rand = mulberry32(seed);
  const pick = (n: number) => Math.floor(rand() * n);
  const capacity = 2 + pick(3);
  const keys = capacity + 2;
  const ops: LruOp[] = [];
  const count = 10 + pick(5);
  for (let i = 0; i < count; i++) {
    const key = 1 + pick(keys);
    ops.push(rand() < 0.55 || i < 2 ? put(key, key * 10 + pick(10)) : get(key));
  }
  return { capacity, ops };
}
