import { describe, expect, it } from 'vitest';
import { mulberry32 } from '@/lib/random';
import { A_STAR_CODE, heuristic, runAStar } from './aStar';
import { bellmanFord } from './bellmanFord';
import { BELLMAN_FORD_CODE, runBellmanFord } from './bellmanFordSteps';
import { BFS_CODE, runBfs } from './bfs';
import { decodeGraph } from './codec';
import { DFS_CODE_DIRECTED, DFS_CODE_UNDIRECTED, runDfs } from './dfs';
import { runDijkstra } from './dijkstra';
import {
  A_STAR_PRESETS,
  BELLMAN_FORD_PRESETS,
  BFS_PRESETS,
  DFS_PRESETS,
  KRUSKAL_PRESETS,
  randomDag,
  randomDirected,
  randomMap,
  randomNegative,
  TOPO_PRESETS,
} from './examples';
import { KRUSKAL_CODE, runKruskal } from './kruskal';
import { randomGraph } from './presets';
import { runTopoSort, TOPO_CODE } from './topoSort';
import { arcs, findEdge, type Graph, type GraphEdge, type NodeId } from './types';

const ids = (g: Graph) => g.nodes.map((n) => n.id);
const preset = (list: { id: string }[], id: string) => list.find((p) => p.id === id)!;

/** Small graphs of every shape: empty, one node, disconnected, negative weights. */
function smallGraph(seed: number, directed: boolean): Graph {
  const rnd = mulberry32(seed);
  const n = 1 + Math.floor(rnd() * 6);
  const nodes = Array.from({ length: n }, (_, i) => ({
    id: String.fromCharCode(65 + i),
    x: 100 + Math.round(rnd() * 800),
    y: 100 + Math.round(rnd() * 400),
  }));
  const edges: GraphEdge[] = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if (i === j || (!directed && j < i) || rnd() > 0.4) continue;
      const g = { directed, nodes, edges };
      if (findEdge(g, nodes[i].id, nodes[j].id)) continue;
      edges.push({ from: nodes[i].id, to: nodes[j].id, w: Math.floor(rnd() * 15) - 4 });
    }
  return { directed, nodes, edges };
}

/** Nodes reachable from `start`, by brute force over the arcs. */
function reachable(g: Graph, start: NodeId): Set<NodeId> {
  const seen = new Set([start]);
  for (let changed = true; changed;) {
    changed = false;
    for (const a of arcs(g))
      if (seen.has(a.from) && !seen.has(a.to)) {
        seen.add(a.to);
        changed = true;
      }
  }
  return seen;
}

/** Whether a node of `among` can reach itself again: a loop in a one-way graph. */
function hasDirectedLoop(g: Graph, among: Set<NodeId>): boolean {
  return [...among].some((v) =>
    g.edges.some((e) => e.from === v && reachable({ ...g, directed: true }, e.to).has(v)),
  );
}

const unit = (g: Graph): Graph => ({ ...g, edges: g.edges.map((e) => ({ ...e, w: 1 })) });

describe('runBfs', () => {
  it('finds the fewest edges, like Bellman-Ford with every weight 1', () => {
    for (let seed = 1; seed <= 150; seed++) {
      for (const g of [
        randomGraph(seed).graph,
        randomDirected(seed).graph,
        smallGraph(seed, seed % 2 === 0),
      ]) {
        const rnd = mulberry32(seed);
        const names = ids(g);
        const from = names[Math.floor(rnd() * names.length)];
        const to = names[Math.floor(rnd() * names.length)];
        const truth = bellmanFord(unit(g), from);
        if (truth.kind !== 'ok') throw new Error('unit weights have no negative loop');
        const last = runBfs(g, from, to).at(-1)!;
        if (truth.dist[to] === Infinity) {
          expect(last.kind).toBe('unreachable');
          continue;
        }
        expect(last.kind).toBe('done');
        expect(last.level[to]).toBe(truth.dist[to]);
        expect(last.path!.nodes).toHaveLength(truth.dist[to] + 1);
        last
          .path!.nodes.slice(1)
          .forEach((v, i) => expect(findEdge(g, last.path!.nodes[i], v)).toBeTruthy());
      }
    }
  });

  it('takes nodes level by level', () => {
    const { graph, from, to } = preset(BFS_PRESETS, 'levels') as (typeof BFS_PRESETS)[0];
    const steps = runBfs(graph, from, to);
    const last = steps.at(-1)!;
    const levels = last.done.map((v) => last.level[v]);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
  });

  it('handles start = finish and no route', () => {
    const { graph } = BFS_PRESETS[0];
    expect(runBfs(graph, 'A', 'A').at(-1)!.note).toContain('0 edges');
    const island = preset(BFS_PRESETS, 'island') as (typeof BFS_PRESETS)[0];
    expect(runBfs(island.graph, island.from, island.to).at(-1)!.kind).toBe('unreachable');
  });

  it('points only at lines that exist', () => {
    for (const p of BFS_PRESETS)
      for (const s of runBfs(p.graph, p.from, p.to))
        for (const l of s.lines) expect(BFS_CODE[l]).toBeDefined();
  });
});

