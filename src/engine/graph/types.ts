/** Nodes are named A to Z, and the name doubles as the id. */
export type NodeId = string;

export interface GraphNode {
  id: NodeId;
  x: number;
  y: number;
}

export interface GraphEdge {
  from: NodeId;
  to: NodeId;
  w: number;
}

export interface Graph {
  directed: boolean;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export const WORLD = { width: 1000, height: 600, margin: 50 } as const;
export const MAX_NODES = 26;
export const MAX_WEIGHT = 99;

export const edgeId = (e: Pick<GraphEdge, 'from' | 'to'>) => `${e.from}${e.to}`;

export const clampToWorld = (x: number, y: number) => ({
  x: Math.round(Math.min(WORLD.width - WORLD.margin, Math.max(WORLD.margin, x))),
  y: Math.round(Math.min(WORLD.height - WORLD.margin, Math.max(WORLD.margin, y))),
});

export const clampWeight = (w: number) =>
  Math.min(MAX_WEIGHT, Math.max(-MAX_WEIGHT, Math.trunc(w)));

/** The edge between two nodes, if there is one. Direction matters only in directed graphs. */
export function findEdge(g: Graph, from: NodeId, to: NodeId): GraphEdge | undefined {
  return g.edges.find(
    (e) => (e.from === from && e.to === to) || (!g.directed && e.from === to && e.to === from),
  );
}

export interface Neighbor {
  to: NodeId;
  w: number;
  edge: string;
}

export function neighbors(g: Graph, u: NodeId): Neighbor[] {
  const out: Neighbor[] = [];
  for (const e of g.edges) {
    if (e.from === u) out.push({ to: e.to, w: e.w, edge: edgeId(e) });
    else if (!g.directed && e.to === u) out.push({ to: e.from, w: e.w, edge: edgeId(e) });
  }
  return out.sort((a, b) => a.to.localeCompare(b.to));
}
