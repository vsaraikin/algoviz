import { PanelSection } from '@/components/Workbench';
import { dfsCode, runDfs, type DfsStep } from '@/engine/graph/dfs';
import { DFS_PRESETS, randomDirected } from '@/engine/graph/examples';
import { arrow, type Graph } from '@/engine/graph/types';
import { Chips } from './Chips';
import { GraphAlgorithmPage } from './GraphAlgorithmPage';
import { paintEdges, type CanvasView, type NodeLook } from './view';

const lookOf = (step: DfsStep, id: string): NodeLook =>
  step.stack.at(-1) === id
    ? 'current'
    : step.state[id] === 'open'
      ? 'queued'
      : step.state[id] === 'done'
        ? 'done'
        : 'unseen';

function dfsView(g: Graph, step: DfsStep): CanvasView {
  const nodes: CanvasView['nodes'] = {};
  for (const { id } of g.nodes) {
    const found = step.found.indexOf(id) + 1;
    const finished = step.finished.indexOf(id) + 1;
    nodes[id] = {
      look: lookOf(step, id),
      label: finished ? `${found}/${finished}` : found ? String(found) : '',
    };
  }
  return {
    nodes,
    edges: paintEdges(
      ['tree', step.tree],
      ['back', step.back],
      ['looking', step.edge ? [step.edge] : []],
    ),
  };
}

function DfsPanel({ step, graph }: { step: DfsStep; graph: Graph }) {
  const link = arrow(graph);
  return (
    <>
      <PanelSection title="Call stack, bottom to top">
        <Chips
          items={step.stack.map((v, i) => ({
            key: v,
            tone: i === step.stack.length - 1 ? 'current' : 'queued',
            label: `dfs(${v})`,
            extra: i === step.stack.length - 1 ? 'running' : 'waiting',
          }))}
        />
      </PanelSection>
      <PanelSection title="Found order">
        <Chips
          items={step.found.map((v, i) => ({
            key: v,
            tone: 'plain',
            label: (
              <>
                <span className="font-normal text-muted">{i + 1}</span> {v}
              </>
            ),
          }))}
          empty="Nothing yet"
        />
      </PanelSection>
      <PanelSection title="Finished order">
        <Chips
          items={step.finished.map((v, i) => ({
            key: v,
            tone: 'done',
            label: (
              <>
                <span className="font-normal">{i + 1}</span> {v}
              </>
            ),
          }))}
          empty="Nothing yet"
        />
      </PanelSection>
      <PanelSection title="Back edges, each one closes a loop">
        {step.backPairs.length === 0 ? (
          <p className="text-sm text-muted">None yet</p>
        ) : (
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold">
            {step.backPairs.map(([u, v]) => (
              <li key={u + v}>{`${u} ${link} ${v}`}</li>
            ))}
          </ul>
        )}
      </PanelSection>
    </>
  );
}

export default function DfsPage() {
  return (
    <GraphAlgorithmPage
      title="Depth-first search"
      summary={({ from }) =>
        `Go as deep as you can from ${from}, and back up only when a node has no new neighbours. The call stack holds the way back. An edge to a node still on the stack is a back edge: it closes a loop.`
      }
      presets={DFS_PRESETS}
      random={randomDirected}
      run={({ graph, from }) => runDfs(graph, from)}
      view={(step, doc) => dfsView(doc.graph, step)}
      code={(doc) => dfsCode(doc.graph)}
      codeLabel="Depth-first search in Python"
      panel={(step, doc) => <DfsPanel step={step} graph={doc.graph} />}
      legend={[
        { node: 'current', name: 'top of the stack' },
        { node: 'queued', name: 'open, on the stack' },
        { node: 'done', name: 'done' },
        { edge: 'back', name: 'back edge' },
      ]}
      legendNote="Next to a node: when it was found / when it was done. Blue edges are the ones DFS went down."
      lookNames={{
        unseen: 'new',
        queued: 'open, on the stack',
        done: 'done',
        current: 'top of the stack',
        cycle: 'on a loop',
      }}
      labelName="found / done"
      ends="start"
      weighted={false}
    />
  );
}
