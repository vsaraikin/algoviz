import { AnimatePresence, motion } from 'motion/react';
import type { CallState, MergeStep } from '@/engine/sort/mergeSort';
import { num } from '@/engine/sort/types';
import { cn } from '@/lib/utils';
import { columns, fontFor, heightOf, TONE_CLASS, type Scale } from './stageKit';
import { useWidth } from './useWidth';

/** The auxiliary array, lined up under the slots it will be copied back into. */
export function AuxRow({ step, slots, scale }: { step: MergeStep; slots: number; scale: Scale }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const font = fontFor(
    width / Math.max(1, slots),
    step.bars.map((b) => b.v),
  );
  const range = step.auxRange;
  return (
    <section aria-label="aux">
      <h3 className="mb-1.5 text-sm font-semibold">
        aux{' '}
        <span className="font-normal text-muted">
          {range ? `will be copied back over a[${range[0]}:${range[1]}]` : 'empty between merges'}
        </span>
      </h3>
      <div ref={ref} className="relative grid h-24 sm:h-28" style={columns(slots)}>
        {range &&
          Array.from({ length: range[1] - range[0] }, (_, k) => (
            <div
              key={`slot-${range[0] + k}`}
              aria-hidden
              className="px-px"
              style={{ gridColumn: range[0] + k + 1, gridRow: 1 }}
            >
              <div className="h-full rounded-[3px] border border-dashed border-line" />
            </div>
          ))}
        <ol aria-label="Values in aux" className="contents">
          <AnimatePresence initial={false}>
            {range &&
              step.aux.map((b, k) => (
                <motion.li
                  key={b.id}
                  initial={{ opacity: 0, y: -16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  aria-label={`aux[${k}] = ${num(b.v)}`}
                  className="flex items-end px-0.5"
                  style={{ gridColumn: range[0] + k + 1, gridRow: 1 }}
                >
                  <div
                    className={cn(
                      'flex min-h-5 w-full justify-center rounded-[3px] pt-0.5 font-semibold tabular-nums transition-colors duration-200',
                      TONE_CLASS[k === step.auxNew ? 'compare' : 'normal'],
                    )}
                    style={{ height: `${heightOf(b.v, scale) * 100}%`, fontSize: font }}
                  >
                    {num(b.v)}
                  </div>
                </motion.li>
              ))}
          </AnimatePresence>
        </ol>
      </div>
    </section>
  );
}

const CALL_CLASS: Record<CallState, string> = {
  waiting: 'border border-line',
  open: 'border-2 border-ink',
  running: 'bg-ink',
  done: 'bg-blue',
};
const CALL_NAME: Record<CallState, string> = {
  waiting: 'not started',
  open: 'waiting for a call inside it',
  running: 'running',
  done: 'sorted',
};

/** Every call of merge_sort, one row per level of recursion. */
export function Levels({ step, slots }: { step: MergeStep; slots: number }) {
  const depth = Math.max(0, ...step.calls.map((c) => c.depth));
  return (
    <section aria-label="Recursion levels">
      <h3 className="mb-1.5 text-sm font-semibold">
        Calls <span className="font-normal text-muted">one row per level of recursion</span>
      </h3>
      <div className="flex flex-col gap-1">
        {Array.from({ length: depth + 1 }, (_, d) => (
          <ol key={d} aria-label={`Level ${d}`} className="grid h-3" style={columns(slots)}>
            {step.calls.map((c, k) =>
              c.depth !== d || c.hi === c.lo ? null : (
                <li
                  key={k}
                  aria-label={`merge_sort(a, ${c.lo}, ${c.hi}), ${CALL_NAME[step.callStates[k]]}`}
                  className="px-px"
                  style={{ gridColumn: `${c.lo + 1} / ${c.hi + 1}`, gridRow: 1 }}
                >
                  <div
                    className={cn(
                      'h-full rounded-sm transition-colors duration-200',
                      CALL_CLASS[step.callStates[k]],
                    )}
                  />
                </li>
              ),
            )}
          </ol>
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {(['running', 'open', 'done', 'waiting'] as const).map((s) => (
          <li key={s} className="flex items-center gap-1.5">
            <span className={cn('h-2.5 w-5 rounded-sm', CALL_CLASS[s])} /> {CALL_NAME[s]}
          </li>
        ))}
      </ul>
    </section>
  );
}
