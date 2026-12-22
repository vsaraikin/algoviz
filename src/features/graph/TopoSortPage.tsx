import { PanelSection } from '@/components/Workbench';
import { randomDag, TOPO_PRESETS } from '@/engine/graph/examples';
import { runTopoSort, TOPO_CODE, type TopoStep } from '@/engine/graph/topoSort';
import type { Graph } from '@/engine/graph/types';
import { Chips, NodeTable } from './Chips';
import { GraphAlgorithmPage } from './GraphAlgorithmPage';
import { paintEdges, type CanvasView, type NodeLook } from './view';

const lookOf = (step: TopoStep, id: string): NodeLook =>
  step.loop?.nodes.includes(id)
    ? 'cycle'
    : step.current === id
      ? 'current'
      : step.order.includes(id)
        ? 'done'
        : step.queue.includes(id)
          ? 'queued'
          : 'unseen';

function topoView(g: Graph, step: TopoStep): CanvasView {
  const nodes: CanvasView['nodes'] = {};
  for (const { id } of g.nodes) {
    const place = step.order.indexOf(id) + 1;
    nodes[id] = {
      look: lookOf(step, id),
      label: place ? `#${place}` : id in step.indegree ? String(step.indegree[id]) : '',
    };
  }
  return {
    nodes,
    edges: paintEdges(
      ['faded', step.removed],
      ['looking', step.edge ? [step.edge] : []],
      ['cycle', step.loop?.edges],
    ),
  };
}

function TopoPanel({ step }: { step: TopoStep }) {
  return (
    <>
      <PanelSection title="Queue: nothing left to wait for">
        <Chips items={step.queue.map((v) => ({ key: v, tone: 'queued', label: v }))} />
      </PanelSection>
      <PanelSection title="Order so far">
        <Chips
          items={step.order.map((v, i) => ({
            key: v,
            tone: step.current === v ? 'current' : 'done',
            label: (
              <>
                <span className="font-normal">{i + 1}</span> {v}
              </>
            ),
          }))}
          empty="Nothing placed yet"
        />
      </PanelSection>
      <PanelSection title="Arrows still coming in">
        {Object.keys(step.indegree).length === 0 ? (
          <p className="text-sm text-muted">Every node is placed.</p>
        ) : (
          <NodeTable
            head={['Node', 'Arrows in']}
            rows={Object.keys(step.indegree)
              .sort()
              .map((id) => ({
                key: id,
                strong: step.loop?.nodes.includes(id),
                cells: [id, step.indegree[id]],
              }))}
          />
        )}
      </PanelSection>
    </>
  );
}

export default function TopoSortPage() {
  return (
    <GraphAlgorithmPage
      title="Topological sort (Kahn's algorithm)"
      summary={() =>
        'Put the nodes in a line so that every arrow points forward. Place a node once nothing points at it any more, then cross out its arrows. If nodes are left that still wait for each other, they sit on a loop and no such line exists.'
      }
      presets={TOPO_PRESETS}
      random={randomDag}
      run={({ graph }) => runTopoSort(graph)}
      view={(step, doc) => topoView(doc.graph, step)}
      code={() => TOPO_CODE}
      codeLabel="Kahn's algorithm in Python"
      panel={(step) => <TopoPanel step={step} />}
      legend={[
        { node: 'queued', name: 'in the queue' },
        { node: 'current', name: 'being placed' },
        { node: 'done', name: 'placed' },
        { edge: 'faded', name: 'crossed out' },
        { node: 'cycle', name: 'on a loop' },
      ]}
      legendNote="Next to a node: how many arrows still come in, or #n once it is placed."
      lookNames={{
        unseen: 'waiting',
        queued: 'in the queue',
        done: 'placed',
        current: 'being placed',
        cycle: 'on a loop',
      }}
      labelName="arrows in or place"
      ends="none"
      weighted={false}
      edgeRule="directed"
    />
  );
}
