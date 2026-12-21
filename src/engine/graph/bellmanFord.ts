import { neighbors, type Graph, type NodeId } from './types';

export type ShortestPaths =
  | { kind: 'ok'; dist: Record<NodeId, number>; prev: Record<NodeId, NodeId | null> }
  | { kind: 'negative-cycle' };

/** Slower than Dijkstra but right with negative edges, so it serves as the referee. */
export function bellmanFord(g: Graph, source: NodeId): ShortestPaths {
  const dist: Record<NodeId, number> = {};
  const prev: Record<NodeId, NodeId | null> = {};
  for (const n of g.nodes) {
    dist[n.id] = Infinity;
    prev[n.id] = null;
  }
  dist[source] = 0;
  for (let round = 0; round < g.nodes.length; round++) {
    let changed = false;
    for (const { id: u } of g.nodes) {
      if (dist[u] === Infinity) continue;
      for (const { to, w } of neighbors(g, u)) {
        if (dist[u] + w < dist[to]) {
          dist[to] = dist[u] + w;
          prev[to] = u;
          changed = true;
        }
      }
    }
    if (!changed) return { kind: 'ok', dist, prev };
  }
  return { kind: 'negative-cycle' };
}

export function walkBack(prev: Record<NodeId, NodeId | null>, to: NodeId): NodeId[] {
  const path: NodeId[] = [];
  for (let v: NodeId | null = to; v !== null; v = prev[v] ?? null) path.unshift(v);
  return path;
}
