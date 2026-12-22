import { mulberry32 } from '@/lib/random';
import { int, joinOps, lineOf, MAX_OPS, splitOps, type OpRun, type OpStep } from './ops';

export const HASH_MAP_CODE = [
  'constexpr uint32_t EMPTY = UINT32_MAX;',
  'struct Slot { uint32_t key = EMPTY; int32_t val = 0; };  // 8 bytes',
  '',
  'class FlatMap {',
  '  std::vector<Slot> slots_ = std::vector<Slot>(8);',
  '  size_t mask_ = 7, size_ = 0;  // capacity is a power of two',
  '',
  '  size_t home(uint32_t key) const {',
  '    return ((key * 2654435769u) >> 16) & mask_;  // no modulo',
  '  }',
  '',
  ' public:',
  '  void insert(uint32_t key, int32_t val) {',
  '    for (size_t i = home(key);; i = (i + 1) & mask_) {',
  '      Slot& s = slots_[i];',
  '      if (s.key == key) { s.val = val; return; }',
  '      if (s.key == EMPTY) {',
  '        if ((size_ + 1) * 4 > slots_.size() * 3) {  // over 3/4',
  '          grow();',
  '          return insert(key, val);',
  '        }',
  '        s = {key, val};',
  '        ++size_;',
  '        return;',
  '      }',
  '    }',
  '  }',
  '',
  '  const int32_t* find(uint32_t key) const {',
  '    for (size_t i = home(key);; i = (i + 1) & mask_) {',
  '      const Slot& s = slots_[i];',
  '      if (s.key == key) return &s.val;',
  '      if (s.key == EMPTY) return nullptr;',
  '    }',
  '  }',
  '',
  '  bool erase(uint32_t key) {',
  '    size_t i = home(key);',
  '    while (slots_[i].key != key) {',
  '      if (slots_[i].key == EMPTY) return false;',
  '      i = (i + 1) & mask_;',
  '    }',
  '    // slot i is a gap now: pull later entries back into it',
  '    size_t j = (i + 1) & mask_;',
  '    for (; slots_[j].key != EMPTY; j = (j + 1) & mask_) {',
  '      size_t dist = (j - home(slots_[j].key)) & mask_;',
  '      if (dist >= ((j - i) & mask_)) {  // home is not after the gap',
  '        slots_[i] = slots_[j];',
  '        i = j;',
  '      }',
  '    }',
  '    slots_[i].key = EMPTY;  // no tombstone',
  '    --size_;',
  '    return true;',
  '  }',
  '',
  '  void grow() {',
  '    std::vector<Slot> old = std::move(slots_);',
  '    slots_.assign(old.size() * 2, Slot{});',
  '    mask_ = slots_.size() - 1;',
  '    size_ = 0;',
  '    for (const Slot& s : old)',
  '      if (s.key != EMPTY) insert(s.key, s.val);',
  '  }',
  '};',
] as const;

const at = (snippet: string) => lineOf(HASH_MAP_CODE, snippet);
const span = (from: string, count: number) => Array.from({ length: count }, (_, i) => at(from) + i);
const HOME = span('size_t home(', 3);
const INSERT = at('void insert(');
const INS_LOOP = INSERT + 1;
const INS_SAME = at('if (s.key == key) { s.val');
const INS_EMPTY = INS_SAME + 1;
const INS_GROW = span('if ((size_ + 1)', 3);
const INS_PUT = span('s = {key, val};', 3);
const FIND = at('const int32_t* find(');
const FIND_LOOP = FIND + 1;
const FIND_SAME = at('if (s.key == key) return');
const FIND_EMPTY = at('return nullptr');
const ERASE = at('bool erase(');
const ERASE_HOME = ERASE + 1;
const ERASE_WHILE = ERASE + 2;
const ERASE_EMPTY = ERASE + 3;
const ERASE_NEXT = ERASE + 4;
const SHIFT_START = span('// slot i is a gap', 3);
const SHIFT_LOOP = at('for (; slots_[j].key');
const SHIFT_TEST = span('size_t dist =', 2);
const SHIFT_MOVE = span('slots_[i] = slots_[j];', 2);
const SHIFT_DONE = span('slots_[i].key = EMPTY;', 3);
const GROW = span('void grow()', 7);

export const HASH_START_CAPACITY = 8;
export const HASH_MAX_KEY = 999;
export const HASH_MAX_VALUE = 999;
/** Slots per 64-byte cache line: a slot is 8 bytes. */
export const SLOTS_PER_LINE = 8;

