import type { HeapStep } from '@/engine/sort/heapSort';
import { num } from '@/engine/sort/types';
import { cn } from '@/lib/utils';
import { TONE_CLASS, type ToneNames } from './stageKit';
import { useWidth } from './useWidth';

const levelOf = (i: number) => Math.floor(Math.log2(i + 1));
/** Where index i sits, as fractions of the width and of the levels. */
function spot(i: number) {
  const level = levelOf(i);
  const pos = i - (2 ** level - 1);
  return { x: (pos + 0.5) / 2 ** level, level };
}

const ROW = 56;

/** The same array drawn as the binary tree it stands for: a[i] has children a[2i+1], a[2i+2]. */
export function HeapTree({ step, names }: { step: HeapStep; names: ToneNames }) {
  const [ref, width] = useWidth<HTMLDivElement>(400);
  const n = step.bars.length;
  const levels = n === 0 ? 0 : levelOf(n - 1) + 1;
  // Nodes on the most crowded level with two or more of them decide the size.
  let crowded = 0;
  for (let l = 0; l < levels; l++) if (Math.min(2 ** l, n - (2 ** l - 1)) >= 2) crowded = l;
  const size = Math.max(18, Math.min(40, (width / 2 ** crowded) * 0.78));
  const height = Math.max(1, levels) * ROW;
  const y = (level: number) => level * ROW + ROW / 2;

  return (
    <section aria-label="The heap as a tree" className="min-w-0">
      <div ref={ref} className="relative w-full" style={{ height }}>
        <svg
          aria-hidden
          className="absolute inset-0 size-full overflow-visible"
          viewBox={`0 0 ${width} ${height}`}
        >
          {step.bars.map((_, i) => {
            if (i === 0) return null;
            const a = spot((i - 1) >> 1);
            const b = spot(i);
            const inHeap = i < step.size;
            return (
              <line
                key={i}
                x1={a.x * width}
                y1={y(a.level)}
                x2={b.x * width}
                y2={y(b.level)}
                className={cn(
                  'transition-opacity duration-200',
                  inHeap ? 'stroke-ink/60' : 'stroke-line',
                )}
                strokeWidth={inHeap ? 1.5 : 1}
                strokeDasharray={inHeap ? undefined : '3 3'}
              />
            );
          })}
        </svg>
        <ol aria-label="Tree nodes" className="contents">
          {step.bars.map((b, i) => {
            const s = spot(i);
            const tone = step.tones[i];
            return (
              <li
                key={b.id}
                aria-label={`a[${i}] = ${num(b.v)}${names[tone] ? `, ${names[tone]}` : ''}`}
                className={cn(
                  'absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-semibold tabular-nums transition-[left,top,background-color,color] duration-200 ease-out',
                  TONE_CLASS[tone],
                  tone === 'normal' && 'bg-stage',
                )}
                style={{
                  left: s.x * width,
                  top: y(s.level),
                  width: size,
                  height: size,
                  fontSize: Math.max(9, Math.min(14, size * 0.4)),
                }}
              >
                {num(b.v)}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
