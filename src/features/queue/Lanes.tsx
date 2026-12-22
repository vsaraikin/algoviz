import { useEffect, useRef } from 'react';
import type { OpKind } from '@/engine/queue';
import { OpMark } from './OpMark';
import { OP_NAMES } from './opNames';
import { ThreadChip } from './ThreadCard';
import { threadColor } from './threadColors';

/** Only what the timeline needs, so any concurrency page can use it. */
interface Props {
  variant: { threads: readonly { name: string }[] };
  steps: readonly { thread: number | null; kind: OpKind | 'init' }[];
  index: number;
  onSeek: (index: number) => void;
  /** What each mark means on this page. The queue's names by default. */
  opNames?: Partial<Record<OpKind, string>>;
}

const COL = 24;

/**
 * The run as one lane per thread, time going right. It shows who ran when,
 * which is the whole story of a concurrent bug, and doubles as the scrubber.
 */
export function Lanes({ variant, steps, index, onSeek, opNames }: Props) {
  const names = { ...OP_NAMES, ...opNames };
  const box = useRef<HTMLDivElement>(null);
  const width = steps.length * COL;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const x = index * COL;
    if (x < el.scrollLeft + COL || x > el.scrollLeft + el.clientWidth - COL * 3)
      el.scrollLeft = x - el.clientWidth / 2;
  }, [index, steps.length]);

  const seekTo = (clientX: number) => {
    const el = box.current!;
    const x = clientX - el.getBoundingClientRect().left + el.scrollLeft;
    onSeek(Math.min(steps.length - 1, Math.max(0, Math.floor(x / COL))));
  };

  return (
    <div className="flex">
      <div className="shrink-0 pr-2" aria-hidden>
        {variant.threads.map((t) => (
          <div key={t.name} className="flex h-6 items-center">
            <ThreadChip name={t.name} />
          </div>
        ))}
      </div>
      <div
        ref={box}
        role="slider"
        tabIndex={0}
        aria-label="Timeline"
        aria-valuemin={0}
        aria-valuemax={steps.length - 1}
        aria-valuenow={index}
        aria-valuetext={`Step ${index}${steps[index].thread === null ? '' : `, ${variant.threads[steps[index].thread].name} ${names[steps[index].kind as OpKind]}`}`}
        className="relative flex-1 cursor-pointer overflow-x-auto overflow-y-hidden rounded-md bg-raised"
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse') e.currentTarget.setPointerCapture(e.pointerId);
          seekTo(e.clientX);
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse' && e.buttons === 1) seekTo(e.clientX);
        }}
      >
        <div className="relative" style={{ width, height: variant.threads.length * 24 }}>
          <div
            className="absolute inset-y-0 rounded-sm border-2 border-ink bg-ink/8 transition-[left] duration-150"
            style={{ left: index * COL, width: COL }}
          />
          {variant.threads.map((t, i) => (
            <div
              key={t.name}
              className="absolute inset-x-0 h-px bg-line"
              style={{ top: i * 24 + 12 }}
            />
          ))}
          {steps.map(
            (s, i) =>
              s.thread !== null && (
                <div
                  key={i}
                  title={`${variant.threads[s.thread].name} ${names[s.kind as OpKind]}`}
                  className="absolute grid size-6 place-items-center"
                  style={{ left: i * COL, top: s.thread * 24, opacity: i > index ? 0.4 : 1 }}
                >
                  <span className="rounded-sm bg-raised">
                    <OpMark
                      kind={s.kind as OpKind}
                      color={threadColor(variant.threads[s.thread].name).line}
                    />
                  </span>
                </div>
              ),
          )}
        </div>
      </div>
    </div>
  );
}
