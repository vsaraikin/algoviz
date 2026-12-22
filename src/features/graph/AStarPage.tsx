import { PanelSection } from '@/components/Workbench';
import { A_STAR_CODE, fmt, runAStar, type AStarStep } from '@/engine/graph/aStar';
import { A_STAR_PRESETS, randomMap } from '@/engine/graph/examples';
import type { Graph } from '@/engine/graph/types';
import { Chips, NodeTable } from './Chips';
import { GraphAlgorithmPage } from './GraphAlgorithmPage';
import { paintEdges, treeEdges, type CanvasView, type NodeLook } from './view';

const lookOf = (step: AStarStep, id: string): NodeLook =>
  step.current === id
    ? 'current'
    : step.closed.includes(id)
      ? 'done'
      : step.open.some((o) => o.v === id)
        ? 'queued'
        : 'unseen';

function aStarView(g: Graph, step: AStarStep, finish: string): CanvasView {
  const nodes: CanvasView['nodes'] = {};
  for (const { id } of g.nodes) nodes[id] = { look: lookOf(step, id), label: fmt(step.g[id]) };
  const at = step.current;
  return {
    nodes,
    edges: paintEdges(
      ['tree', treeEdges(g, step.prev)],
      ['looking', step.edge ? [step.edge] : []],
      ['path', step.path?.edges],
    ),
    guide:
      at && at !== finish && !step.path
        ? { from: at, to: finish, label: `h ${fmt(step.heuristic.h[at])}` }
        : null,
  };
}

function AStarPanel({ step }: { step: AStarStep }) {
  const { h, k } = step.heuristic;
  const seen = new Map<string, number>();
  const open = step.open.map((o) => {
    const base = `${o.v}-${o.f}`;
    const copy = seen.get(base) ?? 0;
    seen.set(base, copy + 1);
    const stale = o.g > step.g[o.v] || step.closed.includes(o.v);
    return { ...o, key: `${base}-${copy}`, stale };
  });
  const finished = step.kind === 'done' || step.kind === 'wrong' || step.kind === 'unreachable';
  return (
    <>
      <PanelSection title="Open set, lowest f first">
        <Chips
          items={open.map((o) => ({
            key: o.key,
            tone: o.stale ? 'stale' : 'queued',
            extra: o.stale ? 'old entry' : undefined,
            label: (
              <>
                {o.v} <span className="font-normal">f {fmt(o.f)}</span>
              </>
            ),
          }))}
        />
      </PanelSection>
      <PanelSection title="Nodes closed">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm tabular-nums">
          <dt className="text-muted">A*</dt>
          <dd className="font-semibold">
            {step.closed.length}
            {!finished && <span className="font-normal text-muted"> so far</span>}
          </dd>
          <dt className="text-muted">Dijkstra</dt>
          <dd className="font-semibold">
            {step.dijkstraClosed}
            <span className="font-normal text-muted"> on the same graph</span>
          </dd>
        </dl>
      </PanelSection>
      <PanelSection title="g, h and f for each node">
        <p className="mb-2 text-sm text-pretty text-muted">
          h = {k.toPrecision(2)} × the straight-line distance to the finish.{' '}
          {k === 0
            ? 'No edge costs more than 0, so k is 0.'
            : `${k.toPrecision(2)} is the lowest weight per unit of length of any edge that costs more than 0.`}
        </p>
        <NodeTable
          head={['Node', 'g', 'h', 'f', 'Came from', 'Closed']}
          rows={Object.keys(step.g)
            .sort()
            .map((id) => ({
              key: id,
              strong: step.current === id,
              cells: [
                id,
                fmt(step.g[id]),
                fmt(h[id]),
                fmt(step.g[id] + h[id]),
                step.prev[id] ?? '–',
                step.closed.includes(id) ? 'yes' : '',
              ],
            }))}
        />
      </PanelSection>
    </>
  );
}

export default function AStarPage() {
  return (
    <GraphAlgorithmPage
      title="A* search"
      summary={({ to }) =>
        `Dijkstra with a guess. Each node gets f = g + h: the cost so far plus a straight-line guess of the cost left to ${to}. Taking the lowest f first leads towards the finish, and while h never overestimates the answer is still the cheapest.`
      }
      presets={A_STAR_PRESETS}
      random={randomMap}
      run={({ graph, from, to }) => runAStar(graph, from, to)}
      view={(step, doc) => aStarView(doc.graph, step, doc.to)}
      code={() => A_STAR_CODE}
      codeLabel="A* in Python"
      panel={(step) => <AStarPanel step={step} />}
      legend={[
        { node: 'queued', name: 'in the open set' },
        { node: 'current', name: 'being processed' },
        { node: 'done', name: 'closed' },
      ]}
      legendNote="The number next to a node is g, the best cost so far. The dotted line is the straight line that h measures."
      lookNames={{
        unseen: 'not reached yet',
        queued: 'in the open set',
        done: 'closed',
        current: 'being processed',
        cycle: 'on a loop',
      }}
      labelName="g"
      usesPositions
    />
  );
}
