import { walkBack } from './bellmanFord';
import { arcs, arrow, edgesAlong, type Arc, type Graph, type NodeId } from './types';

export const BELLMAN_FORD_CODE = [
  'def bellman_ford(graph, edges, start):',
  '    dist = {v: inf for v in graph}',
  '    dist[start] = 0',
  '    prev = {}',
  '    for _ in range(len(graph) - 1):',
  '        changed = False',
  '        for u, v, w in edges:',
  '            if dist[u] + w < dist[v]:',
  '                dist[v] = dist[u] + w',
  '                prev[v] = u',
  '                changed = True',
  '        if not changed:',
  '            break',
  '    for u, v, w in edges:',
  '        if dist[u] + w < dist[v]:',
  '            prev[v] = u',
  '            for _ in range(len(graph)):',
  '                v = prev[v]  # land on the loop',
  '            loop, x = [v], prev[v]',
  '            while x != v:',
  '                loop.append(x)',
  '                x = prev[x]',
  '            return loop[::-1]  # negative loop',
  '    return dist, prev',
] as const;

export type BellmanFordKind =
  | 'init'
  | 'round'
  | 'relax'
  | 'same'
  | 'early'
  | 'check'
  | 'found'
  | 'walk'
  | 'cycle'
  | 'done'
  | 'unreachable';

export interface BellmanFordStep {
  kind: BellmanFordKind;
  lines: number[];
  note: string;
  /** 1 to n − 1 while relaxing; 0 before the first round and during the final check. */
  round: number;
  dist: Record<NodeId, number>;
  prev: Record<NodeId, NodeId | null>;
  /** Positions in `arcs` looked at in this step. */
  checking: number[];
  /** Positions in `arcs` that lowered a distance in the current round. */
  relaxed: number[];
  /** The node the prev walk stands on. */
  walker: NodeId | null;
  loop: { nodes: NodeId[]; edges: string[]; total: number } | null;
  path: { nodes: NodeId[]; edges: string[] } | null;
  /** True once the distances can no longer change. */
  final: boolean;
}

const show = (d: number) => (d === Infinity ? '∞' : d < 0 ? `−${-d}` : String(d));
const plus = (d: number, w: number) =>
  `${show(d)} ${w < 0 ? '−' : '+'} ${Math.abs(w)} = ${show(d + w)}`;

/** The edges Bellman-Ford checks, in order. A two-way edge counts once in each direction. */
export const bellmanFordArcs = (g: Graph): Arc[] => arcs(g);