/** The upper half of key × 2654435769 in 32 bits: Fibonacci hashing. */
export const hashOf = (key: number) => Math.imul(key, 2654435769) >>> 16;
export const homeOf = (key: number, capacity: number) => hashOf(key) & (capacity - 1);

export type HashOp =
  | { type: 'insert'; key: number; value: number }
  | { type: 'find'; key: number }
  | { type: 'erase'; key: number };

export interface Slot {
  key: number;
  val: number;
}

export type HashKind =
  | 'init'
  | 'probe'
  | 'placed'
  | 'updated'
  | 'grow'
  | 'found'
  | 'absent'
  | 'gap'
  | 'stay'
  | 'shift'
  | 'cleared';

export interface HashStep extends OpStep {
  kind: HashKind;
  lines: number[];
  note: string;
  slots: (Slot | null)[];
  size: number;
  /** Slots looked at in this operation, in order. */
  probes: number[];
  current: number | null;
  /** The home slot of the key this step is about. */
  home: number | null;
  /** During erase: the slot that is free but must not stop a search yet. */
  gap: number | null;
}

export const hashOpLabel = (op: HashOp) =>
  op.type === 'insert' ? `insert(${op.key}, ${op.value})` : `${op.type}(${op.key})`;

/** How far a key sits from its home slot, going forward and wrapping around. */
export const probeDistance = (key: number, slot: number, capacity: number) =>
  (slot - homeOf(key, capacity)) & (capacity - 1);

