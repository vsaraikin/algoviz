import { PanelSection } from '@/components/Workbench';
import { KRUSKAL_PRESETS } from '@/engine/graph/examples';
import { forest, KRUSKAL_CODE, runKruskal, type KruskalStep } from '@/engine/graph/kruskal';
import { randomGraph } from '@/engine/graph/presets';
import type { Graph, NodeId } from '@/engine/graph/types';
import { cn } from '@/lib/utils';
import { GraphAlgorithmPage } from './GraphAlgorithmPage';
import { formatNumber, paintEdges, type CanvasView, type NodeLook } from './view';

function kruskalView(g: Graph, step: KruskalStep): CanvasView {
  const ends = step.edge ? g.edges.find((e) => e.from + e.to === step.edge) : undefined;
  const joined = new Set(step.tree.flatMap((id) => [id[0], id[1]]));
  const nodes: CanvasView['nodes'] = {};
  for (const { id } of g.nodes) {
    const look: NodeLook =
      ends && (ends.from === id || ends.to === id) ? 'current' : joined.has(id) ? 'done' : 'unseen';
    nodes[id] = { look, label: '' };
  }
  return {
    nodes,
    edges: paintEdges(
      ['faded', step.skipped],
      ['tree', step.tree],
      ['looking', step.edge ? [step.edge] : []],
    ),
  };
}

/** One union-find tree, root at the top, drawn as nested lists. */
function DsuTree({
  id,
  kids: all,
  step,
}: {
  id: NodeId;
  kids: Map<NodeId, NodeId[]>;
  step: KruskalStep;
}) {
  const kids = all.get(id) ?? [];
  const isRoot = step.parent[id] === id;
  const squashed = step.compressed.includes(id);
  return (
    <li>
      <span
        className={cn(
          'inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-sm font-semibold tabular-nums',
          squashed ? 'border-ink' : 'border-line',
          'bg-raised',
        )}
      >
        {id}
        {isRoot && <span className="font-normal text-muted">rank {step.rank[id]}</span>}
        {squashed && <span className="font-normal text-muted">moved up</span>}
      </span>
      {kids.length > 0 && (
        <ul className="ml-3 flex flex-col gap-1 border-l border-line pt-1 pl-3">
          {kids.map((k) => (
            <DsuTree key={k} id={k} kids={all} step={step} />
          ))}
        </ul>
      )}
    </li>
  );
}

function KruskalPanel({ step, graph }: { step: KruskalStep; graph: Graph }) {
  const children = forest(step.parent);
  const roots = Object.keys(step.parent)
    .filter((id) => step.parent[id] === id)
    .sort();
  const weight = new Map(graph.edges.map((e) => [e.from + e.to, e.w]));
  return (
    <>
      <PanelSection
        title={`Tree so far: ${step.tree.length} edges, weight ${formatNumber(step.total)}`}
      >
        <ol className="grid grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))] gap-1.5 text-sm tabular-nums">
          {step.sorted.map((id, i) => {
            const taken = step.tree.includes(id);
            const skipped = step.skipped.includes(id);
            const looking = step.edge === id;
            return (
              <li
                key={id}
                className={cn(
                  'flex h-8 items-center justify-between gap-1 rounded-md border px-2',
                  looking ? 'border-ink font-semibold' : 'border-line',
                  taken && 'bg-blue text-on-blue',
                  skipped && 'border-dashed text-muted line-through',
                  !taken && !skipped && i >= step.checked && 'text-muted',
                )}
              >
                <span>
                  {id[0]}–{id[1]}
                </span>
                <span>{formatNumber(weight.get(id)!)}</span>
                <span className="sr-only">
                  {taken ? '(in the tree)' : skipped ? '(skipped, would close a loop)' : ''}
                </span>
              </li>
            );
          })}
        </ol>
        <p className="mt-2 text-xs text-muted">
          Cheapest first. Blue: taken. Crossed out: skipped, it would close a loop.
        </p>
      </PanelSection>
      <PanelSection title="Union-find: each node points to its parent">
        <ul className="flex flex-wrap items-start gap-x-4 gap-y-2">
          {roots.map((r) => (
            <DsuTree key={r} id={r} kids={children} step={step} />
          ))}
        </ul>
        <table className="mt-3 text-sm tabular-nums">
          <tbody>
            <tr>
              <th className="pr-3 text-left text-xs font-medium text-muted">node</th>
              {Object.keys(step.parent)
                .sort()
                .map((id) => (
                  <td key={id} className="w-6 text-center font-semibold">
                    {id}
                  </td>
                ))}
            </tr>
            <tr>
              <th className="pr-3 text-left text-xs font-medium text-muted">parent</th>
              {Object.keys(step.parent)
                .sort()
                .map((id) => (
                  <td
                    key={id}
                    className={cn('w-6 text-center', step.parent[id] === id && 'text-muted')}
                  >
                    {step.parent[id]}
                  </td>
                ))}
            </tr>
          </tbody>
        </table>
      </PanelSection>
    </>
  );
}

export default function KruskalPage() {
  return (
    <GraphAlgorithmPage
      title="Kruskal's minimum spanning tree"
      summary={() =>
        'Connect every node as cheaply as possible. Take the edges from cheapest to dearest and keep each one unless its two ends are already connected. Union-find answers that question almost at once.'
      }
      presets={KRUSKAL_PRESETS}
      random={randomGraph}
      run={({ graph }) => runKruskal(graph)}
      view={(step, doc) => kruskalView(doc.graph, step)}
      code={() => KRUSKAL_CODE}
      codeLabel="Kruskal in Python"
      panel={(step, doc) => <KruskalPanel step={step} graph={doc.graph} />}
      legend={[
        { node: 'current', name: 'ends of the edge being checked' },
        { node: 'done', name: 'joined by the tree' },
        { edge: 'tree', name: 'in the tree' },
        { edge: 'faded', name: 'skipped' },
      ]}
      legendNote="Skipped edges would close a loop."
      lookNames={{
        unseen: 'not joined yet',
        queued: 'waiting',
        done: 'joined by the tree',
        current: 'end of the edge being checked',
        cycle: 'on a loop',
      }}
      labelName=""
      ends="none"
      edgeRule="undirected"
    />
  );
}
