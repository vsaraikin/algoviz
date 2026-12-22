import type { Ends } from './view';
import {
  clampToWorld,
  clampWeight,
  findEdge,
  MAX_NODES,
  WORLD,
  type Graph,
  type NodeId,
} from '@/engine/graph/types';

export interface Doc {
  graph: Graph;
  from: NodeId;
  to: NodeId;
}

export interface Editor {
  past: Doc[];
  present: Doc;
  future: Doc[];
}

export type EditorAction =
  | { type: 'load'; doc: Doc }
  | { type: 'add-node'; x: number; y: number }
  /** A drag is many moves but one undo step: only the first move is `begin`. */
  | { type: 'move-node'; id: NodeId; x: number; y: number; begin: boolean }
  /** The ends a page uses can't be removed. An end it doesn't use moves to another node. */
  | { type: 'remove-node'; id: NodeId; ends?: Ends }
  | { type: 'connect'; from: NodeId; to: NodeId }
  | { type: 'set-weight'; from: NodeId; to: NodeId; w: number }
  | { type: 'remove-edge'; from: NodeId; to: NodeId }
  | { type: 'reverse-edge'; from: NodeId; to: NodeId }
  | { type: 'set-directed'; directed: boolean }
  | { type: 'set-start'; id: NodeId }
  | { type: 'set-finish'; id: NodeId }
  | { type: 'undo' }
  | { type: 'redo' };

export const DEFAULT_WEIGHT = 5;
const HISTORY = 100;

export const newEditor = (doc: Doc): Editor => ({ past: [], present: doc, future: [] });

export function freeName(g: Graph): NodeId | null {
  if (g.nodes.length >= MAX_NODES) return null;
  const used = new Set(g.nodes.map((n) => n.id));
  for (let i = 0; i < MAX_NODES; i++) {
    const id = String.fromCharCode(65 + i);
    if (!used.has(id)) return id;
  }
  return null;
}

/** The point on the board that is farthest from every node. */
export function freeSpot(g: Graph): { x: number; y: number } {
  let best = { x: WORLD.width / 2, y: WORLD.height / 2 };
  let bestRoom = -1;
  for (let x = 100; x <= WORLD.width - 100; x += 50) {
    for (let y = 100; y <= WORLD.height - 100; y += 50) {
      const room = Math.min(...g.nodes.map((n) => Math.hypot(n.x - x, n.y - y)));
      if (room > bestRoom) {
        best = { x, y };
        bestRoom = room;
      }
    }
  }
  return best;
}

/** The same graph with or without arrows. A→B and B→A become one edge, and the first one stays. */
export function withDirected(graph: Graph, directed: boolean): Graph {
  if (graph.directed === directed) return graph;
  const edges = directed
    ? graph.edges
    : graph.edges.filter(
        (e, i) => !graph.edges.slice(0, i).some((o) => o.from === e.to && o.to === e.from),
      );
  return { ...graph, directed, edges };
}

/** The nodes a page needs to keep: its start, its finish, or neither. */
export function lockedEnds(doc: Doc, ends: Ends = 'both'): NodeId[] {
  return ends === 'both' ? [doc.from, doc.to] : ends === 'start' ? [doc.from] : [];
}

function edit(doc: Doc, action: EditorAction): Doc {
  const { graph } = doc;
  const withGraph = (patch: Partial<Graph>): Doc => ({ ...doc, graph: { ...graph, ...patch } });
  switch (action.type) {
    case 'load':
      return action.doc;
    case 'add-node': {
      const id = freeName(graph);
      if (!id) return doc;
      return withGraph({ nodes: [...graph.nodes, { id, ...clampToWorld(action.x, action.y) }] });
    }
    case 'move-node':
      return withGraph({
        nodes: graph.nodes.map((n) =>
          n.id === action.id ? { id: n.id, ...clampToWorld(action.x, action.y) } : n,
        ),
      });
    case 'remove-node': {
      if (lockedEnds(doc, action.ends).includes(action.id) || graph.nodes.length < 2) return doc;
      const nodes = graph.nodes.filter((n) => n.id !== action.id);
      return {
        graph: {
          ...graph,
          nodes,
          edges: graph.edges.filter((e) => e.from !== action.id && e.to !== action.id),
        },
        from: doc.from === action.id ? nodes[0].id : doc.from,
        to: doc.to === action.id ? nodes[nodes.length - 1].id : doc.to,
      };
    }
    case 'connect': {
      const { from, to } = action;
      if (from === to || findEdge(graph, from, to)) return doc;
      return withGraph({ edges: [...graph.edges, { from, to, w: DEFAULT_WEIGHT }] });
    }
    case 'set-weight': {
      const w = clampWeight(action.w);
      const target = findEdge(graph, action.from, action.to);
      if (!target || target.w === w) return doc;
      return withGraph({ edges: graph.edges.map((e) => (e === target ? { ...e, w } : e)) });
    }
    case 'remove-edge': {
      const target = findEdge(graph, action.from, action.to);
      return target ? withGraph({ edges: graph.edges.filter((e) => e !== target) }) : doc;
    }
    case 'reverse-edge': {
      const target = findEdge(graph, action.from, action.to);
      if (!target || !graph.directed || findEdge(graph, target.to, target.from)) return doc;
      return withGraph({
        edges: graph.edges.map((e) => (e === target ? { ...e, from: e.to, to: e.from } : e)),
      });
    }
    case 'set-directed': {
      if (graph.directed === action.directed) return doc;
      return { ...doc, graph: withDirected(graph, action.directed) };
    }
    case 'set-start':
      return { ...doc, from: action.id };
    case 'set-finish':
      return { ...doc, to: action.id };
    default:
      return doc;
  }
}

export function editorReducer(state: Editor, action: EditorAction): Editor {
  const { past, present, future } = state;
  if (action.type === 'undo') {
    const previous = past.at(-1);
    return previous
      ? { past: past.slice(0, -1), present: previous, future: [present, ...future] }
      : state;
  }
  if (action.type === 'redo') {
    const [next, ...rest] = future;
    return next ? { past: [...past, present], present: next, future: rest } : state;
  }
  const next = edit(present, action);
  if (next === present) return state;
  if (action.type === 'move-node' && !action.begin) return { ...state, present: next };
  return { past: [...past, present].slice(-HISTORY), present: next, future: [] };
}