describe('runDfs', () => {
  it('finds exactly the reachable nodes, and a back edge exactly when there is a loop', () => {
    for (let seed = 1; seed <= 200; seed++) {
      for (const g of [
        randomDirected(seed).graph,
        smallGraph(seed, true),
        smallGraph(seed, false),
        randomGraph(seed).graph,
      ]) {
        const start = g.nodes[0].id;
        const steps = runDfs(g, start);
        const last = steps.at(-1)!;
        const reach = reachable(g, start);
        expect(new Set(last.found)).toEqual(reach);
        expect(new Set(last.finished)).toEqual(reach);
        const loop = g.directed
          ? hasDirectedLoop(g, reach)
          : g.edges.filter((e) => reach.has(e.from)).length >= reach.size;
        expect(last.back.length > 0).toBe(loop);
        expect(last.note.includes('No back edge')).toBe(!loop);
        // Every loop a back edge names is a real one.
        for (const s of steps.filter((x) => x.kind === 'back')) {
          const nodes = s.loop!;
          expect(nodes[0]).toBe(nodes.at(-1));
          nodes.slice(1).forEach((v, i) => expect(findEdge(g, nodes[i], v)).toBeTruthy());
        }
      }
    }
  });

  it('gives a topological order on graphs without loops', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const g = randomDag(seed).graph;
      const last = runDfs(g, 'A').at(-1)!;
      const order = [...last.finished].reverse();
      for (const e of g.edges)
        if (order.includes(e.from)) expect(order.indexOf(e.from)).toBeLessThan(order.indexOf(e.to));
    }
  });

  it('does not call the edge back to the parent a loop', () => {
    const g = decodeGraph('u|A,100,100;B,300,100;C,500,100|AB1;BC1')!;
    const steps = runDfs(g, 'A');
    expect(steps.at(-1)!.back).toEqual([]);
    expect(steps.some((s) => s.kind === 'parent')).toBe(true);
  });

  it('calls a two-node loop with arrows a loop', () => {
    const g = decodeGraph('d|A,100,100;B,300,100|AB1;BA1')!;
    expect(runDfs(g, 'A').at(-1)!.back).toEqual(['BA']);
  });

  it('points only at lines that exist', () => {
    for (const p of DFS_PRESETS) {
      const code = p.graph.directed ? DFS_CODE_DIRECTED : DFS_CODE_UNDIRECTED;
      for (const s of runDfs(p.graph, p.from))
        for (const l of s.lines) expect(code[l]).toBeDefined();
    }
    expect(DFS_CODE_DIRECTED).toHaveLength(DFS_CODE_UNDIRECTED.length);
  });
});

describe('runAStar', () => {
  it('agrees with Dijkstra when no weight is below zero', () => {
    for (let seed = 1; seed <= 200; seed++) {
      for (const { graph, from, to } of [randomMap(seed), randomGraph(seed)]) {
        const last = runAStar(graph, from, to).at(-1)!;
        const dijkstra = runDijkstra(graph, from, to).at(-1)!;
        expect(last.heuristic.safe).toBe(true);
        expect(last.kind).toBe('done');
        expect(last.g[to]).toBeCloseTo(dijkstra.dist[to]);
        expect(last.closed.length).toBeLessThanOrEqual(dijkstra.done.length + 1);
      }
    }
  });

  it('uses an h that never overestimates on positive graphs', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const { graph, to } = randomMap(seed);
      const { h } = heuristic(graph, to);
      for (const { id } of graph.nodes) {
        const truth = bellmanFord(graph, id);
        if (truth.kind !== 'ok') throw new Error('no negative edges here');
        expect(h[id]).toBeLessThanOrEqual(truth.dist[to] + 1e-9);
      }
    }
  });

  it('closes far fewer nodes than Dijkstra on the open field', () => {
    const { graph, from, to } = A_STAR_PRESETS[0];
    const last = runAStar(graph, from, to).at(-1)!;
    expect(last.kind).toBe('done');
    expect(last.closed.length * 2).toBeLessThan(last.dijkstraClosed);
    expect(last.note).toContain(`Dijkstra closes ${last.dijkstraClosed}`);
  });

  it('says so when h can overestimate and the answer is wrong', () => {
    const { graph, from, to } = preset(A_STAR_PRESETS, 'negative') as (typeof A_STAR_PRESETS)[0];
    const steps = runAStar(graph, from, to);
    expect(steps[0].note).toContain('can overestimate');
    expect(steps.at(-1)!.kind).toBe('wrong');
    expect(steps.at(-1)!.note).toContain('A → C → B → D costs 11');
  });

  it('never calls an answer done when it is wrong', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const g = smallGraph(seed, true);
      const [from, to] = [g.nodes[0].id, g.nodes.at(-1)!.id];
      const last = runAStar(g, from, to).at(-1)!;
      if (last.kind !== 'done') continue;
      const truth = bellmanFord(g, from);
      if (truth.kind === 'ok') expect(last.g[to]).toBeCloseTo(truth.dist[to]);
    }
  });

  it('points only at lines that exist', () => {
    for (const p of A_STAR_PRESETS)
      for (const s of runAStar(p.graph, p.from, p.to))
        for (const l of s.lines) expect(A_STAR_CODE[l]).toBeDefined();
  });
});

