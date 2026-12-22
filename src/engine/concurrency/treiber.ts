import type { SimInstruction, SimOutcome, SimState, SimThreadState } from './sim';
import { lineOf, type ConcurrentAlgorithm, type ConcurrentVariant } from './variant';
import type { OpKind } from '@/engine/queue/types';

/** An item remembers who pushed it. `by` is -1 for the items there from the start. */
export interface StackItem {
  by: number;
  n: number;
}

export interface StackNode {
  /** Freed nodes keep their old bytes until a push reuses them. */
  value: StackItem | null;
  next: number | null;
  free: boolean;
}

export interface StackThread extends SimThreadState {
  /** The head the thread read, and the version head had then. */
  old: number | null;
  oldTag: number;
  /** What a pop read from old->next. */
  next: number | null;
  /** The node a push took from the free list. */
  node: number | null;
  pushes: number;
  /** Failed CAS attempts so far. */
  retries: number;
}

export interface StackViolation {
  text: string;
  /** The node or item the broken rule is about, for the picture. */
  node: number | null;
  item: StackItem | null;
}

export interface Popped {
  item: StackItem | null;
  by: number;
}

export interface StackState extends SimState {
  nodes: StackNode[];
  head: number | null;
  /** How many times head has changed. The tagged version keeps it next to the pointer. */
  version: number;
  /** Free nodes, the one freed first at the front. */
  free: number[];
  threads: StackThread[];
  popped: Popped[];
  violations: StackViolation[];
}

export type StackTouched = 'head' | number;

type Out = SimOutcome<OpKind, StackTouched> & { lead?: string };
type Instruction = SimInstruction<StackState, OpKind, StackTouched>;

const THREADS = [
  { name: 'T1', role: 'thread', side: 'left' },
  { name: 'T2', role: 'thread', side: 'right' },
] as const;
const name = (t: number) => THREADS[t].name;

/** Each thread pops twice, then pushes twice, and starts over. */
export const SCRIPT = ['pop', 'pop', 'push', 'push'] as const;
export const opOf = (completed: number) => SCRIPT[completed % SCRIPT.length];
/** Where pop and push start in a thread's instructions. */
export const POP_AT = 0;
export const PUSH_AT = 4;
const startOf = (completed: number) => (opOf(completed) === 'pop' ? POP_AT : PUSH_AT);

export const nodeName = (n: number | null) => (n === null ? 'null' : 'ABCDEFGH'[n]);
export const itemLabel = (i: StackItem) => (i.by < 0 ? `${i.n}` : `${name(i.by)}·${i.n}`);
export const itemName = (i: StackItem) =>
  i.by < 0 ? `item ${i.n}` : `item ${i.n} from ${name(i.by)}`;
const itemKey = (i: StackItem) => `${i.by}.${i.n}`;

const PLAIN_CODE = [
  'struct Node { int value; Node* next; };',
  'std::atomic<Node*> head;',
  ' ',
  'bool pop(int& out) {',
  '  Node* old = head.load(acquire);',
  '  for (;;) {',
  '    if (!old) return false;  // empty',
  '    Node* next = old->next;',
  '    if (head.compare_exchange_weak(',
  '            old, next, acquire, relaxed))',
  '      break;',
  '  }',
  '  out = old->value;',
  '  free_node(old);  // to the free list',
  '  return true;',
  '}',
  ' ',
  'void push(int v) {',
  '  Node* n = alloc_node();  // oldest free node',
  '  n->value = v;',
  '  Node* old = head.load(relaxed);',
  '  for (;;) {',
  '    n->next = old;',
  '    if (head.compare_exchange_weak(',
  '            old, n, release, relaxed))',
  '      return;',
  '  }',
  '}',
];

