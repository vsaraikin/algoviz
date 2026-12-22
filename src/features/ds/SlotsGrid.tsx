import { motion } from 'motion/react';
import { probeDistance, SLOTS_PER_LINE, type HashStep } from '@/engine/ds/hashMap';
import { cn } from '@/lib/utils';

const MOVE = { duration: 0.22, ease: [0.22, 1, 0.36, 1] } as const;

/** The flat array, one row per 64-byte cache line. */
export function SlotsGrid({ step }: { step: HashStep }) {
  const cap = step.slots.length;
  const rows = Array.from({ length: cap / SLOTS_PER_LINE }, (_, r) =>
    Array.from({ length: SLOTS_PER_LINE }, (_, c) => r * SLOTS_PER_LINE + c),
  );
  return (
    <div className="grid w-full max-w-[46rem] gap-3">
      {rows.map((row, r) => (
        <section
          key={r}
          aria-label={`Cache line ${r}, slots ${row[0]} to ${row[row.length - 1]}`}
          className="rounded-lg border border-line p-1.5 sm:p-2"
        >
          <h3 className="mb-1.5 px-0.5 text-xs text-muted">
            cache line {r} · 64 bytes · slots {row[0]}–{row[row.length - 1]}
          </h3>
          <ol className="grid grid-cols-8 gap-1 sm:gap-1.5">
            {row.map((i) => {
              const slot = step.slots[i];
              const probe = step.probes.indexOf(i);
              const isGap = step.gap === i;
              const here = step.current === i;
              const probed = probe !== -1 && !isGap;
              return (
                <li
                  key={i}
                  aria-label={`Slot ${i}: ${isGap ? 'gap' : slot ? `key ${slot.key}, value ${slot.val}` : 'empty'}${probe !== -1 ? `, probe ${probe + 1}` : ''}${step.home === i ? ', home of the key' : ''}`}
                  className="relative flex flex-col items-center"
                >
                  <div
                    className={cn(
                      'relative flex aspect-[4/5] w-full flex-col items-center justify-center rounded-md border transition-colors duration-200',
                      isGap
                        ? 'border-2 border-dashed border-red'
                        : probed
                          ? 'border-ink bg-yellow text-on-yellow'
                          : slot
                            ? 'border-ink/40 bg-raised'
                            : 'border-line bg-panel/60',
                      here && 'ring-[3px] ring-ink ring-offset-1 ring-offset-stage',
                    )}
                  >
                    <span
                      className={cn(
                        'absolute top-0.5 left-1 text-[0.625rem] tabular-nums',
                        probed ? 'text-on-yellow/80' : 'text-muted',
                      )}
                    >
                      {i}
                    </span>
                    {probe !== -1 && (
                      <span className="absolute -top-2 -right-1.5 grid size-4.5 place-items-center rounded-full bg-ink text-[0.625rem] font-bold text-stage tabular-nums sm:size-5">
                        {probe + 1}
                      </span>
                    )}
                    {slot && (
                      <motion.div
                        layoutId={`hm-${slot.key}`}
                        transition={MOVE}
                        className="flex flex-col items-center leading-tight"
                      >
                        <span className="text-[0.9375rem] font-semibold tabular-nums sm:text-lg">
                          {slot.key}
                        </span>
                        <span
                          className={cn(
                            'hidden text-[0.6875rem] tabular-nums sm:block',
                            probed ? 'text-on-yellow/80' : 'text-muted',
                          )}
                        >
                          = {slot.val}
                        </span>
                      </motion.div>
                    )}
                    {isGap && <span className="text-[0.6875rem] font-semibold">gap</span>}
                    {slot && (
                      <span
                        className={cn(
                          'absolute right-1 bottom-0.5 text-[0.625rem] tabular-nums',
                          probed ? 'text-on-yellow/80' : 'text-muted',
                        )}
                        title="Distance from its home slot"
                      >
                        +{probeDistance(slot.key, i, cap)}
                      </span>
                    )}
                  </div>
                  <span
                    className={cn(
                      'mt-1 h-4 rounded-sm px-1 text-[0.625rem] leading-4 font-semibold',
                      step.home === i ? 'bg-blue text-on-blue' : 'invisible',
                    )}
                  >
                    home
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