describe('runBellmanFord', () => {
  it('agrees with the plain Bellman-Ford, negative loops included', () => {
    let loops = 0;
    for (let seed = 1; seed <= 300; seed++) {
      for (const g of [randomNegative(seed).graph, smallGraph(seed, seed % 3 === 0)]) {
        const [from, to] = [g.nodes[0].id, g.nodes.at(-1)!.id];
        const steps = runBellmanFord(g, from, to);
        const last = steps.at(-1)!;
        const truth = bellmanFord(g, from);
        if (truth.kind === 'negative-cycle') {
          loops++;
          expect(last.kind).toBe('cycle');
          const { nodes, total } = last.loop!;
          expect(total).toBeLessThan(0);
          expect(nodes[0]).toBe(nodes.at(-1));
          expect(new Set(nodes.slice(1)).size).toBe(nodes.length - 1);
          const sum = nodes
            .slice(1)
            .reduce((s, v, i) => s + arcs(g).find((a) => a.from === nodes[i] && a.to === v)!.w, 0);
          expect(sum).toBe(total);
          expect(reachable(g, from).has(nodes[0])).toBe(true);
        } else {
          expect(last.dist[to]).toBe(truth.dist[to]);
          expect(last.kind).toBe(truth.dist[to] === Infinity ? 'unreachable' : 'done');
        }
        expect(Math.max(...steps.map((s) => s.round))).toBeLessThanOrEqual(g.nodes.length - 1);
      }
    }
    expect(loops).toBeGreaterThan(10);
  });

  it('ignores a negative loop it cannot reach', () => {
    const g = decodeGraph('d|A,100,100;B,300,100;C,100,300;D,300,300|AB1;CD-5;DC1')!;
    expect(runBellmanFord(g, 'A', 'B').at(-1)!.kind).toBe('done');
  });

  it('shows each example as promised', () => {
    const [negative, loop, chain] = BELLMAN_FORD_PRESETS;
    expect(runBellmanFord(negative.graph, negative.from, negative.to).at(-1)!.note).toContain(
      'A → B → C → D costs 2',
    );
    const loopEnd = runBellmanFord(loop.graph, loop.from, loop.to).at(-1)!;
    expect(loopEnd.kind).toBe('cycle');
    expect(new Set(loopEnd.loop!.nodes)).toEqual(new Set(['D', 'E', 'F']));
    const chainSteps = runBellmanFord(chain.graph, chain.from, chain.to);
    expect(chainSteps.filter((s) => s.kind === 'round')).toHaveLength(4);
    expect(chainSteps.some((s) => s.kind === 'early')).toBe(false);
  });

  it('stops early once a round changes nothing', () => {
    const steps = runBellmanFord(randomGraph(5).graph, 'A', 'L');
    expect(steps.some((s) => s.kind === 'early')).toBe(true);
  });

  it('points only at lines that exist', () => {
    for (const p of BELLMAN_FORD_PRESETS)
      for (const s of runBellmanFord(p.graph, p.from, p.to))
        for (const l of s.lines) expect(BELLMAN_FORD_CODE[l]).toBeDefined();
  });
});