export function runHashMap(ops: readonly HashOp[]): OpRun<HashStep> {
  const steps: HashStep[] = [];
  const results: string[] = [];
  let slots: (Slot | null)[] = Array(HASH_START_CAPACITY).fill(null);
  let size = 0;
  let op = -1;
  let probes: number[] = [];
  let home: number | null = null;

  const cap = () => slots.length;
  const mask = () => slots.length - 1;
  const record = (
    kind: HashKind,
    lines: number[],
    note: string,
    current: number | null = null,
    gap: number | null = null,
  ) =>
    steps.push({
      op,
      kind,
      lines,
      note,
      slots: slots.map((s) => s && { ...s }),
      size,
      probes: [...probes],
      current,
      home,
      gap,
    });

  /** The first words of a probe note: how the search got to slot i. */
  const intro = (o: HashOp, i: number) => {
    if (probes.length > 1) return '';
    const h = hashOf(o.key);
    return `${hashOpLabel(o)}: the hash is ${h}, and ${h} & ${mask()} = ${i}, so start at slot ${i}. `;
  };
  /** Where the next probe goes, and what that costs. */
  const onward = (i: number) => {
    const next = (i + 1) & mask();
    if (next === 0) return `Slot ${i} is the last one, so the mask wraps around to slot 0.`;
    if (next % SLOTS_PER_LINE === 0)
      return `Try slot ${next}. It starts the next 64-byte cache line, so this probe may wait for memory.`;
    return `Try slot ${next}, in the same 64-byte cache line, so it is already loaded.`;
  };
  const other = (s: Slot, i: number) =>
    `Slot ${i} holds ${s.key}${homeOf(s.key, cap()) === i ? '' : ` (home ${homeOf(s.key, cap())})`}, not the key we want.`;

  record(
    'init',
    [at('std::vector<Slot> slots_'), at('size_t mask_')],
    `An empty map: ${HASH_START_CAPACITY} slots in one flat array, no pointers. The capacity is a power of two, so slot = hash & ${HASH_START_CAPACITY - 1} replaces the slow hash % ${HASH_START_CAPACITY}.`,
  );

  const insert = (o: Extract<HashOp, { type: 'insert' }>): void => {
    probes = [];
    home = homeOf(o.key, cap());
    for (let i = home; ; i = (i + 1) & mask()) {
      probes.push(i);
      const s = slots[i];
      const lines = [INSERT, INS_LOOP, ...(probes.length === 1 ? HOME : [])];
      if (s && s.key === o.key) {
        const old = s.val;
        s.val = o.value;
        record(
          'updated',
          [...lines, INS_SAME],
          `${intro(o, i)}Slot ${i} already holds ${o.key}: ${old === o.value ? `its value stays ${old}` : `change its value from ${old} to ${o.value}`}. The size stays ${size}.`,
          i,
        );
        return;
      }
      if (!s) {
        if ((size + 1) * 4 > cap() * 3) {
          record(
            'probe',
            [...lines, INS_SAME, INS_EMPTY, INS_GROW[0]],
            `${intro(o, i)}Slot ${i} is empty, but entry number ${size + 1} would fill more than 3/4 of ${cap()} slots, and long runs of full slots make every search slow.`,
            i,
          );
          const old = slots;
          slots = Array(cap() * 2).fill(null);
          probes = [];
          home = null;
          const count = size;
          size = 0;
          for (const e of old) {
            if (!e) continue;
            let j = homeOf(e.key, cap());
            while (slots[j]) j = (j + 1) & mask();
            slots[j] = e;
            size++;
          }
          record(
            'grow',
            [INS_GROW[1], INS_GROW[2], ...GROW],
            `Double to ${cap()} slots and insert all ${count} entries again. The mask is now ${mask()}: one more bit of the hash counts, so some keys get a new home.`,
          );
          insert(o);
          return;
        }
        slots[i] = { key: o.key, val: o.value };
        size++;
        const d = probeDistance(o.key, i, cap());
        record(
          'placed',
          [...lines, INS_SAME, INS_EMPTY, INS_GROW[0], ...INS_PUT],
          `${intro(o, i)}Slot ${i} is empty: put ${o.key} there. ${d === 0 ? 'It sits in its home slot.' : `It sits ${d} ${d === 1 ? 'slot' : 'slots'} past its home.`} The map holds ${size} of ${cap()}.`,
          i,
        );
        return;
      }
      record(
        'probe',
        [...lines, INS_SAME, INS_EMPTY],
        `${intro(o, i)}${other(s, i)} ${onward(i)}`,
        i,
      );
    }
  };

  const find = (o: Extract<HashOp, { type: 'find' }>) => {
    probes = [];
    home = homeOf(o.key, cap());
    for (let i = home; ; i = (i + 1) & mask()) {
      probes.push(i);
      const s = slots[i];
      const lines = [FIND, FIND_LOOP, FIND_LOOP + 1, ...(probes.length === 1 ? HOME : [])];
      if (s && s.key === o.key) {
        record(
          'found',
          [...lines, FIND_SAME],
          `${intro(o, i)}Slot ${i} holds ${o.key}: return its value, ${s.val}. That took ${probes.length} ${probes.length === 1 ? 'probe' : 'probes'}${probes.length > 1 ? `, all next to each other in memory` : ''}.`,
          i,
        );
        results.push(String(s.val));
        return;
      }
      if (!s) {
        record(
          'absent',
          [...lines, FIND_SAME, FIND_EMPTY],
          `${intro(o, i)}Slot ${i} is empty, so ${o.key} is not in the map: insert would have put it here or earlier. Return nullptr.`,
          i,
        );
        results.push('null');
        return;
      }
      record(
        'probe',
        [...lines, FIND_SAME, FIND_EMPTY],
        `${intro(o, i)}${other(s, i)} ${onward(i)}`,
        i,
      );
    }
  };

  const erase = (o: Extract<HashOp, { type: 'erase' }>) => {
    probes = [];
    home = homeOf(o.key, cap());
    let i = home;
    for (;;) {
      probes.push(i);
      const s = slots[i];
      const lines = [
        ERASE,
        ...(probes.length === 1 ? [ERASE_HOME, ...HOME] : [ERASE_NEXT]),
        ERASE_WHILE,
      ];
      if (s && s.key === o.key) {
        slots[i] = null;
        record(
          'gap',
          [...lines, ...SHIFT_START],
          `${intro(o, i)}Slot ${i} holds ${o.key}. Take it out. The slot is a gap now, and a key further on may have passed through it to get to its place.`,
          i,
          i,
        );
        break;
      }
      if (!s) {
        record(
          'absent',
          [...lines, ERASE_EMPTY],
          `${intro(o, i)}Slot ${i} is empty, so ${o.key} is not in the map. Nothing to erase.`,
          i,
        );
        results.push('false');
        return;
      }
      record('probe', [...lines, ERASE_EMPTY], `${intro(o, i)}${other(s, i)} ${onward(i)}`, i);
      i = (i + 1) & mask();
    }

    home = null;
    for (let j = (i + 1) & mask(); ; j = (j + 1) & mask()) {
      const s = slots[j];
      if (!s) {
        size--;
        record(
          'cleared',
          [SHIFT_LOOP, ...SHIFT_DONE],
          `Slot ${j} is empty, so no key after the gap can depend on it. Slot ${i} becomes a plain empty slot: no tombstone is left behind, and searches stay short.`,
          j,
        );
        results.push('true');
        return;
      }
      const h = homeOf(s.key, cap());
      const dist = (j - h) & mask();
      const reach = (j - i) & mask();
      home = h;
      if (dist >= reach) {
        slots[i] = s;
        slots[j] = null;
        record(
          'shift',
          [SHIFT_LOOP, ...SHIFT_TEST, ...SHIFT_MOVE],
          `${s.key} in slot ${j} has home ${h}, which is not after the gap in slot ${i}. With the gap there, find(${s.key}) would stop too early. Move ${s.key} back into slot ${i}; slot ${j} is the gap now.`,
          i,
          j,
        );
        i = j;
      } else {
        record(
          'stay',
          [SHIFT_LOOP, ...SHIFT_TEST],
          h === j
            ? `${s.key} is in its home, slot ${j}, so it stays. A search for it never touches the gap.`
            : `${s.key} in slot ${j} has home ${h}, which is after the gap, so a search for it never touches the gap. It stays.`,
          j,
          i,
        );
      }
      home = null;
    }
  };

  for (const o of ops) {
    op++;
    if (o.type === 'insert') {
      insert(o);
      results.push('');
    } else if (o.type === 'find') find(o);
    else erase(o);
  }
  return { steps, results };
}