const TAGGED_CODE = [
  'struct Node { int value; Node* next; };',
  'struct Tagged { Node* ptr; uint64_t tag; };',
  'std::atomic<Tagged> head;  // needs a 16-byte CAS',
  ' ',
  'bool pop(int& out) {',
  '  Tagged old = head.load(acquire);',
  '  for (;;) {',
  '    if (!old.ptr) return false;  // empty',
  '    Tagged next{old.ptr->next, old.tag + 1};',
  '    if (head.compare_exchange_weak(',
  '            old, next, acquire, relaxed))',
  '      break;',
  '  }',
  '  out = old.ptr->value;',
  '  free_node(old.ptr);  // to the free list',
  '  return true;',
  '}',
  ' ',
  'void push(int v) {',
  '  Node* n = alloc_node();  // oldest free node',
  '  n->value = v;',
  '  Tagged old = head.load(relaxed);',
  '  for (;;) {',
  '    n->next = old.ptr;',
  '    if (head.compare_exchange_weak(',
  '        old, {n, old.tag + 1}, release, relaxed))',
  '      return;',
  '  }',
  '}',
];

/** Nodes the stack leads to, in order. Stops at a loop or at a freed node. */
export function walk(s: StackState): { nodes: number[]; loopsTo: number | null } {
  const nodes: number[] = [];
  for (let n = s.head; n !== null; n = s.nodes[n].next) {
    if (nodes.includes(n)) return { nodes, loopsTo: n };
    nodes.push(n);
    if (s.nodes[n].free) break;
  }
  return { nodes, loopsTo: null };
}

/** A popper between its successful CAS and freeing the node owns it. */
const ownsPopped = (t: StackThread) => t.pc === POP_AT + 3 && t.old !== null;

interface Problem {
  key: string;
  text: string;
  node: number | null;
  item: StackItem | null;
}

/** Every rule the stack must keep: no freed node in it, no loop, every item exactly once. */
function problems(s: StackState): Problem[] {
  const out: Problem[] = [];
  const { nodes, loopsTo } = walk(s);
  if (loopsTo !== null)
    out.push({
      key: `loop:${loopsTo}`,
      node: loopsTo,
      item: null,
      text: `The list now loops back to node ${nodeName(loopsTo)}, so it never ends.`,
    });
  const live = nodes.filter((n) => !s.nodes[n].free);
  const freed = nodes.find((n) => s.nodes[n].free);
  if (freed !== undefined)
    out.push({
      key: `free:${freed}`,
      node: freed,
      item: null,
      text: `The stack now leads to node ${nodeName(freed)}, which is in the free list. A push can hand ${nodeName(freed)} out while the stack still uses it: a use after free.`,
    });

  const where = new Map<string, { item: StackItem; stack: number; held: number; popped: number }>();
  const count = (item: StackItem | null, place: 'stack' | 'held' | 'popped') => {
    if (!item) return;
    const k = itemKey(item);
    const e = where.get(k) ?? { item, stack: 0, held: 0, popped: 0 };
    e[place]++;
    where.set(k, e);
  };
  for (const n of live) count(s.nodes[n].value, 'stack');
  for (const t of s.threads) if (ownsPopped(t)) count(s.nodes[t.old!].value, 'held');
  for (const p of s.popped) count(p.item, 'popped');

  const expected: StackItem[] = [1, 2, 3].map((n) => ({ by: -1, n }));
  s.threads.forEach((t, by) => {
    for (let n = 1; n <= t.pushes; n++) expected.push({ by, n });
  });
  for (const item of expected) {
    const e = where.get(itemKey(item));
    if (!e)
      out.push({
        key: `lost:${itemKey(item)}`,
        node: null,
        item,
        text: `${cap(itemName(item))} is lost: nobody popped it, but the stack no longer leads to it.`,
      });
    else if (e.stack + e.held + e.popped > 1)
      out.push({
        key: `dup:${itemKey(item)}`,
        node: null,
        item,
        text:
          e.popped > 1
            ? `${cap(itemName(item))} has been popped twice.`
            : `${cap(itemName(item))} is in two places at once: ${e.popped ? 'popped, and still in the stack' : 'in the stack, and taken by a pop'}.`,
      });
  }
  return out;
}

