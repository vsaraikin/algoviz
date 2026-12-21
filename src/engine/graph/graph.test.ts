import { describe, expect, it } from 'vitest';
import { bellmanFord } from './bellmanFord';
import { decodeGraph, encodeGraph } from './codec';
import { DIJKSTRA_CODE, runDijkstra } from './dijkstra';
import { GRAPH_PRESETS, randomGraph } from './presets';

const preset = (id: string) => GRAPH_PRESETS.find((p) => p.id === id)!;

describe('runDijkstra', () => {
  it('agrees with Bellman-Ford on 200 random graphs', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { graph, from, to } = randomGraph(seed);
      const last = runDijkstra(graph, from, to).at(-1)!;
      const truth = bellmanFord(graph, from);
      if (truth.kind !== 'ok') throw new Error('random graphs have no negative cycles');
      expect(last.kind).toBe('done');
      expect(last.dist[to]).toBe(truth.dist[to]);
    }
  });

  it('returns a path whose edges add up to the distance', () => {
    const { graph, from, to } = preset('detour');
    const last = runDijkstra(graph, from, to).at(-1)!;
    const total = last.path!.edges.reduce(
      (sum, id) => sum + graph.edges.find((e) => e.from + e.to === id)!.w,
      0,
    );
    expect(total).toBe(last.dist[to]);
    expect(last.path!.nodes[0]).toBe(from);
    expect(last.path!.nodes.at(-1)).toBe(to);
  });

  it('reports the wrong answer on a negative edge', () => {
    const { graph, from, to } = preset('negative');
    const last = runDijkstra(graph, from, to).at(-1)!;
    expect(last.kind).toBe('wrong');
    expect(last.dist[to]).toBe(3);
    expect(last.note).toContain('A → B → C → D costs 2');
  });

  it('says so when the finish cannot be reached', () => {
    const { graph, from, to } = preset('island');
    expect(runDijkstra(graph, from, to).at(-1)!.kind).toBe('unreachable');
  });

  it('handles start and finish being the same node', () => {
    const { graph } = preset('detour');
    const last = runDijkstra(graph, 'A', 'A').at(-1)!;
    expect(last.kind).toBe('done');
    expect(last.path!.nodes).toEqual(['A']);
  });

  it('ignores a negative loop that has no way to the finish', () => {
    const g = decodeGraph('d|A,100,100;B,300,100;C,100,300;D,300,300|AB1;AC1;CD-5;DC1')!;
    const last = runDijkstra(g, 'A', 'B').at(-1)!;
    expect(last.kind).toBe('done');
    expect(last.dist.B).toBe(1);
  });

  it('calls a distance final only when no edge is below zero', () => {
    const settle = (id: string) => {
      const { graph, from, to } = preset(id);
      return runDijkstra(graph, from, to).filter((s) => s.kind === 'settle')[1].note;
    };
    expect(settle('detour')).toContain('is final');
    expect(settle('negative')).toContain('only safe when');
  });

  it('treats an undirected negative edge as a negative cycle', () => {
    const g = decodeGraph('u|A,100,100;B,300,100;C,500,100|AB5;BC-1')!;
    expect(runDijkstra(g, 'A', 'C').at(-1)!.note).toContain('loop');
  });

  it('points only at lines that exist, and records independent snapshots', () => {
    for (const p of GRAPH_PRESETS) {
      const steps = runDijkstra(p.graph, p.from, p.to);
      for (const s of steps) for (const l of s.lines) expect(DIJKSTRA_CODE[l]).toBeTruthy();
      expect(steps[0].done).toEqual([]);
      expect(steps[0].dist[p.to]).toBe(Infinity);
    }
  });
});

describe('graph links', () => {
  it('survives a round trip', () => {
    for (const p of [...GRAPH_PRESETS, randomGraph(3)])
      expect(decodeGraph(encodeGraph(p.graph))).toEqual(p.graph);
  });

  it.each([
    ['nothing', ''],
    ['no nodes', 'u||'],
    ['unknown kind', 'x|A,100,100|'],
    ['duplicate node', 'u|A,100,100;A,200,200|'],
    ['edge to a missing node', 'u|A,100,100|AB3'],
    ['self loop', 'u|A,100,100|AA3'],
    ['same undirected edge twice', 'u|A,100,100;B,200,200|AB3;BA4'],
    ['script in a label', 'u|<b>,100,100|'],
  ])('rejects %s', (_, text) => expect(decodeGraph(text)).toBeNull());

  it('pulls nodes back inside the canvas', () => {
    expect(decodeGraph('u|A,9999,0|')!.nodes[0]).toEqual({ id: 'A', x: 950, y: 50 });
  });
});
