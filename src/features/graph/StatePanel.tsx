import { AnimatePresence, motion } from 'motion/react';
import { PanelSection } from '@/components/Workbench';
import type { DijkstraStep } from '@/engine/graph/dijkstra';
import { cn } from '@/lib/utils';

const show = (d: number) => (d === Infinity ? '∞' : String(d).replace('-', '−'));

export function StatePanel({ step }: { step: DijkstraStep }) {
  // The same node can be in the heap twice with one distance, so equal pairs are numbered.
  const seen = new Map<string, number>();
  const entries = step.heap.map((h) => {
    const base = `${h.v}-${h.d}`;
    const copy = seen.get(base) ?? 0;
    seen.set(base, copy + 1);
    return { ...h, key: `${base}-${copy}`, stale: h.d > step.dist[h.v] || step.done.includes(h.v) };
  });
  return (
    <>
      <PanelSection title="Heap, closest first">
        <ul className="flex min-h-9 flex-wrap items-center gap-1.5">
          <AnimatePresence mode="popLayout" initial={false}>
            {entries.map((h) => (
              <motion.li
                key={h.key}
                layout
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ type: 'spring', bounce: 0, duration: 0.3 }}
                className={cn(
                  'flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-semibold tabular-nums',
                  h.stale
                    ? 'border border-dashed border-muted text-muted line-through'
                    : 'bg-yellow text-on-yellow',
                )}
              >
                {h.v} <span className="font-normal">{show(h.d)}</span>
                {h.stale && <span className="sr-only">(old entry)</span>}
              </motion.li>
            ))}
          </AnimatePresence>
          {entries.length === 0 && <li className="text-sm text-muted">Empty</li>}
        </ul>
      </PanelSection>
      <PanelSection title="What we know about each node">
        <table className="w-full text-left text-sm tabular-nums">
          <thead className="text-xs text-muted">
            <tr>
              <th className="py-1 font-medium">Node</th>
              <th className="font-medium">Distance</th>
              <th className="font-medium">Came from</th>
              <th className="font-medium">Final</th>
            </tr>
          </thead>
          <tbody>
            {Object.keys(step.dist)
              .sort()
              .map((id) => (
                <tr
                  key={id}
                  className={cn('border-t border-line', step.current === id && 'font-semibold')}
                >
                  <td className="py-1.5">{id}</td>
                  <td>{show(step.dist[id])}</td>
                  <td>{step.prev[id] ?? '–'}</td>
                  <td>{step.done.includes(id) ? 'yes' : ''}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </PanelSection>
    </>
  );
}
