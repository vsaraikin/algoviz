import { mulberry32 } from '@/lib/random';
import { decodeGraph } from './codec';
import { GRAPH_PRESETS, randomGraph, type GraphPreset } from './presets';
import type { Graph, GraphEdge, GraphNode } from './types';

/** Example graphs for the graph pages other than Dijkstra, and their random graphs. */

function parse(text: string): Graph {
  const g = decodeGraph(text);
  if (!g) throw new Error(`Bad preset: ${text}`);
  return g;
}

const shared = (id: string) => GRAPH_PRESETS.find((p) => p.id === id)!;

/** A grid whose weights follow the drawn lengths, so the straight line means something. */
function field(skip: (a: string, b: string) => boolean): Graph {
  const cols = [90, 254, 418, 582, 746, 910];
  const rows = [120, 300, 480];
  const nodes: GraphNode[] = [];
  cols.forEach((x, c) =>
    rows.forEach((y, r) => nodes.push({ id: String.fromCharCode(65 + c * 3 + r), x, y })),
  );
  const at = (c: number, r: number) => nodes[c * 3 + r];
  const edges: GraphEdge[] = [];
  const add = (a: GraphNode, b: GraphNode) => {
    if (skip(a.id, b.id)) return;
    edges.push({ from: a.id, to: b.id, w: Math.round(Math.hypot(a.x - b.x, a.y - b.y) / 36) });
  };
  for (let c = 0; c < cols.length; c++)
    for (let r = 0; r < rows.length; r++) {
      if (c + 1 < cols.length) add(at(c, r), at(c + 1, r));
      if (r + 1 < rows.length) add(at(c, r), at(c, r + 1));
    }
  return { directed: false, nodes, edges };
}

export const BFS_PRESETS: GraphPreset[] = [
  {
    id: 'levels',
    name: 'Levels',
    hint: 'The queue fills up level by level.',
    graph: parse(
      'u|A,90,300;B,300,110;C,300,300;D,300,490;E,520,60;F,520,200;G,520,370;H,520,530;I,750,130;J,750,450;K,920,300|AB1;AC1;AD1;BE1;BF1;CG1;DH1;EI1;FI1;GJ1;HJ1;IK1;JK1;CF1',
    ),
    from: 'A',
    to: 'K',
  },
  {
    ...shared('detour'),
    name: 'Weights ignored',
    hint: 'BFS counts edges, so it picks a different route than Dijkstra.',
  },
  { ...shared('island'), hint: 'The finish cannot be reached from the start.' },
];

export const DFS_PRESETS: GraphPreset[] = [
  {
    id: 'loop',
    name: 'Loop',
    hint: 'One-way edges with a loop, found by a back edge.',
    graph: parse(
      'd|A,110,300;B,330,140;C,580,140;D,840,250;E,580,460;F,330,460|AB1;AF1;BC1;CD1;CE1;EB1;FE1',
    ),
    from: 'A',
    to: 'D',
  },
  {
    id: 'dag',
    name: 'No loop',
    hint: 'One-way edges without a loop. The finish order gives a topological order.',
    graph: parse(
      'd|A,100,300;B,310,130;C,310,470;D,520,300;E,740,130;F,740,470;G,920,300|AB1;AC1;BD1;CD1;BE1;DE1;DF1;EG1;FG1',
    ),
    from: 'A',
    to: 'G',
  },
  {
    id: 'two-way',
    name: 'Two-way edges',
    hint: 'The edge back to the parent is not a loop.',
    graph: parse(
      'u|A,130,300;B,360,130;C,360,470;D,620,300;E,870,170;F,870,450|AB1;AC1;BC1;BD1;DE1;DF1',
    ),
    from: 'A',
    to: 'F',
  },
];

export const A_STAR_PRESETS: GraphPreset[] = [
  {
    id: 'field',
    name: 'Open field',
    hint: 'Weights follow the lengths. A* heads for the finish, Dijkstra spreads out.',
    graph: field(() => false),
    from: 'B',
    to: 'Q',
  },
  {
    id: 'wall',
    name: 'Wall',
    hint: 'The straight way is blocked, so A* has to back off and go around.',
    graph: field((a, b) => ['HK', 'IL', 'KL'].includes(a + b)),
    from: 'B',
    to: 'Q',
  },
  {
    id: 'negative',
    name: 'Negative edge',
    hint: 'One edge is cheaper than its straight line, so h overestimates.',
    graph: parse('d|A,100,300;B,500,300;C,500,550;D,900,300|AB8;BD8;AC9;CB-6'),
    from: 'A',
    to: 'D',
  },
];

