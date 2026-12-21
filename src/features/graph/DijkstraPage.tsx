import { useEffect, useMemo, useReducer, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Code } from '@/components/Code';
import { Transport } from '@/components/Transport';
import { Segmented } from '@/components/ui/segmented';
import { Note, PanelSection, Workbench } from '@/components/Workbench';
import { decodeGraph, encodeGraph } from '@/engine/graph/codec';
import { DIJKSTRA_CODE, runDijkstra } from '@/engine/graph/dijkstra';
import { GRAPH_PRESETS, randomGraph } from '@/engine/graph/presets';
import { useHotkeys } from '@/lib/useHotkeys';
import { usePlayback } from '@/lib/usePlayback';
import {
  editorReducer,
  freeName,
  freeSpot,
  newEditor,
  type Doc,
  type EditorAction,
} from './editor';
import { GraphCanvas, type Link, type Selection, type Tool } from './GraphCanvas';
import { GraphToolbar } from './GraphToolbar';
import { StatePanel } from './StatePanel';

const LEGEND = [
  { color: 'bg-yellow', name: 'in the heap' },
  { color: 'bg-red', name: 'being processed' },
  { color: 'bg-blue', name: 'finished' },
];

const docKey = (d: Doc) => `${encodeGraph(d.graph)}|${d.from}${d.to}`;
const PRESET_KEYS = new Map(GRAPH_PRESETS.map((p) => [docKey(p), p.id]));

function readLink(params: URLSearchParams): Doc | null {
  const graph = decodeGraph(params.get('g') ?? '');
  if (!graph) return null;
  const known = (id: string | null) => graph.nodes.find((n) => n.id === id)?.id;
  return {
    graph,
    from: known(params.get('from')) ?? graph.nodes[0].id,
    to: known(params.get('to')) ?? graph.nodes[graph.nodes.length - 1].id,
  };
}

