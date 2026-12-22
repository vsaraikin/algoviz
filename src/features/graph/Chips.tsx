import { AnimatePresence, motion } from 'motion/react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Chip fills match the node looks on the canvas, so a chip and its node share a colour. */
export type ChipTone = 'queued' | 'current' | 'done' | 'plain' | 'stale' | 'cycle';

export interface Chip {
  key: string;
  label: ReactNode;
  tone: ChipTone;
  /** Read out instead of the label's look, such as "(old entry)". */
  extra?: string;
}

const TONE: Record<ChipTone, string> = {
  queued: 'bg-yellow text-on-yellow',
  current: 'bg-red text-on-red',
  done: 'bg-blue text-on-blue',
  plain: 'border border-line bg-raised text-ink',
  stale: 'border border-dashed border-muted text-muted line-through',
  cycle: 'bg-ink text-stage',
};

/** A row of items that come and go, such as a queue, a stack or an order. */
export function Chips({ items, empty = 'Empty' }: { items: Chip[]; empty?: string }) {
  return (
    <ul className="flex min-h-9 flex-wrap items-center gap-1.5">
      <AnimatePresence mode="popLayout" initial={false}>
        {items.map((c) => (
          <motion.li
            key={c.key}
            layout
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ type: 'spring', bounce: 0, duration: 0.3 }}
            className={cn(
              'flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-semibold tabular-nums',
              TONE[c.tone],
            )}
          >
            {c.label}
            {c.extra && <span className="sr-only">({c.extra})</span>}
          </motion.li>
        ))}
      </AnimatePresence>
      {items.length === 0 && <li className="text-sm text-muted">{empty}</li>}
    </ul>
  );
}

/** A small table of facts per node. */
export function NodeTable({
  head,
  rows,
}: {
  head: string[];
  rows: { key: string; strong?: boolean; cells: ReactNode[] }[];
}) {
  return (
    <table className="w-full text-left text-sm tabular-nums">
      <thead className="text-xs text-muted">
        <tr>
          {head.map((h, i) => (
            <th key={h} className={cn('font-medium', i === 0 && 'py-1')}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} className={cn('border-t border-line', r.strong && 'font-semibold')}>
            {r.cells.map((c, i) => (
              <td key={i} className={cn(i === 0 && 'py-1.5')}>
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
