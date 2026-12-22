import { arrow, edgesAlong, listNames, neighbors, ordinal, type Graph, type NodeId } from './types';

/** For one-way edges. Any edge back to an open node closes a loop. */
export const DFS_CODE_DIRECTED = [
  'def find_all(graph, start):',
  "    state = {v: 'new' for v in graph}",
  '    found, finished, back = [], [], []',
  '',
  '    def dfs(u):',
  "        state[u] = 'open'",
  '        found.append(u)',
  '        for v in graph[u]:',
  "            if state[v] == 'new':",
  '                dfs(v)',
  "            elif state[v] == 'open':",
  '                back.append((u, v))  # a loop',
  "        state[u] = 'done'",
  '        finished.append(u)',
  '',
  '    dfs(start)',
  '    return found, finished, back',
] as const;

/** For two-way edges. The edge to the parent is the one we came in by, so it is not a loop. */
export const DFS_CODE_UNDIRECTED = [
  'def find_all(graph, start):',
  "    state = {v: 'new' for v in graph}",
  '    found, finished, back = [], [], []',
  '',
  '    def dfs(u, parent=None):',
  "        state[u] = 'open'",
  '        found.append(u)',
  '        for v in graph[u]:',
  "            if state[v] == 'new':",
  '                dfs(v, u)',
  "            elif state[v] == 'open' and v != parent:",
  '                back.append((u, v))  # a loop',
  "        state[u] = 'done'",
  '        finished.append(u)',
  '',
  '    dfs(start)',
  '    return found, finished, back',
] as const;

export const dfsCode = (g: Graph) => (g.directed ? DFS_CODE_DIRECTED : DFS_CODE_UNDIRECTED);

export type DfsKind = 'init' | 'enter' | 'parent' | 'back' | 'seen' | 'finish' | 'done';
export type DfsState = 'new' | 'open' | 'done';

export interface DfsStep {
  kind: DfsKind;
  lines: number[];
  note: string;
  state: Record<NodeId, DfsState>;
  found: NodeId[];
  finished: NodeId[];
  /** The call stack, bottom first. The last one is running. */
  stack: NodeId[];
  /** Edges used to go into a new node. */
  tree: string[];
  /** Edges that lead back to an open node. Each one closes a loop. */
  back: string[];
  /** The same back edges as [from, to], in the direction DFS walked them. */
  backPairs: [NodeId, NodeId][];
  edge: string | null;
  /** The loop the back edge of this step closes. */
  loop: NodeId[] | null;
}

/** Depth-first search from `start`, recorded call by call. */
export function runDfs(g: Graph, start: NodeId): DfsStep[] {
  const steps: DfsStep[] = [];
  const state: Record<NodeId, DfsState> = {};
  for (const n of g.nodes) state[n.id] = 'new';
  const found: NodeId[] = [];
  const finished: NodeId[] = [];
  const stack: { u: NodeId; parent: NodeId | null; next: number }[] = [];
  const tree: string[] = [];
  const back: string[] = [];
  const backPairs: [NodeId, NodeId][] = [];
  const link = arrow(g);

  const record = (
    kind: DfsKind,
    lines: number[],
    note: string,
    extra: Partial<Pick<DfsStep, 'edge' | 'loop'>> = {},
  ) =>
    steps.push({
      kind,
      lines,
      note,
      state: { ...state },
      found: [...found],
      finished: [...finished],
      stack: stack.map((f) => f.u),
      tree: [...tree],
      back: [...back],
      backPairs: [...backPairs],
      edge: extra.edge ?? null,
      loop: extra.loop ?? null,
    });

  const enter = (u: NodeId, parent: NodeId | null) => {
    state[u] = 'open';
    found.push(u);
    stack.push({ u, parent, next: 0 });
  };

  record('init', [1, 2], `Every node starts as new. Call dfs(${start}).`);
  enter(start, null);
  record(
    'enter',
    [15, 4, 5, 6],
    `${start} is open and found 1st. Open means its call is still on the stack.`,
  );

  while (stack.length > 0) {
    const top = stack[stack.length - 1];
    const { u } = top;
    const out = neighbors(g, u);
    if (top.next === out.length) {
      stack.pop();
      state[u] = 'done';
      finished.push(u);
      const below = stack.at(-1)?.u;
      record(
        'finish',
        [12, 13],
        below
          ? `${u} has no more edges to try, so it is done, finished ${ordinal(finished.length)}. Back to ${below}.`
          : `${u} has no more edges to try, so it is done, finished ${ordinal(finished.length)}. The stack is empty.`,
      );
      continue;
    }
    const { to: v, edge } = out[top.next++];
    if (state[v] === 'new') {
      tree.push(edge);
      enter(v, u);
      record(
        'enter',
        [7, 8, 9, 4, 5, 6],
        `${v} is new, so go into it before trying ${u}'s other edges. ${v} is found ${ordinal(found.length)} and goes on top of the stack.`,
        { edge },
      );
    } else if (state[v] === 'open' && !g.directed && v === top.parent) {
      record(
        'parent',
        [7, 8, 10],
        `${v} is where ${u} came from. With two-way edges that is the edge we just used, not a loop.`,
        { edge },
      );
    } else if (state[v] === 'open') {
      back.push(edge);
      backPairs.push([u, v]);
      const names = stack.map((f) => f.u);
      const loop = [...names.slice(names.indexOf(v)), v];
      record(
        'back',
        [7, 8, 10, 11],
        `${v} is still open: it is on the stack under ${u}. So ${u} ${link} ${v} is a back edge, and it closes a loop: ${loop.join(` ${link} `)}.`,
        { edge, loop },
      );
    } else {
      record(
        'seen',
        [7, 8, 10],
        `${v} is already done. Everything reachable from ${v} has been visited, so there is nothing new there.`,
        { edge },
      );
    }
  }

  const missed = g.nodes.map((n) => n.id).filter((id) => state[id] === 'new');
  const parts = [
    `DFS found ${found.length} ${found.length === 1 ? 'node' : 'nodes'} from ${start}.`,
  ];
  if (back.length === 0) {
    parts.push(`No back edge, so nothing reachable from ${start} lies on a loop.`);
    if (g.directed && found.length > 1)
      parts.push(
        `Read the finish order backwards and you get a topological order: ${[...finished].reverse().join(', ')}.`,
      );
  } else {
    parts.push(
      back.length === 1
        ? 'It found 1 back edge, so there is a loop.'
        : `It found ${back.length} back edges, so there are loops.`,
    );
  }
  if (missed.length)
    parts.push(
      `${listNames(missed)} can't be reached from ${start}, so DFS never sees ${missed.length === 1 ? 'it' : 'them'}.`,
    );
  record('done', [16], parts.join(' '));
  return steps;
}

/** Edge ids around a loop given as nodes, first one repeated at the end. */
export const loopEdges = (g: Graph, loop: NodeId[]) => edgesAlong(g, loop);
