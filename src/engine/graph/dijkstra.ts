import { bellmanFord, walkBack } from './bellmanFord';
import { edgeId, findEdge, neighbors, type Graph, type NodeId } from './types';

export const DIJKSTRA_CODE = [
  'def dijkstra(graph, start, finish):',
  '    dist = {v: inf for v in graph}',
  '    dist[start] = 0',
  '    prev, done = {}, set()',
  '    heap = [(0, start)]',
  '    while heap:',
  '        d, u = heappop(heap)',
  '        if u in done:',
  '            continue',
  '        done.add(u)',
  '        if u == finish:',
  '            break',
  '        for v, w in graph[u]:',
  '            if v in done:',
  '                continue',
  '            if d + w < dist[v]:',
  '                dist[v] = d + w',
  '                prev[v] = u',
  '                heappush(heap, (dist[v], v))',
  '    return dist[finish], prev',
] as const;

export type DijkstraKind =
  'init' | 'settle' | 'stale' | 'skip' | 'worse' | 'better' | 'done' | 'unreachable' | 'wrong';

export interface HeapEntry {
  d: number;
  v: NodeId;
}

export interface DijkstraStep {
  kind: DijkstraKind;
  /** Zero-based lines of DIJKSTRA_CODE this step runs. */
  lines: number[];
  note: string;
  dist: Record<NodeId, number>;
  prev: Record<NodeId, NodeId | null>;
  done: NodeId[];
  heap: HeapEntry[];
  current: NodeId | null;
  edge: string | null;
  path: { nodes: NodeId[]; edges: string[] } | null;
}

const byDistance = (a: HeapEntry, b: HeapEntry) => a.d - b.d || a.v.localeCompare(b.v);

/** Drops nodes with no way to `finish`. A negative loop there can't change the answer. */
export function onlyLeadingTo(g: Graph, finish: NodeId): Graph {
  const keep = new Set([finish]);
  const queue = [finish];
  for (let v = queue.pop(); v !== undefined; v = queue.pop()) {
    for (const e of g.edges) {
      const u = e.to === v ? e.from : !g.directed && e.from === v ? e.to : null;
      if (u === null || keep.has(u)) continue;
      keep.add(u);
      queue.push(u);
    }
  }
  return {
    ...g,
    nodes: g.nodes.filter((n) => keep.has(n.id)),
    edges: g.edges.filter((e) => keep.has(e.from) && keep.has(e.to)),
  };
}

/** Runs Dijkstra and records every step. Pure: the same input gives the same steps. */
export function runDijkstra(g: Graph, start: NodeId, finish: NodeId): DijkstraStep[] {
  const steps: DijkstraStep[] = [];
  const dist: Record<NodeId, number> = {};
  const prev: Record<NodeId, NodeId | null> = {};
  const done: NodeId[] = [];
  const safe = g.edges.every((e) => e.w >= 0);
  let heap: HeapEntry[] = [{ d: 0, v: start }];
  let current: NodeId | null = null;

  for (const n of g.nodes) {
    dist[n.id] = n.id === start ? 0 : Infinity;
    prev[n.id] = null;
  }

  const record = (
    kind: DijkstraKind,
    lines: number[],
    note: string,
    extra: Partial<Pick<DijkstraStep, 'edge' | 'path'>> = {},
  ) => {
    steps.push({
      kind,
      lines,
      note,
      dist: { ...dist },
      prev: { ...prev },
      done: [...done],
      heap: [...heap],
      current,
      edge: extra.edge ?? null,
      path: extra.path ?? null,
    });
  };

  record(
    'init',
    [1, 2, 3, 4],
    `We know one distance: ${start} is 0 away from itself. Everything else is ∞ until we find a way there.`,
  );

  while (heap.length > 0) {
    const [{ d, v: u }, ...rest] = heap;
    heap = rest;
    current = u;

    if (done.includes(u)) {
      record(
        'stale',
        [6, 7, 8],
        `This entry for ${u} is old. ${u} was already finished at ${dist[u]}, so skip it.`,
      );
      continue;
    }

    done.push(u);
    record(
      'settle',
      u === finish ? [6, 9, 10, 11] : [6, 9],
      u === start
        ? safe
          ? `Take ${u} from the heap. Its distance is 0 and can't get smaller.`
          : `Take ${u} from the heap. Its distance is 0.`
        : safe
          ? `${u} has the smallest distance in the heap: ${d}. Any other way to ${u} goes through something at least as far, so ${d} is final.`
          : `${u} has the smallest distance in the heap: ${d}. Dijkstra now treats ${d} as final. That is only safe when no edge is below zero, and this graph has one.`,
    );
    if (u === finish) break;

    for (const { to: v, w, edge } of neighbors(g, u)) {
      if (done.includes(v)) {
        // Going straight back where we came from says nothing new in an undirected graph.
        if (!g.directed && prev[u] === v) continue;
        record(
          'skip',
          [12, 13, 14],
          `${v} is already finished, so the edge ${u}–${v} is not even looked at.`,
          { edge },
        );
        continue;
      }
      const sum = d + w;
      const math = `${d} ${w < 0 ? '−' : '+'} ${Math.abs(w)} = ${sum}`;
      if (sum < dist[v]) {
        const old = dist[v];
        dist[v] = sum;
        prev[v] = u;
        heap = [...heap, { d: sum, v }].sort(byDistance);
        record(
          'better',
          [15, 16, 17, 18],
          old === Infinity
            ? `First way to ${v}: ${math}. Write it down and put ${v} in the heap.`
            : `Shorter way to ${v}: ${math}, and that beats ${old}.`,
          { edge },
        );
      } else {
        record(
          'worse',
          [15],
          `Going to ${v} through ${u} costs ${math}. We already have ${dist[v]}, so nothing changes.`,
          { edge },
        );
      }
    }
  }

  current = null;
  if (dist[finish] === Infinity) {
    record(
      'unreachable',
      [19],
      `The heap is empty and ${finish} is still ∞. There is no way from ${start} to ${finish}.`,
    );
    return steps;
  }

  const nodes = walkBack(prev, finish);
  const path = {
    nodes,
    edges: nodes.slice(1).map((v, i) => edgeId(findEdge(g, nodes[i], v)!)),
  };
  const truth = bellmanFord(onlyLeadingTo(g, finish), start);
  if (truth.kind === 'negative-cycle') {
    record(
      'wrong',
      [19],
      `Dijkstra says ${dist[finish]}, but this graph has a loop with a negative total. You can go around it forever, so there is no shortest path at all.`,
      { path },
    );
  } else if (truth.dist[finish] < dist[finish]) {
    record(
      'wrong',
      [19],
      `Dijkstra says ${dist[finish]}, and it is wrong. ${walkBack(truth.prev, finish).join(' → ')} costs ${truth.dist[finish]}. It finished a node too early, because it assumed that a longer route can't get cheaper later.`,
      { path },
    );
  } else {
    record(
      'done',
      [19],
      `Done: ${nodes.join(' → ')} costs ${dist[finish]}. Walk back through prev to read the route.`,
      { path },
    );
  }
  return steps;
}
