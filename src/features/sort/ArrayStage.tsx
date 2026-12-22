import { motion } from 'motion/react';
import { num, type ArrayStep, type Tone } from '@/engine/sort/types';
import { cn } from '@/lib/utils';
import { columns, fontFor, heightOf, TONE_CLASS, type Scale, type ToneNames } from './stageKit';
import { useWidth } from './useWidth';

const POINTER_ROW = 16;
const POINTER_ROWS = 3;

interface Props {
  step: ArrayStep;
  scale: Scale;
  names: ToneNames;
  /** Leaves room for one slot past the end, where `hi = len(a)` points. */
  endSlot?: boolean;
  /** Draws a dashed line at this value. */
  target?: { value: number; label: string } | null;
  className?: string;
}

/** The array: bars with their values, indices under them, pointers above, ranges shaded. */
export function ArrayStage({ step, scale, names, endSlot = false, target, className }: Props) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const n = step.bars.length;
  const slots = n + (endSlot ? 1 : 0);
  const col = width / Math.max(1, slots);
  const font = fontFor(
    col,
    step.bars.map((b) => b.v),
  );
  const gap = col < 14 ? 1 : col < 30 ? 2 : 4;
  const pct = (i: number) => `${(i / Math.max(1, slots)) * 100}%`;

  // Labels that would overlap go on a higher row.
  const charW = 11 * 0.62;
  const rows = new Map<string, number>();
  const ends: number[] = [];
  for (const p of [...step.pointers].sort((a, b) => a.at - b.at)) {
    const half = (p.name.length * charW + 6) / 2;
    const x = (p.at + 0.5) * col;
    let row = ends.findIndex((end) => end < x - half);
    if (row === -1) row = Math.min(ends.length, POINTER_ROWS - 1);
    ends[row] = x + half;
    rows.set(p.name, row);
  }

  return (
    <div ref={ref} className={cn('relative w-full select-none', className)}>
      <div className="relative" style={{ height: POINTER_ROW * POINTER_ROWS + 6 }} aria-hidden>
        {step.pointers.map((p) => {
          const row = rows.get(p.name) ?? 0;
          return (
            <div
              key={p.name}
              className="absolute bottom-0 flex -translate-x-1/2 flex-col items-center transition-[left] duration-200 ease-out"
              style={{ left: pct(p.at + 0.5), height: (row + 1) * POINTER_ROW + 6 }}
            >
              <span className="font-mono text-[11px] leading-[14px] font-semibold whitespace-nowrap">
                {p.name}
              </span>
              <span className="w-px flex-1 bg-ink/50" />
              <svg viewBox="0 0 8 5" className="size-2 fill-ink">
                <path d="M0 0h8L4 5z" />
              </svg>
            </div>
          );
        })}
      </div>
      <p className="sr-only">{step.pointers.map((p) => `${p.name} is at ${p.at}`).join(', ')}</p>

      <div className="relative h-44 sm:h-52">
        {step.band && (
          <div
            aria-hidden
            className="absolute inset-y-0 rounded-md bg-panel ring-1 ring-line transition-[left,width] duration-200 ease-out"
            style={{ left: pct(step.band[0]), width: pct(step.band[1] - step.band[0]) }}
          />
        )}
        {target && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 border-t border-ink/60"
            style={{
              bottom: `${Math.min(1, Math.max(0, heightOf(target.value, scale))) * 100}%`,
            }}
          >
            <span className="absolute right-0 bottom-0.5 rounded bg-stage/90 px-1 text-xs font-medium">
              {target.label}
            </span>
          </div>
        )}
        <ol aria-label="The array" className="absolute inset-0 grid" style={columns(slots)}>
          {step.bars.map((b, i) => {
            const tone = step.tones[i];
            return (
              <motion.li
                key={b.id}
                layout="position"
                transition={{ type: 'spring', bounce: 0, duration: 0.25 }}
                aria-label={`a[${i}] = ${num(b.v)}${names[tone] ? `, ${names[tone]}` : ''}`}
                className="relative flex h-full items-end"
                style={{ paddingInline: gap }}
              >
                <div
                  className={cn(
                    'flex min-h-5 w-full justify-center rounded-[3px] pt-0.5 font-semibold tabular-nums transition-colors duration-200',
                    TONE_CLASS[tone],
                  )}
                  style={{ height: `${heightOf(b.v, scale) * 100}%`, fontSize: font }}
                >
                  {num(b.v)}
                </div>
              </motion.li>
            );
          })}
          {endSlot && (
            <li
              aria-label={`${n}, one past the end`}
              className="flex h-full items-end"
              style={{ paddingInline: gap }}
            >
              <div className="h-5 w-full rounded-[3px] border border-dashed border-ink/30" />
            </li>
          )}
        </ol>
      </div>

      <div aria-hidden className="mt-1 grid text-muted tabular-nums" style={columns(slots)}>
        {Array.from({ length: slots }, (_, i) => (
          <span
            key={i}
            className="text-center leading-tight"
            style={{ fontSize: Math.min(12, font) }}
          >
            {i}
          </span>
        ))}
      </div>

      <div aria-label="Parts of the array" className="mt-1 grid min-h-9" style={columns(slots)}>
        {step.spans.map((s) => (
          <div
            key={`${s.label}-${s.from}`}
            className="flex flex-col items-center"
            style={{ gridColumn: `${s.from + 1} / ${s.to + 1}`, gridRow: 1 }}
          >
            <span
              aria-hidden
              className="h-1.5 w-[calc(100%-4px)] border-x border-b border-ink/60"
            />
            <span className="mt-0.5 text-xs whitespace-nowrap">
              <span className="sr-only">
                {s.from} to {s.to - 1}:{' '}
              </span>
              {s.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Legend({ items, note }: { items: { tone: Tone; name: string }[]; note?: string }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-5 gap-y-1 px-4 pb-3 text-sm lg:px-6">
      {items.map((l) => (
        <li key={l.name} className="flex items-center gap-2">
          <span className={cn('size-3 rounded-[3px]', TONE_CLASS[l.tone])} /> {l.name}
        </li>
      ))}
      {note && <li className="text-muted">{note}</li>}
    </ul>
  );
}
