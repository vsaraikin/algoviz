import { bellmanFord, walkBack } from './bellmanFord';
import { onlyLeadingTo, runDijkstra } from './dijkstra';
import { arcs, arrow, edgesAlong, neighbors, type Graph, type NodeId } from './types';

export const A_STAR_CODE = [
  'def h(v):  # straight line to the finish, scaled',
  '    return k * dist(pos[v], pos[finish])',
  '',
  'def a_star(graph, start, finish):',
  '    g = {v: inf for v in graph}',
  '    g[start] = 0',
  '    prev, closed = {}, set()',
  '    heap = [(h(start), start)]',
  '    while heap:',
  '        f, u = heappop(heap)',
  '        if u in closed:',
  '            continue',
  '        closed.add(u)',
  '        if u == finish:',
  '            break',
  '        for v, w in graph[u]:',
  '            if v in closed:',
  '                continue',
  '            if g[u] + w < g[v]:',
  '                g[v] = g[u] + w',
  '                prev[v] = u',
  '                heappush(heap, (g[v] + h(v), v))',
  '    return g[finish], prev',
] as const;

export type AStarKind =
  'init' | 'settle' | 'stale' | 'skip' | 'worse' | 'better' | 'done' | 'unreachable' | 'wrong';

export interface OpenEntry {
  f: number;
  g: number;
  v: NodeId;
}

export interface Heuristic {
  /** h(v) = k × straight-line distance to the finish. */
  k: number;
  h: Record<NodeId, number>;
  /** True when every edge costs at least k × its length, so h never overestimates. */
  safe: boolean;
  /** An edge that is cheaper than the straight line h assumes, if there is one. */
  badEdge: { from: NodeId; to: NodeId; w: number; edge: string } | null;
}

export interface AStarStep {
  kind: AStarKind;
  lines: number[];
  note: string;
  g: Record<NodeId, number>;
  prev: Record<NodeId, NodeId | null>;
  closed: NodeId[];
  open: OpenEntry[];
  current: NodeId | null;
  edge: string | null;
  path: { nodes: NodeId[]; edges: string[] } | null;
  heuristic: Heuristic;
  /** How many nodes Dijkstra closes on the same graph, start and finish. */
  dijkstraClosed: number;
}

const EPS = 1e-9;

/** Whole numbers stay whole, the rest get one decimal. */
export const fmt = (x: number) => {
  if (x === Infinity) return '∞';
  const r = Math.round(x * 10) / 10;
  const s = Number.isInteger(r) ? String(r) : r.toFixed(1);
  return s.replace('-', '−');
};

/**
 * The largest k for which k × length never exceeds an edge's weight, over edges that cost more
 * than zero. With it the straight line is a lower bound on every route, unless some edge is free
 * or negative.
 */
export function heuristic(g: Graph, finish: NodeId): Heuristic {
  const pos = new Map(g.nodes.map((n) => [n.id, n]));
  const length = (a: NodeId, b: NodeId) => {
    const p = pos.get(a)!;
    const q = pos.get(b)!;
    return Math.hypot(p.x - q.x, p.y - q.y);
  };
  let k = Infinity;
  for (const e of g.edges) {
    const len = length(e.from, e.to);
    if (e.w > 0 && len > 0) k = Math.min(k, e.w / len);
  }
  if (k === Infinity) k = 0;
  const h: Record<NodeId, number> = {};
  for (const n of g.nodes) h[n.id] = k * length(n.id, finish);
  const bad = arcs(g).find((a) => k * length(a.from, a.to) > a.w + EPS);
  return { k, h, safe: !bad, badEdge: bad ?? null };
}

const byF = (a: OpenEntry, b: OpenEntry) => a.f - b.f || a.v.localeCompare(b.v);

