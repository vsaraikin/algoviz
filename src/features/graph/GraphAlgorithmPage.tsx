import { useEffect, useMemo, useReducer, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { Code } from '@/components/Code';
import { Transport } from '@/components/Transport';
import { Segmented } from '@/components/ui/segmented';
import { Note, PanelSection, Workbench } from '@/components/Workbench';
import { decodeGraph, encodeGraph } from '@/engine/graph/codec';
import type { GraphPreset } from '@/engine/graph/presets';
import type { Graph } from '@/engine/graph/types';
import { useHotkeys } from '@/lib/useHotkeys';
import { usePlayback } from '@/lib/usePlayback';
import {
  editorReducer,
  freeName,
  freeSpot,
  lockedEnds,
  newEditor,
  withDirected,
  type Doc,
  type EditorAction,
} from './editor';
import {
  GraphCanvas,
  Legend,
  type LegendItem,
  type Link,
  type Selection,
  type Tool,
} from './GraphCanvas';
import { GraphToolbar, type EdgeRule } from './GraphToolbar';
import type { CanvasView, Ends, NodeLook } from './view';

export interface BaseStep {
  kind: string;
  lines: number[];
  note: string;
}

export type Tone = 'normal' | 'bug' | 'good';

export interface GraphPageProps<S extends BaseStep> {
  title: string;
  summary: (doc: Doc) => string;
  presets: GraphPreset[];
  random: (seed: number) => GraphPreset;
  run: (doc: Doc) => S[];
  view: (step: S, doc: Doc) => CanvasView;
  code: (doc: Doc) => readonly string[];
  codeLabel: string;
  /** The state panel under the code. */
  panel: (step: S, doc: Doc) => ReactNode;
  legend: LegendItem[];
  legendNote: string;
  lookNames: Record<NodeLook, string>;
  /** What the number next to a node is, for screen readers. */
  labelName: string;
  tone?: (step: S) => Tone;
  ends?: Ends;
  weighted?: boolean;
  edgeRule?: EdgeRule;
  /** The run depends on where the nodes are, not only on how they connect. */
  usesPositions?: boolean;
}

const defaultTone = (s: BaseStep): Tone =>
  s.kind === 'wrong' || s.kind === 'cycle' ? 'bug' : s.kind === 'done' ? 'good' : 'normal';

function fitGraph(graph: Graph, rule: EdgeRule): Graph {
  return rule === 'any' ? graph : withDirected(graph, rule === 'directed');
}

function readLink(params: URLSearchParams, rule: EdgeRule): Doc | null {
  const decoded = decodeGraph(params.get('g') ?? '');
  if (!decoded) return null;
  const graph = fitGraph(decoded, rule);
  const known = (id: string | null) => graph.nodes.find((n) => n.id === id)?.id;
  return {
    graph,
    from: known(params.get('from')) ?? graph.nodes[0].id,
    to: known(params.get('to')) ?? graph.nodes[graph.nodes.length - 1].id,
  };
}

/**
 * The page every graph algorithm shares: an editable graph kept in the URL, example graphs,
 * the player, the code and a state panel. The algorithm comes in through `run` and `view`.
 */
export function GraphAlgorithmPage<S extends BaseStep>({
  title,
  summary,
  presets,
  random: makeRandom,
  run,
  view,
  code,
  codeLabel,
  panel,
  legend,
  legendNote,
  lookNames,
  labelName,
  tone = defaultTone,
  ends = 'both',
  weighted = true,
  edgeRule = 'any',
  usesPositions = false,
}: GraphPageProps<S>) {
  const [params, setParams] = useSearchParams();
  const [brokenLink, setBrokenLink] = useState(
    () => params.has('g') && !readLink(params, edgeRule),
  );
  const [editor, dispatchEdit] = useReducer(editorReducer, null, () => {
    const { graph, from, to } = readLink(params, edgeRule) ?? presets[0];
    return newEditor({ graph, from, to });
  });
  const [tool, setTool] = useState<Tool>('move');
  const [selection, setSelection] = useState<Selection>(null);
  const [link, setLink] = useState<Link>(null);
  const [random, setRandom] = useState<string | null>(null);

  const doc = editor.present;
  const { graph, from, to } = doc;
  const usedEnds = ends === 'both' ? `${from}${to}` : ends === 'start' ? from : '';
  const docKey = (d: Doc) =>
    `${encodeGraph(d.graph)}|${ends === 'both' ? `${d.from}${d.to}` : ends === 'start' ? d.from : ''}`;
  const key = docKey(doc);
  const presetKeys = useMemo(
    () => new Map(presets.map((p) => [docKey(p), p.id])),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- presets and ends never change on a page
    [presets],
  );

  // Moving a node changes the picture but not the run, unless the run measures distances.
  const topology = usesPositions
    ? key
    : `${graph.directed}|${graph.nodes.map((n) => n.id).join('')}|${graph.edges.map((e) => `${e.from}${e.to}${e.w}`).join(';')}|${usedEnds}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- topology stands for everything the run depends on
  const steps = useMemo(() => run(doc), [topology]);
  // A link may name a step to open at. It is read once and not written back.
  const [cursor, setCursor] = useState(() => ({
    topology,
    index: Math.max(0, Math.trunc(Number(params.get('step')) || 0)),
  }));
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
    if (a.type === 'reverse-edge') setSelection({ type: 'edge', from: a.to, to: a.from });
  };
  const load = (id: string) => {
    const preset =
      id === 'random'
        ? makeRandom(Math.floor(Math.random() * 2 ** 31))
        : presets.find((p) => p.id === id)!;
    const next = { graph: fitGraph(preset.graph, edgeRule), from: preset.from, to: preset.to };
    if (id === 'random') setRandom(docKey(next));
    setSelection(null);
    setLink(null);
    dispatch({ type: 'load', doc: next });
    setCursor({ topology: '', index: 0 });
  };
  const remove = () => {
    if (selection?.type === 'edge')
      dispatch({ type: 'remove-edge', from: selection.from, to: selection.to });
    else if (
      selection &&
      selection.id !== link?.from &&
      !lockedEnds(doc, ends).includes(selection.id) &&
      graph.nodes.length > 1
    )
      dispatch({ type: 'remove-node', id: selection.id, ends });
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

  const isDefault = presetKeys.get(key) === presets[0].id;
  const search = isDefault
    ? ''
    : new URLSearchParams({
        g: encodeGraph(graph),
        ...(ends !== 'none' && { from }),
        ...(ends === 'both' && { to }),
      }).toString();
  useEffect(() => {
    const id = window.setTimeout(() => setParams(search, { replace: true }), 250);
    return () => window.clearTimeout(id);
  }, [search, setParams]);

  const chosen = presetKeys.get(key) ?? (key === random ? 'random' : null);

  return (
    <Workbench
      search={search}
      title={title}
      summary={summary(doc)}
      controls={
        <Segmented
          label="Example graph"
          value={chosen}
          options={[
            ...presets.map((p) => ({ value: p.id, label: p.name })),
            { value: 'random', label: 'Random' },
          ]}
          onChange={load}
          onRepeat={(id) => id === 'random' && load(id)}
        />
      }
      note={<Note tone={tone(step)} text={step.note} playing={playback.playing} />}
      stage={
        <>
          <GraphToolbar
            editor={editor}
            ends={ends}
            weighted={weighted}
            edgeRule={edgeRule}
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
              doc={doc}
              view={view(step, doc)}
              lookNames={lookNames}
              labelName={labelName}
              ends={ends}
              weighted={weighted}
              tool={tool}
              selection={selection}
              onSelect={setSelection}
              link={link}
              setLink={setLink}
              dispatch={dispatch}
            />
          </div>
          <Legend items={legend} note={legendNote} />
        </>
      }
      panel={
        <>
          <PanelSection title="The code, in Python">
            <Code label={codeLabel} code={code(doc)} active={step.lines} />
          </PanelSection>
          {panel(step, doc)}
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
