import { edgeId, edgesAlong, listNames, ordinal, type Graph, type NodeId } from './types';

export const TOPO_CODE = [
  'def topo_sort(graph):',
  '    indeg = {v: 0 for v in graph}',
  '    for u in graph:',
  '        for v in graph[u]:',
  '            indeg[v] += 1',
  '    q = deque(v for v in graph if indeg[v] == 0)',
  '    order = []',
  '    while q:',
  '        u = q.popleft()',
  '        order.append(u)',
  '        for v in graph[u]:',
  '            indeg[v] -= 1',
  '            if indeg[v] == 0:',
  '                q.append(v)',
  '    if len(order) < len(graph):',
  '        return None  # a loop',
  '    return order',
] as const;

export type TopoKind = 'init' | 'start' | 'take' | 'lower' | 'ready' | 'done' | 'cycle';

export interface TopoStep {
  kind: TopoKind;
  lines: number[];
  note: string;
  /** Arrows still coming in, for every node not yet placed. */
  indegree: Record<NodeId, number>;
  /** Front first. */
  queue: NodeId[];
  order: NodeId[];
  current: NodeId | null;
  edge: string | null;
  /** Edges whose arrow has been crossed out. */
  removed: string[];
  loop: { nodes: NodeId[]; edges: string[] } | null;
}

const arrows = (n: number) => `${n} ${n === 1 ? 'arrow' : 'arrows'}`;

/** Kahn's algorithm. Edges are read as one-way, from `from` to `to`, whatever the graph says. */
export function runTopoSort(g: Graph): TopoStep[] {
  const steps: TopoStep[] = [];
  const ids = g.nodes.map((n) => n.id);
  const out = new Map<NodeId, { to: NodeId; edge: string }[]>(ids.map((id) => [id, []]));
  for (const e of g.edges) out.get(e.from)!.push({ to: e.to, edge: edgeId(e) });
  for (const list of out.values()) list.sort((a, b) => a.to.localeCompare(b.to));

  const indegree: Record<NodeId, number> = {};
  for (const id of ids) indegree[id] = 0;
  let queue: NodeId[] = [];
  const order: NodeId[] = [];
  const removed: string[] = [];
  let current: NodeId | null = null;

  const record = (
    kind: TopoKind,
    lines: number[],
    note: string,
    extra: Partial<Pick<TopoStep, 'edge' | 'loop'>> = {},
  ) =>
    steps.push({
      kind,
      lines,
      note,
      indegree: { ...indegree },
      queue: [...queue],
      order: [...order],
      current,
      edge: extra.edge ?? null,
      removed: [...removed],
      loop: extra.loop ?? null,
    });

  for (const e of g.edges) indegree[e.to]++;
  record(
    'init',
    [1, 2, 3, 4],
    'Count the arrows coming into each node. A node can only be placed once every node pointing at it is placed.',
  );

  queue = ids.filter((id) => indegree[id] === 0);
  record(
    'start',
    [5, 6],
    queue.length === 0
      ? 'Every node has an arrow coming in, so no node can go first.'
      : queue.length === 1
        ? `Only ${queue[0]} has no arrows coming in, so it goes in the queue.`
        : `${listNames(queue)} have no arrows coming in, so nothing has to come before them. They go in the queue.`,
  );

  while (queue.length > 0) {
    const [u, ...rest] = queue;
    queue = rest;
    current = u;
    order.push(u);
    delete indegree[u];
    const targets = out.get(u)!;
    record(
      'take',
      [7, 8, 9],
      `Take ${u} from the queue. It is ${ordinal(order.length)} in the order.${targets.length ? ` Now cross out its ${arrows(targets.length)}.` : ' No arrows leave it.'}`,
    );
    for (const { to: v, edge } of targets) {
      indegree[v]--;
      removed.push(edge);
      if (indegree[v] === 0) {
        queue = [...queue, v];
        record(
          'ready',
          [10, 11, 12, 13],
          `Cross out ${u} → ${v}. ${v} has no arrows left, so everything before it is placed. It goes in the queue.`,
          { edge },
        );
      } else
        record(
          'lower',
          [10, 11, 12],
          `Cross out ${u} → ${v}. ${v} still has ${arrows(indegree[v])} coming in, so it waits.`,
          { edge },
        );
    }
  }

  current = null;
  const left = ids.filter((id) => !order.includes(id));
  if (left.length === 0) {
    record(
      'done',
      [14, 16],
      `Done: ${order.join(', ')}. Every arrow points from an earlier node to a later one.`,
    );
    return steps;
  }

  // Every node left still has an arrow from another node left, so walking those arrows
  // backwards never stops, and must come round to a node it has seen.
  const into = (v: NodeId) => g.edges.find((e) => e.to === v && left.includes(e.from))!.from;
  const walk: NodeId[] = [left[0]];
  while (!walk.slice(0, -1).includes(walk.at(-1)!)) walk.push(into(walk.at(-1)!));
  const loopStart = walk.indexOf(walk.at(-1)!);
  const nodes = walk.slice(loopStart).reverse();
  record(
    'cycle',
    [14, 15],
    `${listNames(left)} ${left.length === 1 ? 'is' : 'are'} left, and each still waits for an arrow from another one that is left. Follow those arrows back and you go round a loop: ${nodes.join(' → ')}. No order can put every node of a loop before the next.`,
    { loop: { nodes, edges: edgesAlong({ ...g, directed: true }, nodes) } },
  );
  return steps;
}
