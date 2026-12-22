import { walkBack } from './bellmanFord';
import { edgesAlong, neighbors, type Graph, type NodeId } from './types';

export const BFS_CODE = [
  'def bfs(graph, start, finish):',
  '    level = {start: 0}',
  '    prev = {start: None}',
  '    queue = deque([start])',
  '    while queue:',
  '        u = queue.popleft()',
  '        if u == finish:',
  '            return level[u], prev',
  '        for v in graph[u]:',
  '            if v not in level:',
  '                level[v] = level[u] + 1',
  '                prev[v] = u',
  '                queue.append(v)',
  '    return -1, prev',
] as const;

export type BfsKind = 'init' | 'take' | 'seen' | 'found' | 'done' | 'unreachable';

export interface BfsStep {
  kind: BfsKind;
  /** Zero-based lines of BFS_CODE this step runs. */
  lines: number[];
  note: string;
  /** Edges from the start, for every node found so far. */
  level: Record<NodeId, number>;
  prev: Record<NodeId, NodeId | null>;
  /** Front first. */
  queue: NodeId[];
  /** Taken from the queue, in that order. */
  done: NodeId[];
  current: NodeId | null;
  edge: string | null;
  path: { nodes: NodeId[]; edges: string[] } | null;
}

const edges = (n: number) => `${n} ${n === 1 ? 'edge' : 'edges'}`;

/** Breadth-first search from `start` until `finish` leaves the queue. Weights are ignored. */
export function runBfs(g: Graph, start: NodeId, finish: NodeId): BfsStep[] {
  const steps: BfsStep[] = [];
  const level: Record<NodeId, number> = { [start]: 0 };
  const prev: Record<NodeId, NodeId | null> = { [start]: null };
  let queue: NodeId[] = [start];
  const done: NodeId[] = [];
  let current: NodeId | null = null;

  const record = (
    kind: BfsKind,
    lines: number[],
    note: string,
    extra: Partial<Pick<BfsStep, 'edge' | 'path'>> = {},
  ) =>
    steps.push({
      kind,
      lines,
      note,
      level: { ...level },
      prev: { ...prev },
      queue: [...queue],
      done: [...done],
      current,
      edge: extra.edge ?? null,
      path: extra.path ?? null,
    });

  record(
    'init',
    [1, 2, 3],
    `${start} is 0 edges from itself. It is the only node in the queue, and the only one found.`,
  );

  let lastLevel = 0;
  while (queue.length > 0) {
    const [u, ...rest] = queue;
    queue = rest;
    current = u;
    done.push(u);
    const starts = level[u] > lastLevel;
    lastLevel = level[u];
    const levelNews = starts
      ? ` Level ${level[u] - 1} is used up, so level ${level[u]} starts.`
      : '';
    if (u === finish) {
      record(
        'take',
        [5, 6],
        u === start
          ? `Take ${u} from the queue. It is the finish too.`
          : `Take ${u} from the front of the queue. It is the finish, ${edges(level[u])} from ${start}.${levelNews}`,
      );
      break;
    }
    record(
      'take',
      [5, 6],
      u === start
        ? `Take ${u} from the queue and look at its neighbours.`
        : `Take ${u} from the front of the queue. It is ${edges(level[u])} from ${start}.${levelNews}`,
    );

    for (const { to: v, edge } of neighbors(g, u)) {
      if (v in level) {
        // Going straight back where we came from says nothing new in an undirected graph.
        if (!g.directed && prev[u] === v) continue;
        record(
          'seen',
          [8, 9],
          `${v} was found before, at level ${level[v]}. Through ${u} it would be ${level[u] + 1}, which is no better. Skip it.`,
          { edge },
        );
        continue;
      }
      level[v] = level[u] + 1;
      prev[v] = u;
      queue = [...queue, v];
      record(
        'found',
        [8, 9, 10, 11, 12],
        `First time we see ${v}: level ${level[u]} + 1 = ${level[v]}. Put it at the back of the queue.`,
        { edge },
      );
    }
  }

  current = null;
  if (!(finish in level)) {
    record(
      'unreachable',
      [13],
      `The queue is empty and ${finish} was never found. There is no way from ${start} to ${finish}.`,
    );
    return steps;
  }
  const nodes = walkBack(prev, finish);
  record(
    'done',
    [7],
    finish === start
      ? `Done: ${start} is the start and the finish, 0 edges.`
      : `Done: ${nodes.join(' → ')} takes ${edges(level[finish])}. BFS uses up each level before the next, so no route has fewer edges.`,
    { path: { nodes, edges: edgesAlong(g, nodes) } },
  );
  return steps;
}