export default function DijkstraPage() {
  const [params, setParams] = useSearchParams();
  const [brokenLink, setBrokenLink] = useState(() => params.has('g') && !readLink(params));
  const [editor, dispatchEdit] = useReducer(editorReducer, null, () => {
    const { graph, from, to } = readLink(params) ?? GRAPH_PRESETS[0];
    return newEditor({ graph, from, to });
  });
  const [tool, setTool] = useState<Tool>('move');
  const [selection, setSelection] = useState<Selection>(null);
  const [link, setLink] = useState<Link>(null);
  const [random, setRandom] = useState<string | null>(null);

  const { graph, from, to } = editor.present;
  const key = docKey(editor.present);

  // Moving a node changes the picture but not the run, so positions are left out.
  const topology = `${graph.directed}|${graph.nodes.map((n) => n.id).join('')}|${graph.edges.map((e) => `${e.from}${e.to}${e.w}`).join(';')}|${from}${to}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- topology stands for everything the run depends on
  const steps = useMemo(() => runDijkstra(graph, from, to), [topology]);
  const [cursor, setCursor] = useState({ topology, index: 0 });
  // A changed graph means a new run, and a new run starts from the beginning.
  const index = cursor.topology === topology ? Math.min(cursor.index, steps.length - 1) : 0;
  const seek = (i: number) => setCursor({ topology, index: i });
  const step = steps[index];
  const canNext = index < steps.length - 1;

  const playback = usePlayback(() => {
    if (!canNext) return false;
    seek(index + 1);
    return true;
  });

  const dispatch = (a: EditorAction) => {
    if (a.type !== 'move-node') playback.pause();
    setBrokenLink(false);
    dispatchEdit(a);
  };
  const load = (id: string) => {
    const preset =
      id === 'random'
        ? randomGraph(Math.floor(Math.random() * 2 ** 31))
        : GRAPH_PRESETS.find((p) => p.id === id)!;
    const doc = { graph: preset.graph, from: preset.from, to: preset.to };
    if (id === 'random') setRandom(docKey(doc));
    setSelection(null);
    setLink(null);
    dispatch({ type: 'load', doc });
    setCursor({ topology: '', index: 0 });
  };
  const remove = () => {
    if (selection?.type === 'edge')
      dispatch({ type: 'remove-edge', from: selection.from, to: selection.to });
    else if (
      selection &&
      selection.id !== link?.from &&
      selection.id !== from &&
      selection.id !== to
    )
      dispatch({ type: 'remove-node', id: selection.id });
    else return;
    setSelection(null);
  };
  const addAnywhere = () => {
    const id = freeName(graph);
    if (!id) return;
    dispatch({ type: 'add-node', ...freeSpot(graph) });
    // The new node takes focus, so it can be moved or connected from the keyboard.
    requestAnimationFrame(() => document.getElementById(`node-${id}`)?.focus());
  };
  const history = (type: 'undo' | 'redo') => {
    setSelection(null);
    setLink(null);
    dispatch({ type });
  };
  const chooseTool = (t: Tool) => {
    setTool(t);
    setSelection(null);
    setLink(null);
  };

  useHotkeys({
    v: () => chooseTool('move'),
    n: () => chooseTool('node'),
    e: () => chooseTool('edge'),
    Delete: remove,
    Backspace: remove,
    Escape: () => chooseTool('move'),
    'mod+z': () => history('undo'),
    'mod+shift+z': () => history('redo'),
  });

  const isDefault = PRESET_KEYS.get(key) === GRAPH_PRESETS[0].id;
  const search = isDefault
    ? ''
    : new URLSearchParams({ g: encodeGraph(graph), from, to }).toString();
  useEffect(() => {
    const id = window.setTimeout(() => setParams(search, { replace: true }), 250);
    return () => window.clearTimeout(id);
  }, [search, setParams]);

  const chosen = PRESET_KEYS.get(key) ?? (key === random ? 'random' : null);
  const tone = step.kind === 'wrong' ? 'bug' : step.kind === 'done' ? 'good' : 'normal';

  return (
    <Workbench
      search={search}
      title="Dijkstra's shortest path"
      summary={`Always finish the closest node you haven't finished yet. That is enough to find the cheapest route from ${from} to ${to}, as long as no edge is below zero.`}
      controls={
        <Segmented
          label="Example graph"
          value={chosen}
          options={[
            ...GRAPH_PRESETS.map((p) => ({ value: p.id, label: p.name })),
            { value: 'random', label: 'Random' },
          ]}
          onChange={load}
          onRepeat={(id) => id === 'random' && load(id)}
        />
      }
      note={<Note tone={tone} text={step.note} playing={playback.playing} />}
      stage={
        <>
          <GraphToolbar
            editor={editor}
            tool={tool}
            selection={selection}
            onTool={chooseTool}
            onDelete={remove}
            onAddAnywhere={addAnywhere}
            dispatch={(a) =>
              a.type === 'undo' || a.type === 'redo' ? history(a.type) : dispatch(a)
            }
          />
          {brokenLink && (
            <p
              role="alert"
              className="border-b border-line bg-yellow px-4 py-2 text-sm text-on-yellow lg:px-6"
            >
              The graph in this link is damaged, so this is the default one. Ask for the link again.
            </p>
          )}
          <div className="aspect-[3/5] w-full p-2 sm:aspect-[5/3] lg:aspect-auto lg:min-h-0 lg:flex-1 lg:p-4">
            <GraphCanvas
              doc={editor.present}
              step={step}
              tool={tool}
              selection={selection}
              onSelect={setSelection}
              link={link}
              setLink={setLink}
              dispatch={dispatch}
            />
          </div>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 px-4 pb-3 text-sm lg:px-6">
            {LEGEND.map((l) => (
              <li key={l.name} className="flex items-center gap-2">
                <span className={`size-3 rounded-full ${l.color}`} /> {l.name}
              </li>
            ))}
            <li className="text-muted">
              The number next to a node is the best distance so far. The thick red line at the end
              is the route.
            </li>
          </ul>
        </>
      }
      panel={
        <>
          <PanelSection title="The code, in Python">
            <Code label="Dijkstra in Python" code={DIJKSTRA_CODE} active={step.lines} />
          </PanelSection>
          <StatePanel step={step} />
        </>
      }
      transport={
        <Transport
          index={index}
          length={steps.length}
          canNext={canNext}
          playback={playback}
          onNext={() => seek(index + 1)}
          onSeek={seek}
        />
      }
    />
  );
}
