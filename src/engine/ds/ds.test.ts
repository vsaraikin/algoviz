import { describe, expect, it } from 'vitest';
import { mulberry32 } from '@/lib/random';
import {
  decodeHashOps,
  encodeHashOps,
  HASH_MAP_CODE,
  HASH_PRESETS,
  homeOf,
  randomHashOps,
  runHashMap,
  type HashOp,
  type HashStep,
} from './hashMap';
import {
  decodeLruOps,
  encodeLruOps,
  LRU_CODE,
  LRU_PRESETS,
  randomLruOps,
  runLru,
  type LruOp,
} from './lru';
import { lineOf, splitOps } from './ops';
import {
  decodeTrieOps,
  encodeTrieOps,
  randomTrieOps,
  runTrie,
  storedWords,
  TRIE_CODE,
  TRIE_PRESETS,
  type TrieOp,
} from './trie';

const linesExist = (code: readonly string[], steps: { lines: number[] }[]) => {
  for (const s of steps) {
    expect(s.lines.length).toBeGreaterThan(0);
    for (const l of s.lines) expect(code[l], `line ${l}`).toBeTruthy();
  }
};

describe('ops helpers', () => {
  it('splits and finds lines', () => {
    expect(splitOps('put.1.2_get.1')).toEqual([
      ['put', '1', '2'],
      ['get', '1'],
    ]);
    expect(splitOps('')).toEqual([]);
    expect(() => lineOf(LRU_CODE, 'self._move_to_front(node)')).toThrow();
  });
});

describe('LRU cache', () => {
  /** A Map remembers insertion order, so delete and set again makes a key the newest. */
  function reference(capacity: number, ops: LruOp[]) {
    const m = new Map<number, number>();
    const out: string[] = [];
    for (const o of ops) {
      if (o.type === 'get') {
        if (!m.has(o.key)) out.push('-1');
        else {
          const v = m.get(o.key)!;
          m.delete(o.key);
          m.set(o.key, v);
          out.push(String(v));
        }
      } else {
        m.delete(o.key);
        m.set(o.key, o.value);
        if (m.size > capacity) m.delete(m.keys().next().value!);
        out.push('');
      }
    }
    return { out, order: [...m.keys()].reverse() };
  }

  it('agrees with a Map-based cache on 300 random op lists', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rand = mulberry32(seed);
      const capacity = 1 + Math.floor(rand() * 6);
      const ops: LruOp[] = Array.from({ length: 30 }, () => {
        const key = Math.floor(rand() * 9);
        return rand() < 0.5
          ? { type: 'put', key, value: Math.floor(rand() * 999) }
          : { type: 'get', key };
      });
      const { steps, results } = runLru(capacity, ops);
      const truth = reference(capacity, ops);
      expect(results).toEqual(truth.out);
      expect(steps.at(-1)!.list.map((n) => n.key)).toEqual(truth.order);
      for (const s of steps) expect(s.list.length).toBeLessThanOrEqual(capacity);
      linesExist(LRU_CODE, steps);
    }
  });

  it('gives the LeetCode answer', () => {
    const p = LRU_PRESETS[0];
    const { results } = runLru(p.capacity, p.ops);
    expect(results.filter(Boolean)).toEqual(['1', '-1', '-1', '3', '4']);
  });

  it('names the key it evicts, and says when a move changes nothing', () => {
    const { steps } = runLru(2, [
      { type: 'put', key: 1, value: 1 },
      { type: 'put', key: 2, value: 2 },
      { type: 'get', key: 2 },
      { type: 'put', key: 3, value: 3 },
    ]);
    const move = steps.find((s) => s.kind === 'move')!;
    expect(move.note).toContain('already the newest');
    const full = steps.find((s) => s.kind === 'full')!;
    expect(full.victim).toBe(1);
    expect(full.note).toContain('least recently used key is 1');
    expect(steps.find((s) => s.kind === 'evict')!.list.map((n) => n.key)).toEqual([2]);
  });

  it('works with room for one', () => {
    const { steps, results } = runLru(1, [
      { type: 'put', key: 1, value: 5 },
      { type: 'put', key: 2, value: 6 },
      { type: 'get', key: 1 },
    ]);
    expect(results).toEqual(['', '', '-1']);
    expect(steps.find((s) => s.kind === 'full')!.note).toContain('only key, 1');
  });

  it('keeps the op list in the address', () => {
    const { ops } = randomLruOps(7);
    expect(decodeLruOps(encodeLruOps(ops))).toEqual(ops);
    expect(decodeLruOps('')).toEqual([]);
    expect(decodeLruOps('put.1')).toBeNull();
    expect(decodeLruOps('get.1.2')).toBeNull();
    expect(decodeLruOps('pop.1')).toBeNull();
    expect(decodeLruOps('put.1000.1')).toBeNull();
  });
});