export function runBellmanFord(g: Graph, start: NodeId, finish: NodeId): BellmanFordStep[] {
  const steps: BellmanFordStep[] = [];
  const list = arcs(g);
  const n = g.nodes.length;
  const link = arrow(g);
  const name = (a: Arc) => `${a.from} ${link} ${a.to}`;
  const dist: Record<NodeId, number> = {};
  const prev: Record<NodeId, NodeId | null> = {};
  for (const v of g.nodes) {
    dist[v.id] = v.id === start ? 0 : Infinity;
    prev[v.id] = null;
  }
  let round = 0;
  let relaxed: number[] = [];
  let final = false;

  const record = (
    kind: BellmanFordKind,
    lines: number[],
    note: string,
    extra: Partial<Pick<BellmanFordStep, 'checking' | 'walker' | 'loop' | 'path'>> = {},
  ) =>
    steps.push({
      kind,
      lines,
      note,
      round,
      dist: { ...dist },
      prev: { ...prev },
      checking: extra.checking ?? [],
      relaxed: [...relaxed],
      walker: extra.walker ?? null,
      loop: extra.loop ?? null,
      path: extra.path ?? null,
      final,
    });

  /** Notes for a run of edges that changed nothing. */
  const sameNote = (run: number[], lead: string) => {
    if (run.length === 1) {
      const a = list[run[0]];
      return dist[a.from] === Infinity
        ? `${lead}${name(a)}: ${a.from} is still ∞, so this edge can't help yet.`
        : `${lead}${name(a)}: ${plus(dist[a.from], a.w)}, not less than ${show(dist[a.to])}. No change.`;
    }
    return `${lead}${run.map((i) => name(list[i])).join(', ')}: none of them gives a shorter way.`;
  };

  record(
    'init',
    [1, 2, 3],
    `${start} is 0 away from itself, everything else is ∞. Each round checks all ${list.length} ${list.length === 1 ? 'edge' : 'edges'} in the order listed.`,
  );

  /** Walks the edges once. Returns whether anything changed. */
  const sweep = () => {
    let changed = false;
    let run: number[] = [];
    const flush = () => {
      if (run.length) record('same', [6, 7], sameNote(run, ''), { checking: run });
      run = [];
    };
    list.forEach((a, i) => {
      if (dist[a.from] + a.w < dist[a.to]) {
        flush();
        const old = dist[a.to];
        dist[a.to] = dist[a.from] + a.w;
        prev[a.to] = a.from;
        relaxed = [...relaxed, i];
        changed = true;
        record(
          'relax',
          [6, 7, 8, 9, 10],
          `${name(a)}: ${plus(dist[a.from], a.w)}, ${old === Infinity ? 'the first way to' : `better than ${show(old)} for`} ${a.to}. Write it down, with ${a.from} as the way in.`,
          { checking: [i] },
        );
      } else run.push(i);
    });
    flush();
    return changed;
  };

  for (round = 1; round <= n - 1; round++) {
    relaxed = [];
    record(
      'round',
      [4, 5],
      round === 1
        ? `Round 1 of at most ${n - 1}. A shortest route without loops has at most ${n - 1} edges, and each round fixes at least one more of them.`
        : `Round ${round} of at most ${n - 1}.`,
    );
    if (!sweep()) {
      final = true;
      record(
        'early',
        [11, 12],
        `Round ${round} changed nothing. A distance only drops after another one drops, so none will drop again. Stop early.`,
      );
      break;
    }
  }
  const stoppedEarly = final;
  round = 0;
  relaxed = [];

  // The final check: if anything can still drop, a negative loop is reachable from the start.
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (!(dist[a.from] + a.w < dist[a.to])) continue;
    if (i > 0)
      record('check', [13, 14], sameNote(range(i), 'One more pass over every edge. '), {
        checking: range(i),
      });
    const before = dist[a.to];
    prev[a.to] = a.from;
    record(
      'found',
      [13, 14, 15],
      `After ${n - 1} ${n - 1 === 1 ? 'round' : 'rounds'}, ${name(a)} still lowers ${a.to}: ${plus(dist[a.from], a.w)}, less than ${show(before)}. Without a negative loop that can't happen, so there is one.`,
      { checking: [i] },
    );
    let v = a.to;
    for (let k = 0; k < n; k++) v = prev[v] ?? v;
    record(
      'walk',
      [16, 17],
      `Follow prev back ${n} times from ${a.to}. There are only ${n} nodes, so by then we are going round the loop. We stand on ${v}.`,
      { walker: v },
    );
    const back: NodeId[] = [v];
    for (let x = prev[v]; x !== null && x !== v; x = prev[x]) back.push(x);
    const nodes = [...back.reverse(), back[0]];
    const edges = edgesAlong(g, nodes);
    const total = nodes
      .slice(1)
      .reduce((sum, to, j) => sum + list.find((l) => l.from === nodes[j] && l.to === to)!.w, 0);
    record(
      'cycle',
      [18, 19, 20, 21, 22],
      `The loop ${nodes.join(` ${link} `)} adds up to ${show(total)}. Every trip around it makes the cost lower, so there is no shortest path to anything it reaches.`,
      { walker: v, loop: { nodes, edges, total } },
    );
    return steps;
  }

  final = true;
  record(
    'check',
    [13, 14],
    stoppedEarly
      ? `The final pass over every edge finds nothing shorter, as expected after a quiet round. No negative loop can be reached from ${start}.`
      : `One more pass over every edge finds nothing shorter. So no negative loop can be reached from ${start}.`,
    { checking: range(list.length) },
  );
  if (dist[finish] === Infinity) {
    record(
      'unreachable',
      [23],
      `${finish} is still ∞. There is no way from ${start} to ${finish}.`,
    );
    return steps;
  }
  const nodes = walkBack(prev, finish);
  record(
    'done',
    [23],
    finish === start
      ? `Done: ${start} is the start and the finish, 0 away.`
      : `Done: ${nodes.join(' → ')} costs ${show(dist[finish])}. Walk back through prev to read the route.`,
    { path: { nodes, edges: edgesAlong(g, nodes) } },
  );
  return steps;
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