const cap = (text: string) => text[0].toUpperCase() + text.slice(1);

/** Runs an instruction and reports the first rule it breaks that was not broken before. */
const audited =
  (run: (s: StackState, t: number) => Out) =>
  (s: StackState, t: number): Out => {
    const before = new Set(problems(s).map((p) => p.key));
    const had = s.violations.length;
    const out = run(s, t);
    // The machine moves pc after this, but who owns a popped node depends on it now.
    s.threads[t].pc = out.goto;
    if (s.violations.length > had) return out;
    const fresh = problems(s).find((p) => !before.has(p.key));
    if (fresh)
      s.violations.push({
        node: fresh.node,
        item: fresh.item,
        text: out.lead ? `${out.lead} ${fresh.text}` : fresh.text,
      });
    return out;
  };

const outcome = (
  kind: OpKind,
  goto: number,
  touched: StackTouched,
  note: string,
  lines?: number[],
): Out => ({ kind, goto, touched, note, lines });

function programFor(tagged: boolean): { code: readonly string[]; instructions: Instruction[] } {
  const code = tagged ? TAGGED_CODE : PLAIN_CODE;
  const at = (text: string) => lineOf(code, text);
  const popCas = [at('old, next,') - 1, at('old, next,')];
  const pushCas = [at('release, relaxed))') - 1, at('release, relaxed))')];
  const headText = (s: StackState) =>
    tagged ? `${nodeName(s.head)}, tag ${s.version}` : nodeName(s.head);
  const oldText = (me: StackThread) =>
    tagged ? `${nodeName(me.old)}, tag ${me.oldTag}` : nodeName(me.old);
  const sameHead = (s: StackState, me: StackThread) =>
    s.head === me.old && (!tagged || s.version === me.oldTag);
  const readHead = (me: StackThread, s: StackState) => {
    me.old = s.head;
    me.oldTag = s.version;
  };

  const popLoad: Instruction = {
    label: 'Read head',
    lines: [at('head.load(acquire)')],
    run: audited((s, t) => {
      const me = s.threads[t];
      readHead(me, s);
      me.next = null;
      return outcome(
        'load',
        POP_AT + 1,
        'head',
        s.head === null
          ? `${name(t)} reads head = null.`
          : `${name(t)} reads head = ${headText(s)}. It plans to take node ${nodeName(s.head)}.`,
      );
    }),
  };

  const popNext: Instruction = {
    label: 'Read old->next',
    lines: [at('return false'), at(tagged ? 'Tagged next{' : 'Node* next = ')],
    run: audited((s, t) => {
      const me = s.threads[t];
      if (me.old === null) {
        me.oldTag = 0;
        return outcome(
          'blocked',
          POP_AT,
          'head',
          `head was null, so the stack looked empty. pop returns false, and ${name(t)} will try again.`,
          [at('return false')],
        );
      }
      const node = s.nodes[me.old];
      me.next = node.next;
      const stillTop = sameHead(s, me);
      return outcome(
        'read',
        POP_AT + 2,
        me.old,
        node.free
          ? `${name(t)} reads next = ${nodeName(me.next)} from node ${nodeName(me.old)}. Another thread has already freed ${nodeName(me.old)}, so this next is out of date.`
          : stillTop
            ? `${name(t)} reads next = ${nodeName(me.next)} from node ${nodeName(me.old)}. If the CAS works, ${nodeName(me.next)} becomes the new top.`
            : `${name(t)} reads next = ${nodeName(me.next)} from node ${nodeName(me.old)}. head has moved since, so the CAS should fail.`,
      );
    }),
  };

  const popCasStep: Instruction = {
    label: 'CAS head',
    lines: [...popCas, at('break;')],
    run: audited((s, t) => {
      const me = s.threads[t];
      if (!sameHead(s, me)) {
        const expected = oldText(me);
        readHead(me, s);
        me.retries++;
        return outcome(
          'cas-fail',
          POP_AT + 1,
          'head',
          `CAS fails: ${name(t)} expected head = ${expected}, but it is ${headText(s)} now. Try again with that.`,
          popCas,
        );
      }
      const changes = s.version - me.oldTag;
      const from = nodeName(s.head);
      const unchanged = s.nodes[s.head!].next === me.next;
      s.head = me.next;
      s.version++;
      const out = outcome(
        'cas',
        POP_AT + 3,
        'head',
        changes > 0
          ? `CAS succeeds: head is ${from} again, though it changed ${changes} times since ${name(t)} read it. ${unchanged ? `${from}.next is still ${nodeName(me.next)}, so this time no harm is done.` : `CAS can't tell.`}`
          : `CAS succeeds: head goes from ${from} to ${nodeName(s.head)}${tagged ? `, tag ${s.version}` : ''}. Node ${from} now belongs to ${name(t)}.`,
      );
      if (changes > 0)
        out.lead = `CAS succeeds because head is ${from} again, though it changed ${changes} times since ${name(t)} read it. This is the ABA problem.`;
      return out;
    }),
  };

  const popTake: Instruction = {
    label: 'Take the value, free the node',
    lines: [at('->value;'), at('free_node('), at('return true')],
    run: audited((s, t) => {
      const me = s.threads[t];
      const n = me.old!;
      const node = s.nodes[n];
      const item = node.value;
      s.popped.push({ item, by: t });
      const doubleFree = node.free;
      if (doubleFree)
        s.violations.push({
          node: n,
          item: null,
          text: `${name(t)} frees node ${nodeName(n)}, which is already free. After this double free, two pushes can get the same node.`,
        });
      else {
        node.free = true;
        s.free.push(n);
      }
      me.completed++;
      me.old = me.next = null;
      me.oldTag = 0;
      return outcome(
        'store',
        startOf(me.completed),
        n,
        `${name(t)} returns ${item ? itemName(item) : 'nothing'} and puts node ${nodeName(n)} on the free list. A later push may reuse it.`,
      );
    }),
  };

  const pushAlloc: Instruction = {
    label: 'Take a free node',
    lines: [at('alloc_node()'), at('n->value')],
    run: audited((s, t) => {
      const me = s.threads[t];
      if (s.free.length === 0)
        return outcome(
          'blocked',
          PUSH_AT,
          'head',
          `The free list is empty, so ${name(t)} has no node to push yet. It will try again.`,
          [at('alloc_node()')],
        );
      const n = s.free.shift()!;
      const item = { by: t, n: me.pushes + 1 };
      s.nodes[n].free = false;
      s.nodes[n].value = item;
      me.node = n;
      const stale = s.threads.findIndex(
        (o, i) => i !== t && o.old === n && o.pc > POP_AT && o.pc < POP_AT + 3,
      );
      return outcome(
        'write',
        PUSH_AT + 1,
        n,
        `${name(t)} takes node ${nodeName(n)}, the one freed longest ago, and writes ${itemName(item)} into it.${stale === -1 ? '' : ` ${name(stale)} still holds ${nodeName(n)} as its old head.`}`,
      );
    }),
  };

  const pushLoad: Instruction = {
    label: 'Read head',
    lines: [at('head.load(relaxed)')],
    run: audited((s, t) => {
      readHead(s.threads[t], s);
      return outcome(
        'load',
        PUSH_AT + 2,
        'head',
        `${name(t)} reads head = ${headText(s)}. Its node will point there.`,
      );
    }),
  };

  const pushCasStep: Instruction = {
    label: 'CAS head',
    lines: [at('n->next = old'), ...pushCas, at('return;')],
    run: audited((s, t) => {
      const me = s.threads[t];
      const n = me.node!;
      s.nodes[n].next = me.old;
      if (!sameHead(s, me)) {
        const expected = oldText(me);
        readHead(me, s);
        me.retries++;
        return outcome(
          'cas-fail',
          PUSH_AT + 2,
          'head',
          `CAS fails: ${name(t)} expected head = ${expected}, but it is ${headText(s)} now. Try again with that.`,
          [at('n->next = old'), ...pushCas],
        );
      }
      const changes = s.version - me.oldTag;
      s.head = n;
      s.version++;
      me.pushes++;
      me.completed++;
      me.node = me.old = null;
      me.oldTag = 0;
      return outcome(
        'cas',
        startOf(me.completed),
        'head',
        `CAS succeeds: head is node ${nodeName(n)}${tagged ? `, tag ${s.version}` : ''}, and it points to ${nodeName(s.nodes[n].next)}.${changes > 0 ? ` head changed and came back since ${name(t)} read it, which is harmless for a push.` : ''}`,
      );
    }),
  };

  return {
    code,
    instructions: [popLoad, popNext, popCasStep, popTake, pushAlloc, pushLoad, pushCasStep],
  };
}