describe('runTopoSort', () => {
  it('puts every node before the nodes it points at', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const g = randomDag(seed).graph;
      const last = runTopoSort(g).at(-1)!;
      expect(last.kind).toBe('done');
      expect([...last.order].sort()).toEqual(ids(g).sort());
      for (const e of g.edges)
        expect(last.order.indexOf(e.from)).toBeLessThan(last.order.indexOf(e.to));
    }
  });

  it('reports a real loop exactly when there is one', () => {
    for (let seed = 1; seed <= 200; seed++) {
      for (const g of [randomDirected(seed).graph, smallGraph(seed, true)]) {
        const last = runTopoSort(g).at(-1)!;
        expect(last.kind === 'cycle').toBe(hasDirectedLoop(g, new Set(ids(g))));
        if (last.kind === 'done') {
          for (const e of g.edges)
            expect(last.order.indexOf(e.from)).toBeLessThan(last.order.indexOf(e.to));
          continue;
        }
        const { nodes } = last.loop!;
        expect(nodes[0]).toBe(nodes.at(-1));
        nodes
          .slice(1)
          .forEach((v, i) =>
            expect(g.edges.some((e) => e.from === nodes[i] && e.to === v)).toBe(true),
          );
      }
    }
  });

  it('shows each example as promised', () => {
    expect(runTopoSort(TOPO_PRESETS[0].graph).at(-1)!.kind).toBe('done');
    const loop = runTopoSort(TOPO_PRESETS[1].graph).at(-1)!;
    expect(loop.kind).toBe('cycle');
    expect(loop.note).toContain('C → D → F → C');
  });

  it('points only at lines that exist', () => {
    for (const p of TOPO_PRESETS)
      for (const s of runTopoSort(p.graph))
        for (const l of s.lines) expect(TOPO_CODE[l]).toBeDefined();
  });
});

/** Prim's algorithm from every unvisited node: the cheapest forest, as a referee. */
function primTotal(g: Graph): number {
  const seen = new Set<NodeId>();
  let total = 0;
  for (const { id } of g.nodes) {
    if (seen.has(id)) continue;
    seen.add(id);
    for (;;) {
      let best: GraphEdge | null = null;
      for (const e of g.edges)
        if (seen.has(e.from) !== seen.has(e.to) && (!best || e.w < best.w)) best = e;
      if (!best) break;
      seen.add(best.from);
      seen.add(best.to);
      total += best.w;
    }
  }
  return total;
}

/** Tries every set of edges: the cheapest one without a loop that joins as much as the graph. */
function bruteTotal(g: Graph): number {
  const pieces = (edges: GraphEdge[]) => {
    const p: Record<string, string> = {};
    const find = (x: string): string => (p[x] === x ? x : find(p[x]));
    for (const { id } of g.nodes) p[id] = id;
    let loops = false;
    for (const e of edges) {
      const [a, b] = [find(e.from), find(e.to)];
      if (a === b) loops = true;
      else p[a] = b;
    }
    return { count: new Set(g.nodes.map((n) => find(n.id))).size, loops };
  };
  const need = pieces(g.edges).count;
  let best = Infinity;
  for (let mask = 0; mask < 1 << g.edges.length; mask++) {
    const chosen = g.edges.filter((_, i) => mask & (1 << i));
    const { count, loops } = pieces(chosen);
    if (!loops && count === need)
      best = Math.min(
        best,
        chosen.reduce((s, e) => s + e.w, 0),
      );
  }
  return best;
}

describe('runKruskal', () => {
  it("matches Prim's total on random graphs", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const g = randomGraph(seed).graph;
      const last = runKruskal(g).at(-1)!;
      expect(last.total).toBe(primTotal(g));
      expect(last.tree).toHaveLength(g.nodes.length - 1);
    }
  });

  it('matches every possible set of edges on small graphs', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const g = smallGraph(seed, false);
      if (g.edges.length > 12) continue;
      expect(runKruskal(g).at(-1)!.total).toBe(bruteTotal(g));
    }
  });

  it('skips only edges whose ends are already joined, and keeps ranks small', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const g = randomGraph(seed).graph;
      const steps = runKruskal(g);
      for (const s of steps) {
        const ranks = Object.values(s.rank);
        expect(Math.max(...ranks)).toBeLessThanOrEqual(Math.log2(g.nodes.length));
        if (s.kind === 'skip') expect(s.note).toContain('already lead to the same root');
      }
    }
  });

  it('says when the answer is a forest', () => {
    const last = runKruskal(KRUSKAL_PRESETS[1].graph).at(-1)!;
    expect(last.note).toContain('2 pieces');
    expect(last.tree).toHaveLength(KRUSKAL_PRESETS[1].graph.nodes.length - 2);
  });

  it('handles a single node', () => {
    const g = decodeGraph('u|A,100,100|')!;
    expect(runKruskal(g).at(-1)!.note).toContain('One node');
  });

  it('points only at lines that exist', () => {
    for (const p of KRUSKAL_PRESETS)
      for (const s of runKruskal(p.graph))
        for (const l of s.lines) expect(KRUSKAL_CODE[l]).toBeDefined();
  });
});
