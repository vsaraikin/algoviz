import { mulberry32 } from '@/lib/random';
import { joinOps, lineOf, MAX_OPS, splitOps, type OpRun, type OpStep } from './ops';

export const TRIE_CODE = [
  'class TrieNode:',
  '    def __init__(self):',
  '        self.children = {}  # letter -> TrieNode',
  '        self.end = False',
  '',
  'class Trie:',
  '    def __init__(self):',
  '        self.root = TrieNode()',
  '',
  '    def insert(self, word):',
  '        node = self.root',
  '        for ch in word:',
  '            if ch not in node.children:',
  '                node.children[ch] = TrieNode()',
  '            node = node.children[ch]',
  '        node.end = True',
  '',
  '    def search(self, word):',
  '        node = self._walk(word)',
  '        return node is not None and node.end',
  '',
  '    def startsWith(self, prefix):',
  '        return self._walk(prefix) is not None',
  '',
  '    def _walk(self, s):',
  '        node = self.root',
  '        for ch in s:',
  '            if ch not in node.children:',
  '                return None',
  '            node = node.children[ch]',
  '        return node',
] as const;

const at = (snippet: string) => lineOf(TRIE_CODE, snippet);
const INSERT = at('def insert');
const SEARCH = at('def search');
const STARTS = at('def startsWith');
const WALK = at('def _walk');
const SEARCH_RETURN = at('return node is not None');
const STARTS_RETURN = at('return self._walk(prefix)');

export const TRIE_MAX_WORD = 8;

export type TrieOpType = 'insert' | 'search' | 'startsWith';
export interface TrieOp {
  type: TrieOpType;
  word: string;
}

export interface TrieNode {
  id: number;
  ch: string;
  parent: number | null;
  end: boolean;
}

export type TrieKind =
  'init' | 'start' | 'follow' | 'create' | 'mark' | 'missing' | 'found' | 'prefix-only';

export interface TrieStep extends OpStep {
  kind: TrieKind;
  lines: number[];
  note: string;
  /** Every node, in the order they were made. The root is node 0. */
  nodes: TrieNode[];
  /** Nodes walked so far in this operation, root first. */
  path: number[];
  /** Nodes this insert has made so far. */
  created: number[];
  /** The letter that has no edge, and the node it is missing from. */
  missing: { from: number; ch: string } | null;
  /** How many letters of the word have been matched. */
  matched: number;
}

export const trieOpLabel = (op: TrieOp) => `${op.type}("${op.word}")`;

export function runTrie(ops: readonly TrieOp[]): OpRun<TrieStep> {
  const steps: TrieStep[] = [];
  const results: string[] = [];
  const nodes: TrieNode[] = [{ id: 0, ch: '', parent: null, end: false }];
  let op = -1;
  let path: number[] = [];
  let created: number[] = [];
  let matched = 0;

  const record = (
    kind: TrieKind,
    lines: number[],
    note: string,
    missing: TrieStep['missing'] = null,
  ) =>
    steps.push({
      op,
      kind,
      lines,
      note,
      nodes: nodes.map((n) => ({ ...n })),
      path: [...path],
      created: [...created],
      missing,
      matched,
    });
  const child = (from: number, ch: string) => nodes.find((n) => n.parent === from && n.ch === ch);

  record(
    'init',
    [at('self.root = TrieNode()')],
    'An empty trie: only the root. Each edge holds one letter, and a word is the path from the root to a node marked as an end.',
  );

  for (const o of ops) {
    op++;
    const { word } = o;
    path = [0];
    created = [];
    matched = 0;

    if (o.type === 'insert') {
      record('start', [INSERT, INSERT + 1], `insert("${word}"): start at the root.`);
      let node = 0;
      for (const ch of word) {
        const prefix = word.slice(0, matched + 1);
        const next = child(node, ch);
        if (next) {
          node = next.id;
          path.push(node);
          matched++;
          record(
            'follow',
            [INSERT + 2, INSERT + 5],
            `${matched === 1 ? 'The root' : `"${prefix.slice(0, -1)}"`} already has an edge for '${ch}', so a stored word starts with "${prefix}". Follow it, no new node.`,
          );
        } else {
          node = nodes.length;
          nodes.push({ id: node, ch, parent: path[path.length - 1], end: false });
          path.push(node);
          created.push(node);
          matched++;
          record(
            'create',
            [INSERT + 2, INSERT + 3, INSERT + 4, INSERT + 5],
            `No edge for '${ch}' here, so make a node for it and step into it. No stored word starts with "${prefix}" yet.`,
          );
        }
      }
      const was = nodes[node].end;
      nodes[node].end = true;
      record(
        'mark',
        [INSERT + 6],
        was
          ? `Mark this node as the end of a word. It already was, so "${word}" was stored before.`
          : created.length === 0
            ? `No new node was needed: "${word}" was a prefix of a stored word. Mark the node as an end, and now it is a word too.`
            : `Mark this node as the end of a word: "${word}" is now stored.`,
      );
      results.push('');
      continue;
    }

    const isSearch = o.type === 'search';
    const ret = isSearch ? SEARCH_RETURN : STARTS_RETURN;
    const call = isSearch ? [SEARCH, SEARCH + 1] : [STARTS, STARTS + 1];
    record(
      'start',
      [...call, WALK, WALK + 1],
      `${o.type}("${word}"): start at the root and follow the letters one by one.`,
    );
    let node = 0;
    let lost = false;
    for (const ch of word) {
      const next = child(node, ch);
      const before = word.slice(0, matched);
      if (!next) {
        record(
          'missing',
          [WALK + 2, WALK + 3, WALK + 4, ret],
          `${matched === 0 ? 'The root has' : `"${before}" has`} no edge for '${ch}', so no stored word starts with "${before}${ch}". ${o.type} returns false.`,
          { from: node, ch },
        );
        results.push('false');
        lost = true;
        break;
      }
      node = next.id;
      path.push(node);
      matched++;
      record(
        'follow',
        [WALK + 2, WALK + 5],
        `Follow '${ch}'. "${word.slice(0, matched)}" is on a path.`,
      );
    }
    if (lost) continue;
    if (!isSearch) {
      record(
        'found',
        [WALK + 6, ret],
        `The walk ends on a node, so at least one stored word starts with "${word}". startsWith returns true.`,
      );
      results.push('true');
    } else if (nodes[node].end) {
      record(
        'found',
        [WALK + 6, ret],
        `The walk ends on a node marked as an end, so "${word}" was inserted. search returns true.`,
      );
      results.push('true');
    } else {
      record(
        'prefix-only',
        [WALK + 6, ret],
        `The walk ends on a node, but it is not marked as an end: "${word}" is only the start of a longer stored word. search returns false.`,
      );
      results.push('false');
    }
  }
  return { steps, results };
}

