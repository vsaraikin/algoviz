import { motion } from 'motion/react';
import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import type { DijkstraStep } from '@/engine/graph/dijkstra';
import {
  edgeId,
  findEdge,
  WORLD,
  type GraphEdge,
  type GraphNode,
  type NodeId,
} from '@/engine/graph/types';
import { useMediaQuery } from '@/lib/useMediaQuery';
import type { Doc, EditorAction } from './editor';
import { DOWN, freeAngle, UP } from './labels';

export type Tool = 'move' | 'node' | 'edge';
/** A connection being made: one end is chosen, the other is not. */
export type Link = { from: NodeId; x: number; y: number; pointer: boolean } | null;
export type Selection =
  { type: 'node'; id: NodeId } | { type: 'edge'; from: NodeId; to: NodeId } | null;

interface Props {
  doc: Doc;
  step: DijkstraStep;
  tool: Tool;
  selection: Selection;
  onSelect: (s: Selection) => void;
  link: Link;
  setLink: (l: Link) => void;
  dispatch: (a: EditorAction) => void;
}

const R = 27;
const formatDistance = (d: number) => (d === Infinity ? '∞' : d < 0 ? `−${-d}` : String(d));

type NodeLook = 'unseen' | 'queued' | 'done' | 'current';

const LOOK: Record<NodeLook, { fill: string; text: string; stroke: string }> = {
  unseen: { fill: 'var(--stage)', text: 'var(--ink)', stroke: 'var(--muted)' },
  queued: { fill: 'var(--yellow)', text: 'var(--on-yellow)', stroke: 'var(--yellow-line)' },
  done: { fill: 'var(--blue)', text: 'var(--on-blue)', stroke: 'var(--blue)' },
  current: { fill: 'var(--red)', text: 'var(--on-red)', stroke: 'var(--red)' },
};
const LOOK_NAME: Record<NodeLook, string> = {
  unseen: 'not reached yet',
  queued: 'in the heap',
  done: 'finished',
  current: 'being processed',
};

/** A point next to a node. Wide text needs more room on the sides than above and below. */
function around(angle: number, halfWidth: number) {
  const a = (angle * Math.PI) / 180;
  return { x: Math.cos(a) * (R + 10 + halfWidth), y: Math.sin(a) * (R + 21) };
}

