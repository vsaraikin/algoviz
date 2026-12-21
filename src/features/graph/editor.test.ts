import { describe, expect, it } from 'vitest';
import { GRAPH_PRESETS } from '@/engine/graph/presets';
import { DEFAULT_WEIGHT, editorReducer, newEditor, type Editor, type EditorAction } from './editor';

const start = () => newEditor(GRAPH_PRESETS[0]);
const apply = (e: Editor, ...actions: EditorAction[]) => actions.reduce(editorReducer, e);

describe('editorReducer', () => {
  it('undoes and redoes', () => {
    const a = start();
    const b = apply(a, { type: 'add-node', x: 200, y: 200 });
    expect(b.present.graph.nodes.at(-1)!.id).toBe('I');
    const c = apply(b, { type: 'undo' });
    expect(c.present).toEqual(a.present);
    expect(apply(c, { type: 'redo' }).present).toEqual(b.present);
  });

  it('counts a whole drag as one undo step', () => {
    const a = start();
    const b = apply(
      a,
      { type: 'move-node', id: 'A', x: 100, y: 100, begin: true },
      { type: 'move-node', id: 'A', x: 150, y: 150, begin: false },
      { type: 'move-node', id: 'A', x: 200, y: 200, begin: false },
    );
    expect(b.past).toHaveLength(1);
    expect(apply(b, { type: 'undo' }).present).toEqual(a.present);
  });

  it('removes the edges of a removed node', () => {
    const b = apply(start(), { type: 'remove-node', id: 'D' });
    expect(b.present.graph.edges.some((e) => e.from === 'D' || e.to === 'D')).toBe(false);
  });

  it('refuses to remove the start or the finish', () => {
    const a = start();
    expect(apply(a, { type: 'remove-node', id: 'A' })).toBe(a);
  });

  it('does not connect a node to itself or connect twice', () => {
    const a = start();
    expect(apply(a, { type: 'connect', from: 'A', to: 'A' })).toBe(a);
    expect(apply(a, { type: 'connect', from: 'B', to: 'A' })).toBe(a);
    const b = apply(a, { type: 'connect', from: 'A', to: 'H' });
    expect(b.present.graph.edges.at(-1)).toEqual({ from: 'A', to: 'H', w: DEFAULT_WEIGHT });
  });

  it('merges opposite edges when arrows are turned off', () => {
    const b = apply(
      start(),
      { type: 'set-directed', directed: true },
      { type: 'connect', from: 'B', to: 'A' },
      { type: 'set-directed', directed: false },
    );
    const ab = b.present.graph.edges.filter(
      (e) => e.from + e.to === 'AB' || e.from + e.to === 'BA',
    );
    expect(ab).toHaveLength(1);
  });

  it('keeps weights in range', () => {
    const b = apply(start(), { type: 'set-weight', from: 'A', to: 'B', w: 1e9 });
    expect(b.present.graph.edges[0].w).toBe(99);
  });
});
