import {
  clampToWorld,
  findEdge,
  MAX_NODES,
  MAX_WEIGHT,
  type Graph,
  type GraphEdge,
  type GraphNode,
} from './types';

/** "u|A,90,300;B,280,120|AB4;BC-2": kind, nodes, edges. */
export function encodeGraph(g: Graph): string {
  const nodes = g.nodes.map((n) => `${n.id},${n.x},${n.y}`).join(';');
  const edges = g.edges.map((e) => `${e.from}${e.to}${e.w}`).join(';');
  return `${g.directed ? 'd' : 'u'}|${nodes}|${edges}`;
}

/** Links are untrusted input: anything malformed returns null instead of a half-read graph. */
export function decodeGraph(text: string): Graph | null {
  const parts = text.split('|');
  if (parts.length !== 3 || !/^[du]$/.test(parts[0])) return null;
  const directed = parts[0] === 'd';

  const nodes: GraphNode[] = [];
  const seen = new Set<string>();
  for (const chunk of parts[1].split(';').filter(Boolean)) {
    const m = /^([A-Z]),(\d{1,4}),(\d{1,4})$/.exec(chunk);
    if (!m || seen.has(m[1]) || nodes.length === MAX_NODES) return null;
    seen.add(m[1]);
    nodes.push({ id: m[1], ...clampToWorld(Number(m[2]), Number(m[3])) });
  }
  if (nodes.length === 0) return null;

  const edges: GraphEdge[] = [];
  for (const chunk of parts[2].split(';').filter(Boolean)) {
    const m = /^([A-Z])([A-Z])(-?\d{1,2})$/.exec(chunk);
    if (!m || m[1] === m[2] || !seen.has(m[1]) || !seen.has(m[2])) return null;
    if (findEdge({ directed, nodes, edges }, m[1], m[2])) return null;
    const w = Number(m[3]);
    if (Math.abs(w) > MAX_WEIGHT) return null;
    edges.push({ from: m[1], to: m[2], w: w === 0 ? 0 : w });
  }
  return { directed, nodes, edges };
}