const initial = (): StackState => ({
  nodes: [0, 1, 2].map((i) => ({
    value: { by: -1, n: i + 1 },
    next: i < 2 ? i + 1 : null,
    free: false,
  })),
  head: 0,
  version: 0,
  free: [],
  threads: THREADS.map(() => ({
    pc: 0,
    completed: 0,
    old: null,
    oldTag: 0,
    next: null,
    node: null,
    pushes: 0,
    retries: 0,
  })),
  popped: [],
  violations: [],
});

const clone = (s: StackState): StackState => ({
  ...s,
  nodes: s.nodes.map((n) => ({ ...n })),
  free: [...s.free],
  threads: s.threads.map((t) => ({ ...t })),
  popped: [...s.popped],
  violations: [...s.violations],
});

const keyFor = (tagged: boolean) => (s: StackState) => {
  const item = (i: StackItem | null) => (i ? itemKey(i) : '-');
  let k = `${s.head}${tagged ? `:${s.version}` : ''}|${s.free.join(',')}|`;
  for (const n of s.nodes) k += `${item(n.value)}>${n.next}${n.free ? 'f' : ''};`;
  for (const t of s.threads)
    k += `/${t.pc},${t.completed},${t.old}${tagged ? `:${t.oldTag}` : ''},${t.next},${t.node}`;
  k += `|${s.popped
    .map((p) => item(p.item))
    .sort()
    .join(',')}`;
  return k;
};