/** The words stored at this step, in alphabetical order. */
export function storedWords(nodes: readonly TrieNode[]): string[] {
  const words: string[] = [];
  const spell = (id: number): string =>
    nodes[id].parent === null ? '' : spell(nodes[id].parent!) + nodes[id].ch;
  for (const n of nodes) if (n.end) words.push(spell(n.id));
  return words.sort();
}

const CODES: Record<TrieOpType, string> = {
  insert: 'insert',
  search: 'search',
  startsWith: 'prefix',
};

export const encodeTrieOps = (ops: readonly TrieOp[]) =>
  joinOps(ops.map((o) => [CODES[o.type], o.word]));

export function decodeTrieOps(text: string | null): TrieOp[] | null {
  const out: TrieOp[] = [];
  for (const [code, word, ...rest] of splitOps(text)) {
    const type = (Object.keys(CODES) as TrieOpType[]).find((t) => CODES[t] === code);
    if (!type || rest.length || !isTrieWord(word)) return null;
    out.push({ type, word });
  }
  return out.length <= MAX_OPS ? out : null;
}

export const isTrieWord = (word: string | undefined): word is string =>
  word !== undefined && new RegExp(`^[a-z]{1,${TRIE_MAX_WORD}}$`).test(word);

export interface TriePreset {
  id: string;
  name: string;
  ops: TrieOp[];
}

const ins = (word: string): TrieOp => ({ type: 'insert', word });
const find = (word: string): TrieOp => ({ type: 'search', word });
const starts = (word: string): TrieOp => ({ type: 'startsWith', word });

export const TRIE_PRESETS: TriePreset[] = [
  {
    id: 'leetcode',
    name: 'LeetCode example',
    ops: [ins('apple'), find('apple'), find('app'), starts('app'), ins('app'), find('app')],
  },
  {
    id: 'shared',
    name: 'Shared prefixes',
    ops: [ins('car'), ins('cart'), ins('care'), ins('cat'), starts('ca'), find('ca'), find('cab')],
  },
  {
    id: 'words',
    name: 'Few letters, many words',
    ops: [
      ins('to'),
      ins('tea'),
      ins('ted'),
      ins('ten'),
      ins('in'),
      ins('inn'),
      find('te'),
      starts('i'),
    ],
  },
];

const SYLLABLES = ['ca', 'r', 't', 'e', 'do', 'g', 'n', 'a', 'in', 's'];

export function randomTrieOps(seed: number): TrieOp[] {
  const rand = mulberry32(seed);
  const pick = <T>(items: readonly T[]) => items[Math.floor(rand() * items.length)];
  const words: string[] = [];
  const ops: TrieOp[] = [];
  const count = 9 + Math.floor(rand() * 4);
  for (let i = 0; i < count; i++) {
    const r = rand();
    if (i < 3 || r < 0.5 || words.length === 0) {
      let w = pick(SYLLABLES);
      while (w.length < 2 || (w.length < TRIE_MAX_WORD - 1 && rand() < 0.5)) w += pick(SYLLABLES);
      w = w.slice(0, TRIE_MAX_WORD);
      words.push(w);
      ops.push(ins(w));
    } else {
      const w = pick(words);
      const cut = w.slice(0, 1 + Math.floor(rand() * w.length));
      ops.push(r < 0.75 ? find(rand() < 0.5 ? w : cut) : starts(cut));
    }
  }
  return ops;
}
