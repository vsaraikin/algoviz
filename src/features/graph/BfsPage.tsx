import { PanelSection } from '@/components/Workbench';
import { BFS_CODE, runBfs, type BfsStep } from '@/engine/graph/bfs';
import { BFS_PRESETS } from '@/engine/graph/examples';
import { randomGraph } from '@/engine/graph/presets';
import type { Graph } from '@/engine/graph/types';
import { Chips, type ChipTone } from './Chips';
import { GraphAlgorithmPage } from './GraphAlgorithmPage';
import { paintEdges, treeEdges, type CanvasView, type NodeLook } from './view';

const lookOf = (step: BfsStep, id: string): NodeLook =>
  step.current === id
    ? 'current'
    : step.done.includes(id)
      ? 'done'
      : step.queue.includes(id)
        ? 'queued'
        : 'unseen';

function bfsView(g: Graph, step: BfsStep): CanvasView {
  const nodes: CanvasView['nodes'] = {};
  for (const { id } of g.nodes)
    nodes[id] = { look: lookOf(step, id), label: id in step.level ? String(step.level[id]) : '' };
  return {
    nodes,
    edges: paintEdges(
      ['tree', treeEdges(g, step.prev)],
      ['looking', step.edge ? [step.edge] : []],
      ['path', step.path?.edges],
    ),
  };
}

function BfsPanel({ step }: { step: BfsStep }) {
  const levels: string[][] = [];
  for (const [id, l] of Object.entries(step.level)) (levels[l] ??= []).push(id);
  return (
    <>
      <PanelSection title="Queue, front first">
        <Chips
          items={step.queue.map((v) => ({
            key: v,
            tone: 'queued',
            label: (
              <>
                {v} <span className="font-normal">level {step.level[v]}</span>
              </>
            ),
          }))}
        />
      </PanelSection>
      <PanelSection title="Levels: nodes found, by edges from the start">
        <ol className="flex flex-col gap-1.5">
          {levels.map((ids, l) => (
            <li key={l} className="flex items-center gap-3">
              <span className="w-14 shrink-0 text-sm text-muted tabular-nums">Level {l}</span>
              <Chips
                items={ids.sort().map((id) => {
                  const look = lookOf(step, id);
                  const tone: ChipTone = look === 'unseen' ? 'plain' : look;
                  return { key: id, tone, label: id };
                })}
              />
            </li>
          ))}
        </ol>
      </PanelSection>
    </>
  );
}

export default function BfsPage() {
  return (
    <GraphAlgorithmPage
      title="Breadth-first search"
      summary={({ from, to }) =>
        `Visit nodes in the order they were found, using a queue. Every node 1 edge from ${from} comes before every node 2 edges away, so the first time ${to} leaves the queue we have a route with the fewest edges. Weights are ignored.`
      }
      presets={BFS_PRESETS}
      random={randomGraph}
      run={({ graph, from, to }) => runBfs(graph, from, to)}
      view={(step, doc) => bfsView(doc.graph, step)}
      code={() => BFS_CODE}
      codeLabel="Breadth-first search in Python"
      panel={(step) => <BfsPanel step={step} />}
      legend={[
        { node: 'queued', name: 'in the queue' },
        { node: 'current', name: 'being processed' },
        { node: 'done', name: 'taken from the queue' },
      ]}
      legendNote="The number next to a node is its level: how many edges from the start. Blue edges show where each node was found from."
      lookNames={{
        unseen: 'not found yet',
        queued: 'in the queue',
        done: 'taken from the queue',
        current: 'being processed',
        cycle: 'on a loop',
      }}
      labelName="level"
      weighted={false}
    />
  );
}
