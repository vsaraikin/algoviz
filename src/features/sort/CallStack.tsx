import { AnimatePresence, motion } from 'motion/react';
import type { Frame } from '@/engine/sort/quicksort';
import { cn } from '@/lib/utils';
import { columns } from './stageKit';

const SHOWN = 6;

/** Quicksort's call stack, the running call on top, each call under the slots it sorts. */
export function CallStack({ stack, slots }: { stack: Frame[]; slots: number }) {
  const top = [...stack].reverse();
  const shown = top.slice(0, SHOWN);
  return (
    <section aria-label="Call stack">
      <h3 className="mb-1.5 text-sm font-semibold">
        Call stack <span className="font-normal text-muted">running call on top</span>
      </h3>
      <ol className="flex flex-col gap-1">
        <AnimatePresence initial={false} mode="popLayout">
          {shown.map((f, k) => {
            const depth = stack.length - 1 - k;
            const empty = f.lo > f.hi;
            return (
              <motion.li
                key={depth}
                layout
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="grid h-6"
                style={columns(slots)}
              >
                <span
                  className={cn(
                    'flex min-w-0 items-center justify-center overflow-visible rounded px-1 font-mono text-[11px] whitespace-nowrap',
                    k === 0 ? 'bg-ink text-stage' : 'border border-ink/50 text-ink',
                    empty && 'border-dashed',
                  )}
                  style={{
                    gridColumn: empty
                      ? `${Math.min(f.lo, slots - 1) + 1} / span 1`
                      : `${f.lo + 1} / ${f.hi + 2}`,
                  }}
                >
                  {f.lo}..{f.hi}
                  <span className="sr-only">
                    {k === 0 ? ', running' : ', waiting'}
                    {empty ? ', empty' : ''}
                  </span>
                </span>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ol>
      {top.length > SHOWN && (
        <p className="mt-1 text-xs text-muted">and {top.length - SHOWN} more calls below</p>
      )}
    </section>
  );
}