describe('Trie', () => {
  it('agrees with a set of words on 300 random op lists', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const ops = randomTrieOps(seed);
      const words = new Set<string>();
      const truth = ops.map((o) => {
        if (o.type === 'insert') {
          words.add(o.word);
          return '';
        }
        if (o.type === 'search') return String(words.has(o.word));
        return String([...words].some((w) => w.startsWith(o.word)));
      });
      const { steps, results } = runTrie(ops);
      expect(results).toEqual(truth);
      const last = steps.at(-1)!;
      expect(storedWords(last.nodes)).toEqual([...words].sort());
      const prefixes = new Set([...words].flatMap((w) => [...w].map((_, i) => w.slice(0, i + 1))));
      expect(last.nodes.length).toBe(prefixes.size + 1);
      linesExist(TRIE_CODE, steps);
    }
  });

  it('gives the LeetCode answer', () => {
    expect(runTrie(TRIE_PRESETS[0].ops).results.filter(Boolean)).toEqual([
      'true',
      'false',
      'true',
      'true',
    ]);
  });

  it('tells a prefix from a word, and a repeat from a new word', () => {
    const ops: TrieOp[] = [
      { type: 'insert', word: 'cart' },
      { type: 'search', word: 'car' },
      { type: 'insert', word: 'car' },
      { type: 'insert', word: 'car' },
      { type: 'search', word: 'cab' },
    ];
    const { steps } = runTrie(ops);
    expect(steps.find((s) => s.op === 1 && s.kind === 'prefix-only')!.note).toContain(
      'only the start',
    );
    const marks = steps.filter((s) => s.kind === 'mark').map((s) => s.note);
    expect(marks[1]).toContain('No new node was needed');
    expect(marks[2]).toContain('stored before');
    const missing = steps.find((s) => s.kind === 'missing')!;
    expect(missing.note).toContain(`"ca" has no edge for 'b'`);
    expect(missing.missing).toEqual({ from: 2, ch: 'b' });
  });

  it('keeps the op list in the address', () => {
    const ops = randomTrieOps(3);
    expect(decodeTrieOps(encodeTrieOps(ops))).toEqual(ops);
    expect(decodeTrieOps('insert.Apple')).toBeNull();
    expect(decodeTrieOps('insert.abcdefghij')).toBeNull();
    expect(decodeTrieOps('grow.abc')).toBeNull();
    expect(decodeTrieOps('prefix.ab')).toEqual([{ type: 'startsWith', word: 'ab' }]);
  });
});

describe('Open-addressing hash map', () => {
  /** Every key can be found from its home without passing an empty slot. */
  function reachable(s: HashStep) {
    const cap = s.slots.length;
    s.slots.forEach((slot, i) => {
      if (!slot) return;
      for (let j = homeOf(slot.key, cap); j !== i; j = (j + 1) & (cap - 1))
        expect(s.slots[j] !== null || s.gap === j, `key ${slot.key} cut off at ${j}`).toBe(true);
    });
  }

  function randomOps(seed: number): HashOp[] {
    const rand = mulberry32(seed);
    return Array.from({ length: 40 }, () => {
      const key = Math.floor(rand() * 40);
      const r = rand();
      return r < 0.45
        ? { type: 'insert', key, value: Math.floor(rand() * 999) }
        : r < 0.7
          ? { type: 'find', key }
          : { type: 'erase', key };
    });
  }

  it('agrees with a JS Map on 300 random op lists, and no key is ever cut off', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const ops = randomOps(seed);
      const m = new Map<number, number>();
      const truth = ops.map((o) => {
        if (o.type === 'insert') {
          m.set(o.key, o.value);
          return '';
        }
        if (o.type === 'find') return m.has(o.key) ? String(m.get(o.key)) : 'null';
        return String(m.delete(o.key));
      });
      const { steps, results } = runHashMap(ops);
      expect(results).toEqual(truth);
      for (const s of steps) {
        reachable(s);
        const cap = s.slots.length;
        expect(cap & (cap - 1)).toBe(0);
        expect(s.size * 4).toBeLessThanOrEqual(cap * 3);
        const keys = s.slots.filter((x) => x !== null).map((x) => x.key);
        expect(new Set(keys).size).toBe(keys.length);
      }
      const last = steps.at(-1)!;
      const contents = last.slots.filter((x) => x !== null).map((x) => [x.key, x.val]);
      expect(new Map(contents as [number, number][])).toEqual(m);
      expect(last.size).toBe(m.size);
      linesExist(HASH_MAP_CODE, steps);
    }
  });

  it('shows a shift, a key that stays, and no tombstone on the erase example', () => {
    const { steps } = runHashMap(HASH_PRESETS.find((p) => p.id === 'erase')!.ops);
    const kinds = steps.map((s) => s.kind);
    expect(kinds).toContain('shift');
    expect(kinds).toContain('stay');
    expect(kinds).toContain('cleared');
    expect(steps.find((s) => s.kind === 'stay')!.note).toContain('2 is in its home, slot 6');
  });

  it('wraps around, and grows at three quarters', () => {
    const probing = runHashMap(HASH_PRESETS.find((p) => p.id === 'probing')!.ops).steps;
    expect(probing.some((s) => s.note.includes('wraps around to slot 0'))).toBe(true);
    const grow = runHashMap(HASH_PRESETS.find((p) => p.id === 'grow')!.ops).steps;
    const at = grow.findIndex((s) => s.kind === 'grow');
    expect(grow[at - 1].slots.length).toBe(8);
    expect(grow[at - 1].size).toBe(6);
    expect(grow[at].slots.length).toBe(16);
    expect(grow.at(-1)!.kind).toBe('found');
  });

  it('only talks about a shared cache line when the next slot is in it', () => {
    const many: HashOp[] = Array.from({ length: 30 }, (_, i) => ({
      type: 'insert',
      key: i * 3,
      value: i,
    }));
    for (const s of runHashMap(many).steps) {
      const m = /Try slot (\d+), in the same/.exec(s.note);
      if (m) expect(Math.floor(Number(m[1]) / 8)).toBe(Math.floor(s.current! / 8));
    }
  });

  it('keeps the op list in the address', () => {
    const ops = randomHashOps(5);
    expect(decodeHashOps(encodeHashOps(ops))).toEqual(ops);
    expect(decodeHashOps('insert.5')).toBeNull();
    expect(decodeHashOps('find.5.5')).toBeNull();
    expect(decodeHashOps('erase.-1')).toBeNull();
  });
});
