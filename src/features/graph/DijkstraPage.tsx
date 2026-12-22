import { DIJKSTRA_CODE, runDijkstra } from '@/engine/graph/dijkstra';
import { GRAPH_PRESETS, randomGraph } from '@/engine/graph/presets';
import { GraphAlgorithmPage } from './GraphAlgorithmPage';
import { StatePanel } from './StatePanel';
import { dijkstraView } from './view';

export default function DijkstraPage() {
  return (
    <GraphAlgorithmPage
      title="Dijkstra's shortest path"
      summary={({ from, to }) =>
        `Always finish the closest node you haven't finished yet. That is enough to find the cheapest route from ${from} to ${to}, as long as no edge is below zero.`
      }
      presets={GRAPH_PRESETS}
      random={randomGraph}
      run={({ graph, from, to }) => runDijkstra(graph, from, to)}
      view={(step, doc) => dijkstraView(doc.graph, step)}
      code={() => DIJKSTRA_CODE}
      codeLabel="Dijkstra in Python"
      panel={(step) => <StatePanel step={step} />}
      legend={[
        { node: 'queued', name: 'in the heap' },
        { node: 'current', name: 'being processed' },
        { node: 'done', name: 'finished' },
      ]}
      legendNote="The number next to a node is the best distance so far. The thick red line at the end is the route."
      lookNames={{
        unseen: 'not reached yet',
        queued: 'in the heap',
        done: 'finished',
        current: 'being processed',
        cycle: 'on a loop',
      }}
      labelName="distance"
    />
  );
}
