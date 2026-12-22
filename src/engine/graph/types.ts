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

export interface Arc {
  from: NodeId;
  to: NodeId;
  w: number;
  /** The id of the stored edge. A two-way edge gives two arcs with one id. */
  edge: string;
}

/** Every edge as one-way arcs, in stored order. A two-way edge gives both directions. */
export function arcs(g: Graph): Arc[] {
  return g.edges.flatMap((e) => {
    const id = edgeId(e);
    const forward = { from: e.from, to: e.to, w: e.w, edge: id };
    return g.directed ? [forward] : [forward, { from: e.to, to: e.from, w: e.w, edge: id }];
  });
}

export const arrow = (g: Graph) => (g.directed ? '→' : '–');

/** Edge ids along a walk of nodes. */
export function edgesAlong(g: Graph, nodes: NodeId[]): string[] {
  return nodes.slice(1).map((v, i) => edgeId(findEdge(g, nodes[i], v)!));
}

/** "A, B and C". */
export function listNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

export const ordinal = (n: number) => {
  const tail = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${tail}`;
};
