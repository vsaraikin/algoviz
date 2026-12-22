import type { DijkstraStep } from '@/engine/graph/dijkstra';
import { edgeId, findEdge, type Graph, type NodeId } from '@/engine/graph/types';

/** Which of the start and the finish a page uses. */
export type Ends = 'both' | 'start' | 'none';

/** How a node is drawn. What each look means is up to the page, and its legend says it. */
export type NodeLook = 'unseen' | 'queued' | 'done' | 'current' | 'cycle';

/** How an edge is drawn. `cycle` is hatched: it marks a broken rule, such as a negative loop. */
export type EdgeLook = 'plain' | 'tree' | 'looking' | 'path' | 'back' | 'faded' | 'cycle';

/** Everything the canvas needs from one step of a run. */
export interface CanvasView {
  nodes: Record<NodeId, { look: NodeLook; label: string }>;
  /** By edge id. Missing edges are plain. */
  edges: Record<string, EdgeLook>;
  /** A dashed straight line between two nodes, such as the one A*'s guess measures. */
  guide?: { from: NodeId; to: NodeId; label: string } | null;
}

export const formatNumber = (d: number) => (d === Infinity ? '∞' : d < 0 ? `−${-d}` : String(d));

/** The edges of a "came from" map. */
export function treeEdges(g: Graph, prev: Record<NodeId, NodeId | null>): string[] {
  const out: string[] = [];
  for (const [v, u] of Object.entries(prev)) {
    const e = u && findEdge(g, u, v);
    if (e) out.push(edgeId(e));
  }
  return out;
}

/** Paints edges in order, so a later list wins over an earlier one. */
export function paintEdges(...layers: [EdgeLook, readonly string[] | null | undefined][]) {
  const edges: Record<string, EdgeLook> = {};
  for (const [look, ids] of layers) for (const id of ids ?? []) edges[id] = look;
  return edges;
}

export function dijkstraView(g: Graph, step: DijkstraStep): CanvasView {
  const nodes: CanvasView['nodes'] = {};
  for (const { id } of g.nodes) {
    const look: NodeLook =
      step.current === id
        ? 'current'
        : step.done.includes(id)
          ? 'done'
          : step.heap.some((h) => h.v === id)
            ? 'queued'
            : 'unseen';
    nodes[id] = { look, label: formatNumber(step.dist[id]) };
  }
  return {
    nodes,
    edges: paintEdges(
      ['tree', treeEdges(g, step.prev)],
      ['looking', step.edge ? [step.edge] : []],
      ['path', step.path?.edges],
    ),
  };
}
