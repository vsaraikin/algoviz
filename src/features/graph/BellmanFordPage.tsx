import { PanelSection } from '@/components/Workbench';
import {
  BELLMAN_FORD_CODE,
  runBellmanFord,
  type BellmanFordStep,
} from '@/engine/graph/bellmanFordSteps';
import { BELLMAN_FORD_PRESETS, randomNegative } from '@/engine/graph/examples';
import { arcs, arrow, type Graph } from '@/engine/graph/types';
import { cn } from '@/lib/utils';
import { NodeTable } from './Chips';
import { GraphAlgorithmPage } from './GraphAlgorithmPage';
import { formatNumber, paintEdges, treeEdges, type CanvasView, type NodeLook } from './view';

function lookOf(step: BellmanFordStep, id: string): NodeLook {
  if (step.loop?.nodes.includes(id)) return 'cycle';
  if (step.walker === id) return 'current';
  if (step.dist[id] === Infinity) return 'unseen';
  return step.final ? 'done' : 'queued';
}

function bellmanFordView(g: Graph, step: BellmanFordStep): CanvasView {
  const list = arcs(g);
  const nodes: CanvasView['nodes'] = {};
  for (const { id } of g.nodes)
    nodes[id] = { look: lookOf(step, id), label: formatNumber(step.dist[id]) };
  // The final check looks at every edge at once, which would paint the whole graph red.
  const checking = step.checking.length < list.length ? step.checking.map((i) => list[i].edge) : [];
  return {
    nodes,
    edges: paintEdges(
      ['tree', treeEdges(g, step.prev)],
      ['looking', checking],
      ['path', step.path?.edges],
      ['cycle', step.loop?.edges],
    ),
  };
}

function BellmanFordPanel({ step, graph }: { step: BellmanFordStep; graph: Graph }) {
  const list = arcs(graph);
  const link = arrow(graph);
  const n = graph.nodes.length;
  return (
    <>
      <PanelSection title="Round">
        <p className="text-sm tabular-nums">
          {step.round > 0 ? (
            <>
              <span className="font-semibold">Round {step.round}</span>{' '}
              <span className="text-muted">of at most {n - 1}</span>
            </>
          ) : step.kind === 'init' ? (
            <span className="text-muted">Not started</span>
          ) : (
            <span className="font-semibold">Final check for a negative loop</span>
          )}
        </p>
      </PanelSection>
      <PanelSection title="Edges, in the order each round checks them">
        <ol className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1.5 text-sm tabular-nums">
          {list.map((a, i) => {
            const looking = step.checking.includes(i);
            const lowered = step.relaxed.includes(i);
            return (
              <li
                key={`${a.from}${a.to}`}
                className={cn(
                  'flex h-8 items-center justify-between gap-1 rounded-md border px-2',
                  looking ? 'border-ink font-semibold' : 'border-line',
                  lowered && 'bg-blue text-on-blue',
                )}
              >
                <span>
                  {a.from} {link} {a.to}
                </span>
                <span className={cn(!lowered && 'text-muted')}>{formatNumber(a.w)}</span>
                {lowered && <span className="sr-only">(lowered a distance this round)</span>}
                {looking && <span className="sr-only">(being checked)</span>}
              </li>
            );
          })}
        </ol>
        <p className="mt-2 text-xs text-muted">
          Outlined: being checked. Blue: lowered a distance in this round.
        </p>
      </PanelSection>
      <PanelSection title="What we know about each node">
        <NodeTable
          head={['Node', 'Distance', 'Came from']}
          rows={Object.keys(step.dist)
            .sort()
            .map((id) => ({
              key: id,
              strong: step.walker === id,
              cells: [id, formatNumber(step.dist[id]), step.prev[id] ?? '–'],
            }))}
        />
      </PanelSection>
    </>
  );
}

export default function BellmanFordPage() {
  return (
    <GraphAlgorithmPage
      title="Bellman-Ford"
      summary={({ from }) =>
        `Check every edge, again and again, and lower a distance whenever an edge gives a shorter way. After one round fewer than there are nodes, every distance from ${from} is right, even with negative edges. If an edge can still lower one after that, there is a loop that adds up to less than zero.`
      }
      presets={BELLMAN_FORD_PRESETS}
      random={randomNegative}
      run={({ graph, from, to }) => runBellmanFord(graph, from, to)}
      view={(step, doc) => bellmanFordView(doc.graph, step)}
      code={() => BELLMAN_FORD_CODE}
      codeLabel="Bellman-Ford in Python"
      panel={(step, doc) => <BellmanFordPanel step={step} graph={doc.graph} />}
      legend={[
        { node: 'queued', name: 'has a distance, may still drop' },
        { node: 'done', name: 'final' },
        { edge: 'looking', name: 'being checked' },
        { node: 'current', name: 'walking back' },
        { node: 'cycle', name: 'negative loop' },
      ]}
      legendNote="The number next to a node is the best distance so far. Blue edges show where each distance came from."
      lookNames={{
        unseen: 'not reached yet',
        queued: 'has a distance that may still drop',
        done: 'final',
        current: 'where the walk back stands',
        cycle: 'on a negative loop',
      }}
      labelName="distance"
    />
  );
}
