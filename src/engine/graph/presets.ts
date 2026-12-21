import { mulberry32 } from '@/lib/random';
import { decodeGraph } from './codec';
import { edgeId, type Graph, type GraphEdge, type GraphNode, type NodeId } from './types';

export interface GraphPreset {
  id: string;
  name: string;
  hint: string;
  graph: Graph;
  from: NodeId;
  to: NodeId;
}

function parse(text: string): Graph {
  const g = decodeGraph(text);
  if (!g) throw new Error(`Bad preset: ${text}`);
  return g;
}

export const GRAPH_PRESETS: GraphPreset[] = [
  {
    id: 'detour',
    name: 'Detour',
    hint: 'The first route found is not the best one.',
    graph: parse(
      'u|A,90,300;B,280,130;C,280,470;D,500,300;E,500,520;F,715,130;G,715,430;H,910,300|AB4;AC2;BC1;BD5;CD8;CE10;DE2;BF11;DF6;DG3;EG7;FH2;GH6;FG4',
    ),
    from: 'A',
    to: 'H',
  },
  {
    id: 'negative',
    name: 'Negative edge',
    hint: 'One edge below zero, and Dijkstra gives a wrong answer.',
    graph: parse('d|A,130,300;B,400,120;C,560,440;D,860,300|AC2;AB5;BC-4;CD1;BD6'),
    from: 'A',
    to: 'D',
  },
  {
    id: 'island',
    name: 'No route',
    hint: 'The finish cannot be reached from the start.',
    graph: parse(
      'd|A,110,300;B,330,140;C,330,460;D,540,300;E,740,150;F,890,420|AB3;AC5;BD2;CD1;ED4;FE2',
    ),
    from: 'A',
    to: 'F',
  },
];

/** A connected graph on a jittered grid. The same seed always gives the same graph. */
export function randomGraph(seed: number): GraphPreset {
  const rnd = mulberry32(seed);
  const cols = 4;
  const rows = 3;
  const nodes: GraphNode[] = [];
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      nodes.push({
        id: String.fromCharCode(65 + nodes.length),
        x: Math.round(130 + c * 245 + (rnd() - 0.5) * 80),
        y: Math.round(110 + r * 190 + (rnd() - 0.5) * 60),
      });
    }
  }
  const weight = () => 1 + Math.floor(rnd() * 12);
  const edges = new Map<string, GraphEdge>();
  const add = (i: number, j: number) => {
    const e = { from: nodes[i].id, to: nodes[j].id, w: weight() };
    edges.set(edgeId(e), e);
  };
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const i = c * rows + r;
      const canRight = c + 1 < cols;
      const canDown = r + 1 < rows;
      // The middle row is always joined left to right and every column is joined
      // to it, so the graph is connected whatever the dice say.
      if (canRight && (r === 1 || rnd() < 0.7)) add(i, i + rows);
      if (canDown) add(i, i + 1);
      if (canRight && canDown && rnd() < 0.25) add(i, i + rows + 1);
    }
  }
  return {
    id: 'random',
    name: 'Random',
    hint: 'A new graph every time.',
    graph: { directed: false, nodes, edges: [...edges.values()] },
    from: nodes[0].id,
    to: nodes[nodes.length - 1].id,
  };
}