export function GraphCanvas({
  doc,
  step,
  tool,
  selection,
  onSelect,
  link,
  setLink,
  dispatch,
}: Props) {
  const { graph, from, to } = doc;
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: NodeId; moved: boolean; startX: number; startY: number } | null>(null);
  // On a phone held upright the picture is turned, so nodes stay large enough to touch.
  const upright = useMediaQuery('(max-width: 640px)');
  const width = upright ? WORLD.height : WORLD.width;
  const height = upright ? WORLD.width : WORLD.height;
  const view = (p: { x: number; y: number }) => (upright ? { x: p.y, y: p.x } : { x: p.x, y: p.y });

  const toWorld = (e: { clientX: number; clientY: number }) => {
    const m = svg.current!.getScreenCTM()!.inverse();
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return upright ? { x: p.y, y: p.x } : { x: p.x, y: p.y };
  };
  const nodeAt = (p: { x: number; y: number }) =>
    graph.nodes.find((n) => Math.hypot(n.x - p.x, n.y - p.y) <= R + 8);

  const connect = (a: NodeId, b: NodeId) => {
    if (a === b) return;
    dispatch({ type: 'connect', from: a, to: b });
    const existing = findEdge(graph, a, b);
    onSelect({ type: 'edge', from: existing?.from ?? a, to: existing?.to ?? b });
  };

  const onCanvasDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    if (tool === 'node') {
      const p = toWorld(e);
      const inside = p.x >= 0 && p.x <= WORLD.width && p.y >= 0 && p.y <= WORLD.height;
      if (inside && !nodeAt(p)) dispatch({ type: 'add-node', ...p });
      return;
    }
    onSelect(null);
    setLink(null);
  };
  const onNodeDown = (e: PointerEvent, n: GraphNode) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    svg.current!.setPointerCapture(e.pointerId);
    if (tool === 'edge') {
      const p = toWorld(e);
      // Works both ways: drag from node to node, or tap one and then the other.
      if (link && link.from !== n.id) {
        connect(link.from, n.id);
        setLink(null);
      } else setLink({ from: n.id, ...p, pointer: true });
      return;
    }
    onSelect({ type: 'node', id: n.id });
    drag.current = { id: n.id, moved: false, startX: e.clientX, startY: e.clientY };
  };
  const onMove = (e: PointerEvent) => {
    if (link?.pointer) {
      setLink({ ...link, ...toWorld(e) });
      return;
    }
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 4) return;
    dispatch({ type: 'move-node', id: d.id, ...toWorld(e), begin: !d.moved });
    d.moved = true;
  };
  const onUp = (e: PointerEvent) => {
    drag.current = null;
    if (!link?.pointer) return;
    const target = nodeAt(toWorld(e));
    if (target && target.id !== link.from) {
      connect(link.from, target.id);
      setLink(null);
    } else if (target) setLink({ ...link, pointer: false });
    else setLink(null);
  };

  const onNodeKey = (e: KeyboardEvent, n: GraphNode) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (tool !== 'edge') onSelect({ type: 'node', id: n.id });
      else if (link) {
        connect(link.from, n.id);
        setLink(null);
      } else setLink({ from: n.id, x: n.x, y: n.y, pointer: false });
      return;
    }
    const by = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[
      e.key
    ];
    if (!by || !e.shiftKey) return;
    e.preventDefault();
    const [dx, dy] = upright ? [by[1], by[0]] : by;
    dispatch({ type: 'move-node', id: n.id, x: n.x + dx, y: n.y + dy, begin: true });
  };

  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const lookOf = (id: NodeId): NodeLook =>
    step.current === id
      ? 'current'
      : step.done.includes(id)
        ? 'done'
        : step.heap.some((h) => h.v === id)
          ? 'queued'
          : 'unseen';

  const edgeShape = (e: GraphEdge) => {
    const a = view(byId.get(e.from)!);
    const b = view(byId.get(e.to)!);
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / len;
    const ny = (b.x - a.x) / len;
    // Two opposite arrows would lie on top of each other, so each one bends away.
    const paired = graph.directed && graph.edges.some((o) => o.from === e.to && o.to === e.from);
    const bend = paired ? 46 : 0;
    const c = { x: (a.x + b.x) / 2 + nx * bend, y: (a.y + b.y) / 2 + ny * bend };
    const trim = (p: { x: number; y: number }, by: number) => {
      const d = Math.hypot(c.x - p.x, c.y - p.y) || 1;
      return { x: p.x + ((c.x - p.x) / d) * by, y: p.y + ((c.y - p.y) / d) * by };
    };
    const s = trim(a, R);
    const t = trim(b, graph.directed ? R + 5 : R);
    return {
      d: `M${s.x} ${s.y}Q${c.x} ${c.y} ${t.x} ${t.y}`,
      label: { x: (a.x + b.x) / 4 + c.x / 2, y: (a.y + b.y) / 4 + c.y / 2 },
    };
  };

  const treeEdges = new Set<string>();
  for (const [v, u] of Object.entries(step.prev)) {
    const e = u && findEdge(graph, u, v);
    if (e) treeEdges.add(edgeId(e));
  }

  return (
    <svg
      ref={svg}
      viewBox={`0 0 ${width} ${height}`}
      role="group"
      aria-label={`Graph with ${graph.nodes.length} nodes and ${graph.edges.length} edges`}
      className="block h-full w-full touch-pan-y select-none"
      style={{ cursor: tool === 'node' ? 'copy' : tool === 'edge' ? 'crosshair' : undefined }}
      onPointerDown={onCanvasDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={() => {
        drag.current = null;
        setLink(null);
      }}
    >
      <defs>
        {(['muted', 'ink', 'red', 'blue'] as const).map((c) => (
          <marker
            key={c}
            id={`arrow-${c}`}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerUnits="userSpaceOnUse"
            markerWidth="17"
            markerHeight="17"
            orient="auto"
          >
            <path d="M0 0.5 10 5 0 9.5z" fill={`var(--${c})`} />
          </marker>
        ))}
      </defs>
      {/* The board. Nodes can't leave it, so its edge is worth showing. */}
      <rect
        x={1}
        y={1}
        width={width - 2}
        height={height - 2}
        rx={16}
        fill="none"
        stroke="var(--line)"
        strokeWidth={1.5}
        strokeDasharray={tool === 'move' ? undefined : '8 6'}
      />

      {graph.edges.map((e) => {
        const id = edgeId(e);
        const { d, label } = edgeShape(e);
        const onPath = step.path?.edges.includes(id) ?? false;
        const looking = step.edge === id;
        const selected =
          selection?.type === 'edge' && selection.from === e.from && selection.to === e.to;
        const color = onPath || looking ? 'red' : treeEdges.has(id) ? 'blue' : 'muted';
        const select = () => onSelect({ type: 'edge', from: e.from, to: e.to });
        return (
          <g
            key={id}
            role="button"
            tabIndex={0}
            aria-label={`Edge ${e.from} to ${e.to}, weight ${e.w}`}
            className="group"
            onPointerDown={(ev) => {
              if (tool !== 'move') return;
              ev.stopPropagation();
              select();
            }}
            onKeyDown={(ev) => {
              if (ev.key !== 'Enter' && ev.key !== ' ') return;
              ev.preventDefault();
              select();
            }}
          >
            <path d={d} fill="none" stroke="transparent" strokeWidth={22} />
            <path
              d={d}
              fill="none"
              stroke={`var(--${color})`}
              strokeWidth={onPath ? 8 : looking ? 6 : treeEdges.has(id) ? 4 : 2}
              strokeDasharray={looking && !onPath ? '14 7' : undefined}
              markerEnd={graph.directed ? `url(#arrow-${color})` : undefined}
              className="transition-[stroke,stroke-width] duration-200"
            />
            <g transform={`translate(${label.x} ${label.y})`}>
              <rect
                x={-19}
                y={-15}
                width={38}
                height={30}
                rx={8}
                fill={looking ? 'var(--red)' : 'var(--stage)'}
                stroke={selected ? 'var(--ink)' : 'transparent'}
                strokeWidth={2.5}
                className="group-hover:stroke-muted group-focus-visible:stroke-ink"
              />
              <text
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={20}
                fontWeight={600}
                fill={looking ? 'var(--on-red)' : 'var(--ink)'}
              >
                {formatDistance(e.w)}
              </text>
            </g>
          </g>
        );
      })}

      {link && (
        <line
          x1={view(byId.get(link.from)!).x}
          y1={view(byId.get(link.from)!).y}
          x2={view(link).x}
          y2={view(link).y}
          stroke="var(--ink)"
          strokeWidth={3}
          strokeDasharray="6 6"
          pointerEvents="none"
        />
      )}

      {graph.nodes.map((n) => {
        const p = view(n);
        const look = lookOf(n.id);
        const { fill, text, stroke } = LOOK[look];
        const selected =
          (selection?.type === 'node' && selection.id === n.id) || link?.from === n.id;
        const tag =
          n.id === from && n.id === to
            ? 'start, finish'
            : n.id === from
              ? 'start'
              : n.id === to
                ? 'finish'
                : null;
        const d = step.dist[n.id];
        const edgeAngles = graph.edges.flatMap((e) => {
          const other = e.from === n.id ? e.to : e.to === n.id ? e.from : null;
          if (!other) return [];
          const o = view(byId.get(other)!);
          return [(Math.atan2(o.y - p.y, o.x - p.x) * 180) / Math.PI];
        });
        const distanceAngle = freeAngle(edgeAngles, UP);
        const distanceAt = around(distanceAngle, 12);
        const tagAt =
          tag && around(freeAngle([...edgeAngles, distanceAngle], DOWN), tag.length * 5);
        return (
          <g
            key={n.id}
            id={`node-${n.id}`}
            transform={`translate(${p.x} ${p.y})`}
            role="button"
            tabIndex={0}
            aria-label={`Node ${n.id}${tag ? `, ${tag}` : ''}, distance ${d === Infinity ? 'unknown' : d}, ${LOOK_NAME[look]}`}
            className="group touch-none"
            onPointerDown={(e) => onNodeDown(e, n)}
            onKeyDown={(e) => onNodeKey(e, n)}
          >
            <circle
              r={R + 6}
              fill="none"
              stroke={selected ? 'var(--ink)' : 'transparent'}
              strokeWidth={2.5}
              className="group-hover:stroke-muted group-focus-visible:stroke-ink"
            />
            {/* Finished nodes get a second ring, heap nodes a dashed one. */}
            <circle
              r={R}
              fill={fill}
              stroke={stroke}
              strokeWidth={2.5}
              className="transition-[fill,stroke] duration-200"
            />
            {look === 'queued' && (
              <circle r={R - 5} fill="none" stroke={text} strokeWidth={1.5} strokeDasharray="4 4" />
            )}
            {look === 'done' && <circle r={R - 5} fill="none" stroke={text} strokeWidth={1.5} />}
            <text
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={22}
              fontWeight={700}
              fill={text}
            >
              {n.id}
            </text>
            <g transform={`translate(${distanceAt.x} ${distanceAt.y})`} pointerEvents="none">
              <motion.text
                key={formatDistance(d)}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={22}
                fontWeight={700}
                fill={d === Infinity ? 'var(--muted)' : 'var(--ink)'}
                stroke="var(--stage)"
                strokeWidth={6}
                paintOrder="stroke"
              >
                {formatDistance(d)}
              </motion.text>
            </g>
            {tagAt && (
              <text
                x={tagAt.x}
                y={tagAt.y}
                pointerEvents="none"
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={20}
                fontWeight={600}
                fill="var(--ink)"
                stroke="var(--stage)"
                strokeWidth={6}
                paintOrder="stroke"
              >
                {tag}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