export const encodeHashOps = (ops: readonly HashOp[]) =>
  joinOps(ops.map((o) => (o.type === 'insert' ? [o.type, o.key, o.value] : [o.type, o.key])));

export function decodeHashOps(text: string | null): HashOp[] | null {
  const out: HashOp[] = [];
  for (const [type, k, v, ...rest] of splitOps(text)) {
    const key = int(k, 0, HASH_MAX_KEY);
    if (key === null || rest.length) return null;
    if (type === 'insert') {
      const value = int(v, 0, HASH_MAX_VALUE);
      if (value === null) return null;
      out.push({ type, key, value });
    } else if ((type === 'find' || type === 'erase') && v === undefined) out.push({ type, key });
    else return null;
  }
  return out.length <= MAX_OPS ? out : null;
}

export interface HashPreset {
  id: string;
  name: string;
  ops: HashOp[];
}

const ins = (key: number, value: number): HashOp => ({ type: 'insert', key, value });
const find = (key: number): HashOp => ({ type: 'find', key });
const erase = (key: number): HashOp => ({ type: 'erase', key });

export const HASH_PRESETS: HashPreset[] = [
  {
    id: 'probing',
    name: 'Collisions',
    // In 8 slots, 8, 9 and 23 have home 3; 6 has home 4; 1 and 16 have home 7.
    ops: [ins(8, 1), ins(9, 2), ins(6, 3), ins(23, 4), find(23), ins(1, 5), ins(16, 6), find(24)],
  },
  {
    id: 'erase',
    name: 'Erase without tombstones',
    // 2 has home 6, so it stays while the keys around it move back.
    ops: [ins(8, 1), ins(9, 2), ins(6, 3), ins(2, 4), ins(23, 5), erase(9), find(23), erase(40)],
  },
  {
    id: 'grow',
    name: 'Grow',
    ops: [
      ins(1, 10),
      ins(2, 20),
      ins(3, 30),
      ins(4, 40),
      ins(5, 50),
      ins(6, 60),
      ins(7, 70),
      find(7),
    ],
  },
];

export function randomHashOps(seed: number): HashOp[] {
  const rand = mulberry32(seed);
  const pick = (n: number) => Math.floor(rand() * n);
  const keys = Array.from({ length: 9 }, () => pick(60));
  const live: number[] = [];
  const ops: HashOp[] = [];
  const count = 12 + pick(5);
  for (let i = 0; i < count; i++) {
    const r = rand();
    if (i < 4 || r < 0.5 || live.length === 0) {
      const key = keys[pick(keys.length)];
      if (!live.includes(key)) live.push(key);
      ops.push(ins(key, 1 + pick(99)));
    } else if (r < 0.75) {
      ops.push(find(rand() < 0.7 ? live[pick(live.length)] : keys[pick(keys.length)]));
    } else {
      const key = live.splice(pick(live.length), 1)[0];
      ops.push(erase(key));
    }
  }
  return ops;
}