export function runAStar(g: Graph, start: NodeId, finish: NodeId): AStarStep[] {
  const steps: AStarStep[] = [];
  const heur = heuristic(g, finish);
  const { h, safe } = heur;
  const dijkstraClosed = runDijkstra(g, start, finish).filter((s) => s.kind === 'settle').length;
  const dist: Record<NodeId, number> = {};
  const prev: Record<NodeId, NodeId | null> = {};
  const closed: NodeId[] = [];
  let open: OpenEntry[] = [{ f: h[start], g: 0, v: start }];
  let current: NodeId | null = null;
  const link = arrow(g);

  for (const n of g.nodes) {
    dist[n.id] = n.id === start ? 0 : Infinity;
    prev[n.id] = null;
  }

  const record = (
    kind: AStarKind,
    lines: number[],
    note: string,
    extra: Partial<Pick<AStarStep, 'edge' | 'path'>> = {},
  ) =>
    steps.push({
      kind,
      lines,
      note,
      g: { ...dist },
      prev: { ...prev },
      closed: [...closed],
      open: [...open],
      current,
      edge: extra.edge ?? null,
      path: extra.path ?? null,
      heuristic: heur,
      dijkstraClosed,
    });

  const warning = heur.badEdge
    ? ` Careful: ${heur.badEdge.from} ${link} ${heur.badEdge.to} costs ${fmt(heur.badEdge.w)}, less than the straight line h counts for it. h can overestimate now, and then A* can return a wrong answer.`
    : heur.k === 0
      ? ' No edge costs more than 0, so h is 0 everywhere and A* is plain Dijkstra.'
      : ` h never overestimates: no edge costs less than k × its length.`;
  record(
    'init',
    [4, 5, 6, 7],
    `g(${start}) = 0 and h(${start}) = ${fmt(h[start])}, so f = ${fmt(h[start])}. g is the cost so far, h a guess of the cost left, f = g + h.${warning}`,
  );

  while (open.length > 0) {
    const [{ f, v: u }, ...rest] = open;
    open = rest;
    current = u;
    if (closed.includes(u)) {
      record(
        'stale',
        [9, 10, 11],
        `This entry for ${u} is old. ${u} was already closed with g = ${fmt(dist[u])}, so skip it.`,
      );
      continue;
    }
    closed.push(u);
    const d = dist[u];
    record(
      'settle',
      u === finish ? [9, 12, 13, 14] : [9, 12],
      u === start
        ? `Take ${u}: it is the only node in the open set. Close it.`
        : safe
          ? `${u} has the lowest f in the open set: ${fmt(d)} + ${fmt(h[u])} = ${fmt(f)}. Close it. Because h never overestimates, g = ${fmt(d)} is final.`
          : `${u} has the lowest f in the open set: ${fmt(d)} + ${fmt(h[u])} = ${fmt(f)}. A* closes it and treats g = ${fmt(d)} as final. That is only safe when h never overestimates, and here it can.`,
    );
    if (u === finish) break;

    for (const { to: v, w, edge } of neighbors(g, u)) {
      if (closed.includes(v)) {
        if (!g.directed && prev[u] === v) continue;
        record(
          'skip',
          [15, 16, 17],
          `${v} is already closed, so the edge ${u} ${link} ${v} is not looked at.`,
          { edge },
        );
        continue;
      }
      const sum = d + w;
      const math = `${fmt(d)} ${w < 0 ? '−' : '+'} ${fmt(Math.abs(w))} = ${fmt(sum)}`;
      if (sum < dist[v]) {
        const old = dist[v];
        dist[v] = sum;
        prev[v] = u;
        open = [...open, { f: sum + h[v], g: sum, v }].sort(byF);
        record(
          'better',
          [15, 18, 19, 20, 21],
          `${old === Infinity ? 'First way' : 'Shorter way'} to ${v}: g = ${math}${old === Infinity ? '' : `, better than ${fmt(old)}`}. With h = ${fmt(h[v])} that makes f = ${fmt(sum + h[v])}. Into the open set.`,
          { edge },
        );
      } else {
        record(
          'worse',
          [15, 18],
          `Going to ${v} through ${u} costs ${math}. We already have ${fmt(dist[v])}, so nothing changes.`,
          { edge },
        );
      }
    }
  }

  current = null;
  const compare = `A* closed ${closed.length} ${closed.length === 1 ? 'node' : 'nodes'}; Dijkstra closes ${dijkstraClosed} on the same graph.`;
  if (dist[finish] === Infinity) {
    record(
      'unreachable',
      [22],
      `The open set is empty and ${finish} was never reached. There is no way from ${start} to ${finish}.`,
    );
    return steps;
  }
  const nodes = walkBack(prev, finish);
  const path = { nodes, edges: edgesAlong(g, nodes) };
  const truth = bellmanFord(onlyLeadingTo(g, finish), start);
  if (truth.kind === 'negative-cycle') {
    record(
      'wrong',
      [22],
      `A* says ${fmt(dist[finish])}, but this graph has a loop with a negative total. You can go around it forever, so there is no shortest path at all.`,
      { path },
    );
  } else if (truth.dist[finish] < dist[finish] - EPS) {
    record(
      'wrong',
      [22],
      `A* says ${fmt(dist[finish])}, and it is wrong. ${walkBack(truth.prev, finish).join(' → ')} costs ${fmt(truth.dist[finish])}. A* closed a node too early: an edge here costs less than its straight line, so h can overestimate.`,
      { path },
    );
  } else {
    record(
      'done',
      [22],
      safe
        ? `Done: ${nodes.join(' → ')} costs ${fmt(dist[finish])}. ${compare}`
        : `Done: ${nodes.join(' → ')} costs ${fmt(dist[finish])}. That is right, but only by luck: h can overestimate on this graph. ${compare}`,
      { path },
    );
  }
  return steps;
}
