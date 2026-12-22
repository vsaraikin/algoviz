import {
  ArrowLeftRight,
  CirclePlus,
  Flag,
  MousePointer2,
  Play,
  Redo2,
  Spline,
  Trash2,
  Undo2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tip } from '@/components/ui/tooltip';
import { findEdge, MAX_NODES, MAX_WEIGHT } from '@/engine/graph/types';
import { lockedEnds, type Editor, type EditorAction } from './editor';
import type { Selection, Tool } from './GraphCanvas';
import type { Ends } from './view';

/** Whether a page lets the user choose arrows, or needs one kind of edge. */
export type EdgeRule = 'any' | 'directed' | 'undirected';

interface Props {
  editor: Editor;
  ends?: Ends;
  weighted?: boolean;
  edgeRule?: EdgeRule;
  tool: Tool;
  selection: Selection;
  onTool: (t: Tool) => void;
  onDelete: () => void;
  onAddAnywhere: () => void;
  dispatch: (a: EditorAction) => void;
}

const TOOLS = [
  { id: 'move', name: 'Move', key: 'V', Icon: MousePointer2 },
  { id: 'node', name: 'Add node', key: 'N', Icon: CirclePlus },
  { id: 'edge', name: 'Connect', key: 'E', Icon: Spline },
] as const;

const HINTS: Record<Tool, string> = {
  move: 'Drag a node, or focus it and press Shift with an arrow. Click a node or an edge to change it.',
  node: 'Click an empty spot on the board, or let the app choose one.',
  edge: 'Drag from one node to another, or click both.',
};

export function GraphToolbar({
  editor,
  ends = 'both',
  weighted = true,
  edgeRule = 'any',
  tool,
  selection,
  onTool,
  onDelete,
  onAddAnywhere,
  dispatch,
}: Props) {
  const { graph, from, to } = editor.present;
  const edge =
    selection?.type === 'edge' ? findEdge(graph, selection.from, selection.to) : undefined;
  const node = selection?.type === 'node' ? selection.id : null;
  const isEnd = node !== null && lockedEnds(editor.present, ends).includes(node);
  const reversible = edge && graph.directed && !findEdge(graph, edge.to, edge.from);

  return (
    <div className="border-b border-line px-4 py-2 lg:px-6">
      <div className="flex flex-wrap items-center gap-1.5">
        {TOOLS.map(({ id, name, key, Icon }) => (
          <Tip key={id} label={name} keys={key}>
            <Button
              size="sm"
              variant="ghost"
              aria-pressed={tool === id}
              disabled={id === 'node' && graph.nodes.length >= MAX_NODES}
              onClick={() => onTool(id)}
            >
              <Icon /> {name}
            </Button>
          </Tip>
        ))}
        {edgeRule === 'any' ? (
          <label className="flex h-8 items-center gap-2 px-2.5 text-[0.8125rem] font-medium">
            <input
              type="checkbox"
              className="size-4 accent-ink"
              checked={graph.directed}
              onChange={(e) => dispatch({ type: 'set-directed', directed: e.target.checked })}
            />
            One-way edges
          </label>
        ) : (
          <span className="flex h-8 items-center px-2.5 text-[0.8125rem] text-muted">
            {edgeRule === 'directed' ? 'Edges are one-way here' : 'Edges are two-way here'}
          </span>
        )}
        <div className="ml-auto flex gap-1">
          <Tip label="Undo" keys="⌘Z">
            <Button
              size="icon"
              variant="ghost"
              className="size-8"
              aria-label="Undo"
              disabled={!editor.past.length}
              onClick={() => dispatch({ type: 'undo' })}
            >
              <Undo2 />
            </Button>
          </Tip>
          <Tip label="Redo" keys="⇧⌘Z">
            <Button
              size="icon"
              variant="ghost"
              className="size-8"
              aria-label="Redo"
              disabled={!editor.future.length}
              onClick={() => dispatch({ type: 'redo' })}
            >
              <Redo2 />
            </Button>
          </Tip>
        </div>
      </div>
      <div className="flex min-h-10 flex-wrap items-center gap-2 pt-1 text-sm">
        {node ? (
          <>
            <span className="font-semibold">Node {node}</span>
            {ends !== 'none' && (
              <Button
                size="sm"
                disabled={node === from}
                onClick={() => dispatch({ type: 'set-start', id: node })}
              >
                <Play /> Start here
              </Button>
            )}
            {ends === 'both' && (
              <Button
                size="sm"
                disabled={node === to}
                onClick={() => dispatch({ type: 'set-finish', id: node })}
              >
                <Flag /> Finish here
              </Button>
            )}
            <Button size="sm" disabled={isEnd || graph.nodes.length < 2} onClick={onDelete}>
              <Trash2 /> Delete
            </Button>
            {isEnd && (
              <span className="text-muted">
                To delete it, move the {node === from ? 'start' : 'finish'} first.
              </span>
            )}
          </>
        ) : edge ? (
          <>
            <span className="font-semibold">
              Edge {edge.from} {graph.directed ? '→' : '–'} {edge.to}
            </span>
            {weighted && (
              <label className="flex items-center gap-2">
                Weight
                <input
                  // A new edge starts with its weight ready to be typed over.
                  key={`${edge.from}${edge.to}`}
                  autoFocus
                  // Shows the weight really in use after 150, 2.5 or an empty field.
                  onBlur={(e) => {
                    e.target.value = String(edge.w);
                  }}
                  onFocus={(e) => e.target.select()}
                  type="number"
                  min={-MAX_WEIGHT}
                  max={MAX_WEIGHT}
                  defaultValue={edge.w}
                  onChange={(e) => {
                    const w = e.target.valueAsNumber;
                    if (!Number.isNaN(w))
                      dispatch({ type: 'set-weight', from: edge.from, to: edge.to, w });
                  }}
                  className="h-8 w-20 rounded-md border border-muted bg-raised px-2 tabular-nums hover:border-ink"
                />
              </label>
            )}
            {graph.directed && (
              <Button
                size="sm"
                disabled={!reversible}
                onClick={() => dispatch({ type: 'reverse-edge', from: edge.from, to: edge.to })}
              >
                <ArrowLeftRight /> Turn around
              </Button>
            )}
            <Button size="sm" onClick={onDelete}>
              <Trash2 /> Delete
            </Button>
          </>
        ) : (
          <>
            <span className="text-muted">{HINTS[tool]}</span>
            {tool === 'node' && (
              <Button size="sm" disabled={graph.nodes.length >= MAX_NODES} onClick={onAddAnywhere}>
                <CirclePlus /> Add in a free spot
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