function build(tagged: boolean) {
  const program = programFor(tagged);
  return {
    threads: THREADS,
    code: program.code,
    initial,
    clone,
    key: keyFor(tagged),
    programOf: () => program,
    start:
      'The stack is A → B → C, holding 1, 2 and 3. Each thread pops twice, then pushes twice. Choose who goes first, or press Play.',
    quota: [6, 6],
  };
}

const variants: ConcurrentVariant<StackState, StackTouched>[] = [
  {
    ...build(true),
    id: 'tagged',
    name: 'Tagged pointer',
    correct: true,
    summary:
      'A lock-free stack: push and pop swing head with compare-and-swap. head carries a tag that grows on every change, so a CAS can tell a node that left and came back.',
  },
  {
    ...build(false),
    id: 'aba',
    name: 'Plain pointer (ABA)',
    correct: false,
    summary:
      'The same stack, with head as a bare pointer. Freed nodes are reused, so head can be A, then something else, then A again, and CAS cannot tell.',
    demo: [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
  },
];

export const TREIBER: ConcurrentAlgorithm<StackState, StackTouched> = {
  id: 'treiber-stack',
  name: 'Treiber stack',
  variants,
  opNames: {
    load: 'reads head',
    read: 'reads a node',
    write: 'takes a free node',
    cas: 'CAS succeeds',
    'cas-fail': 'CAS fails',
    store: 'frees a node',
    blocked: 'empty, tries again',
    bug: 'breaks the stack',
  },
  promise:
    'The stack never led to a freed node or looped, and every item was either in the stack or popped exactly once.',
};
