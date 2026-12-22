import { edgeId, type Graph, type GraphEdge, type NodeId } from './types';

export const KRUSKAL_CODE = [
  'def kruskal(graph, edges):',
  '    parent = {v: v for v in graph}',
  '    rank = {v: 0 for v in graph}',
  '',
  '    def find(x):',
  '        if parent[x] != x:',
  '            parent[x] = find(parent[x])',
  '        return parent[x]',
  '',
  '    tree = []',
  '    for w, u, v in sorted(edges):',
  '        ru, rv = find(u), find(v)',
  '        if ru == rv:',
  '            continue  # would close a loop',
  '        if rank[ru] < rank[rv]:',
  '            ru, rv = rv, ru',
  '        parent[rv] = ru',
  '        if rank[ru] == rank[rv]:',
  '            rank[ru] += 1',
  '        tree.append((u, v, w))',
  '        if len(tree) == len(graph) - 1:',
  '            break',
  '    return tree',
] as const;

export type KruskalKind = 'init' | 'join' | 'skip' | 'done';

export interface KruskalStep {
  kind: KruskalKind;
  lines: number[];
  note: string;
  /** Edge ids, cheapest first, ties by name. */
  sorted: string[];
  /** How many of `sorted` have been looked at. */
  checked: number;
  parent: Record<NodeId, NodeId>;
  rank: Record<NodeId, number>;
  tree: string[];
  skipped: string[];
  edge: string | null;
  /** Nodes that find() pointed straight at their root in this step. */
  compressed: NodeId[];
  total: number;
}

const show = (w: number) => (w < 0 ? `−${-w}` : String(w));

/** The order Python's sorted() gives to (w, u, v) tuples. */
export function sortEdges(edges: GraphEdge[]): GraphEdge[] {
  return [...edges].sort(
    (a, b) => a.w - b.w || a.from.localeCompare(b.from) || a.to.localeCompare(b.to),
  );
}

/** Kruskal's minimum spanning tree with union by rank and path compression. Edges are two-way. */
export function runKruskal(g: Graph): KruskalStep[] {
  const steps: KruskalStep[] = [];
  const ids = g.nodes.map((n) => n.id);
  const order = sortEdges(g.edges);
  const parent: Record<NodeId, NodeId> = {};
  const rank: Record<NodeId, number> = {};
  for (const id of ids) {
    parent[id] = id;
    rank[id] = 0;
  }
  const tree: string[] = [];
  const skipped: string[] = [];
  let checked = 0;
  let total = 0;
  let compressed: NodeId[] = [];

  const find = (x: NodeId): NodeId => {
    if (parent[x] === x) return x;
    const root = find(parent[x]);
    if (parent[x] !== root) {
      parent[x] = root;
      compressed.push(x);
    }
    return root;
  };

  const record = (kind: KruskalKind, lines: number[], note: string, edge: string | null = null) =>
    steps.push({
      kind,
      lines,
      note,
      sorted: order.map(edgeId),
      checked,
      parent: { ...parent },
      rank: { ...rank },
      tree: [...tree],
      skipped: [...skipped],
      edge,
      compressed: [...compressed],
      total,
    });

  record(
    'init',
    [1, 2, 9],
    'Sort the edges by weight, cheapest first. Every node starts as a tree of its own, and is its own root.',
  );

  const needed = ids.length - 1;
  for (const e of order) {
    if (tree.length >= needed) break;
    const id = edgeId(e);
    const { from: u, to: v, w } = e;
    compressed = [];
    let ru = find(u);
    let rv = find(v);
    checked++;
    const squash = compressed.length
      ? ` On the way, find pointed ${compressed.join(' and ')} straight at ${compressed.length === 1 ? 'its root' : 'their roots'}.`
      : '';
    if (ru === rv) {
      skipped.push(id);
      record(
        'skip',
        [10, 11, 12, 13],
        `${u} – ${v} costs ${show(w)}, but ${u} and ${v} already lead to the same root, ${ru}. They are connected, so this edge would close a loop. Skip it.${squash}`,
        id,
      );
      continue;
    }
    const lines = [10, 11, 12, 14];
    const swap = rank[ru] < rank[rv];
    if (swap) {
      [ru, rv] = [rv, ru];
      lines.push(15);
    }
    parent[rv] = ru;
    lines.push(16, 17);
    const grows = rank[ru] === rank[rv];
    if (grows) {
      rank[ru]++;
      lines.push(18);
    }
    tree.push(id);
    total += w;
    lines.push(19, 20);
    const complete = tree.length === needed;
    if (complete) lines.push(21);
    const how = grows
      ? `Both trees have rank ${rank[ru] - 1}, so ${rv} goes under ${ru} and ${ru}'s rank grows to ${rank[ru]}.`
      : `${rv} goes under ${ru}, the root with the higher rank, so the rank stays ${rank[ru]}.`;
    record(
      'join',
      lines,
      `${u} – ${v} costs ${show(w)} and joins two trees, with roots ${ru} and ${rv}. Take it. ${how}${squash}${complete ? ` That makes ${needed} edges for ${ids.length} nodes: the tree is complete.` : ''}`,
      id,
    );
  }

  compressed = [];
  // Counted without find(), so the last picture shows the forest as the code left it.
  const rootOf = (x: NodeId) => {
    while (parent[x] !== x) x = parent[x];
    return x;
  };
  const pieces = new Set(ids.map(rootOf)).size;
  record(
    'done',
    [22],
    ids.length === 1
      ? 'One node needs no edges. Total weight 0.'
      : pieces === 1
        ? `Done: ${tree.length} edges, total weight ${show(total)}. They connect all ${ids.length} nodes, and no cheaper set of edges does.`
        : `Every edge is checked, and the graph is in ${pieces} pieces. So this is a forest: the cheapest tree for each piece, ${tree.length} ${tree.length === 1 ? 'edge' : 'edges'}, total weight ${show(total)}.`,
  );
  return steps;
}

/** Roots and their children, for drawing the union-find forest. */
export function forest(parent: Record<NodeId, NodeId>): Map<NodeId, NodeId[]> {
  const children = new Map<NodeId, NodeId[]>();
  for (const id of Object.keys(parent).sort()) children.set(id, []);
  for (const [id, p] of Object.entries(parent)) if (p !== id) children.get(p)!.push(id);
  for (const list of children.values()) list.sort();
  return children;
}