export const BELLMAN_FORD_PRESETS: GraphPreset[] = [
  {
    ...shared('negative'),
    hint: 'One edge below zero. Dijkstra gets this wrong, Bellman-Ford does not.',
  },
  {
    id: 'loop',
    name: 'Negative loop',
    hint: 'A loop that adds up to less than zero, reachable from the start.',
    graph: parse(
      'd|A,110,300;B,330,140;C,330,460;D,600,300;E,860,140;F,860,460|AB4;AC2;BD3;CD6;DE2;EF-4;FD1',
    ),
    from: 'A',
    to: 'F',
  },
  {
    id: 'chain',
    name: 'Worst order',
    hint: 'The edges are listed backwards, so each round moves only one step.',
    graph: parse('d|A,100,300;B,300,300;C,500,300;D,700,300;E,900,300|DE1;CD1;BC1;AB1'),
    from: 'A',
    to: 'E',
  },
];

export const TOPO_PRESETS: GraphPreset[] = [
  {
    id: 'plan',
    name: 'Course plan',
    hint: 'Each arrow says: take this before that.',
    graph: parse(
      'd|A,100,150;B,100,450;C,330,300;D,560,130;E,560,470;F,790,300;G,920,520|AC1;BC1;CD1;CE1;DF1;EF1;BE1;EG1',
    ),
    from: 'A',
    to: 'G',
  },
  {
    id: 'loop',
    name: 'Loop',
    hint: 'One arrow too many makes a loop, and no order exists.',
    graph: parse(
      'd|A,100,150;B,100,450;C,330,300;D,560,130;E,560,470;F,790,300;G,920,520|AC1;BC1;CD1;CE1;DF1;EF1;BE1;EG1;FC1',
    ),
    from: 'A',
    to: 'G',
  },
];

export const KRUSKAL_PRESETS: GraphPreset[] = [
  { ...shared('detour'), name: 'Classic', hint: 'Cheap edges first, skip any that close a loop.' },
  {
    id: 'pieces',
    name: 'Two pieces',
    hint: 'The graph falls apart, so the answer is a forest.',
    graph: parse(
      'u|A,100,150;B,300,90;C,250,330;D,120,480;E,380,500;F,640,140;G,880,110;H,760,330;I,620,500;J,900,500|AB3;AC2;BC4;CD5;CE1;DE6;FG2;FH4;GH3;HI1;HJ5;IJ2',
    ),
    from: 'A',
    to: 'J',
  },
  {
    id: 'ties',
    name: 'All equal',
    hint: 'Every edge costs the same: any spanning tree is a cheapest one.',
    graph: parse(
      'u|A,120,120;B,400,120;C,680,120;D,900,300;E,680,480;F,400,480;G,120,480;H,400,300|AB2;BC2;CD2;DE2;EF2;FG2;GA2;AH2;BH2;CH2;EH2;FH2;GH2',
    ),
    from: 'A',
    to: 'D',
  },
];

const tweak = (seed: number, change: (g: Graph, rnd: () => number) => Graph): GraphPreset => {
  const base = randomGraph(seed);
  return { ...base, graph: change(base.graph, mulberry32(seed ^ 0x5eed)) };
};

/**
 * Down the first column, along the middle row, down the last column: random graphs always
 * have this route from the first node to the last, so it is never turned around.
 */
const SPINE = new Set(['AB', 'BE', 'EH', 'HK', 'KL']);
const turn = (e: GraphEdge, rnd: () => number, odds: number) =>
  !SPINE.has(e.from + e.to) && rnd() < odds ? { ...e, from: e.to, to: e.from } : e;

/** One-way edges, a few of them turned around, so loops can happen. */
export const randomDirected = (seed: number) =>
  tweak(seed, (g, rnd) => ({
    directed: true,
    nodes: g.nodes,
    edges: g.edges.map((e) => turn(e, rnd, 0.3)),
  }));

/** One-way edges that all point right or down, so there is never a loop. */
export const randomDag = (seed: number) => tweak(seed, (g) => ({ ...g, directed: true }));

/** Weights close to the drawn lengths, as on a map. */
export const randomMap = (seed: number) =>
  tweak(seed, (g, rnd) => {
    const at = new Map(g.nodes.map((n) => [n.id, n]));
    return {
      ...g,
      edges: g.edges.map((e) => {
        const a = at.get(e.from)!;
        const b = at.get(e.to)!;
        const len = Math.hypot(a.x - b.x, a.y - b.y);
        return { ...e, w: Math.max(1, Math.round((len / 36) * (1 + rnd() * 0.5))) };
      }),
    };
  });

/** One-way edges, some turned around and some below zero. */
export const randomNegative = (seed: number) =>
  tweak(seed, (g, rnd) => ({
    directed: true,
    nodes: g.nodes,
    edges: g.edges.map((e) => {
      const turned = turn(e, rnd, 0.25);
      return rnd() < 0.2 ? { ...turned, w: -1 - Math.floor(rnd() * 3) } : turned;
    }),
  }));
