import { ArrowUp } from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Code } from '@/components/Code';
import { Transport } from '@/components/Transport';
import { Segmented } from '@/components/ui/segmented';
import { Note, PanelSection, Workbench } from '@/components/Workbench';
import {
  runTwoPointers,
  TWO_POINTERS_CODE,
  type ContainerStep,
} from '@/engine/patterns/twoPointers';
import { useHotkeys } from '@/lib/useHotkeys';
import { cn } from '@/lib/utils';
import {
  intsFromParam,
  intsToParam,
  parseInts,
  randomInt,
  toneOf,
  useRun,
  useSyncSearch,
} from './kit';
import { Field, InputBar, Legend, Swatch } from './ui';

const MAX_BARS = 16;
const MAX_HEIGHT = 20;
const EXAMPLES = [
  { id: 'leetcode', label: 'LeetCode', h: [1, 8, 6, 2, 5, 4, 8, 3, 7] },
  { id: 'two-tall', label: 'Two tall', h: [2, 9, 3, 4, 9, 1] },
];
const MOVE = { type: 'spring', bounce: 0, duration: 0.25 } as const;
const fits = (h: number[]) => h.length <= MAX_BARS && h.every((x) => x >= 0 && x <= MAX_HEIGHT);
const parse = (text: string) =>
  parseInts(text, { min: 0, max: MAX_HEIGHT, most: MAX_BARS, what: 'bars' });

function Bars({ h, step }: { h: number[]; step: ContainerStep }) {
  const n = h.length;
  const top = Math.max(1, ...h);
  const { left, right, moving, bestPair } = step;
  const live = left < right;
  // Columns have no gap, so the centre of bar k sits at (k + 0.5) / n of the width.
  const span = (a: number, b: number, height: number) => ({
    left: `${((a + 0.5) / n) * 100}%`,
    width: `${((b - a) / n) * 100}%`,
    height: `${(height / top) * 100}%`,
  });
  const water = live ? Math.min(h[left], h[right]) : 0;
  return (
    <div className="w-full max-w-3xl">
      <div className="relative h-52 sm:h-72">
        {live && (
          <motion.div
            aria-hidden
            initial={false}
            animate={span(left, right, water)}
            transition={MOVE}
            className="absolute bottom-0 border-t-2 border-blue bg-blue/20"
          />
        )}
        {bestPair && (
          <motion.div
            aria-hidden
            initial={false}
            animate={span(bestPair[0], bestPair[1], Math.min(h[bestPair[0]], h[bestPair[1]]))}
            transition={MOVE}
            className="absolute bottom-0 z-20 border-2 border-dashed border-ink"
          >
            <span className="absolute top-0.5 left-1.5 text-xs font-semibold whitespace-nowrap">
              best {step.best}
            </span>
          </motion.div>
        )}
        <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
          {h.map((x, k) => {
            const dropped = k < left || k > right;
            const end = k === left || k === right;
            return (
              <div key={k} className="relative z-10 flex flex-col items-center justify-end">
                <span className="text-xs text-muted tabular-nums">{x}</span>
                <div
                  style={{ height: `${(x / top) * 100}%` }}
                  className={cn(
                    'w-3/5 min-w-1.5 rounded-t-sm transition-colors duration-200',
                    k === moving
                      ? 'bg-red'
                      : end
                        ? 'bg-ink'
                        : dropped
                          ? 'border border-b-0 border-dashed border-muted'
                          : 'bg-muted/45',
                  )}
                />
              </div>
            );
          })}
        </div>
      </div>
      <div
        className="grid border-t border-ink pt-1"
        style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}
      >
        {h.map((_, k) => (
          <span key={k} className="text-center text-xs text-muted tabular-nums">
            {k}
          </span>
        ))}
        {[
          { at: left, name: 'left' },
          { at: right, name: 'right' },
        ].map(
          (p) =>
            n > 0 &&
            p.at >= 0 &&
            p.at < n && (
              <motion.span
                key={p.name}
                layout
                transition={MOVE}
                style={{ gridRow: 2, gridColumn: p.at + 1 }}
                className={cn(
                  'flex flex-col items-center text-xs font-semibold',
                  p.at === moving && 'text-red',
                  left === right && p.name === 'right' && 'translate-y-8',
                )}
              >
                <ArrowUp aria-hidden className="size-3.5" />
                {p.name}
              </motion.span>
            ),
        )}
      </div>
    </div>
  );
}

export default function TwoPointersPage() {
  const [params] = useSearchParams();
  const [h, setH] = useState(() => intsFromParam(params.get('h'), fits) ?? EXAMPLES[0].h);
  const [random, setRandom] = useState<string | null>(null);
  const key = intsToParam(h);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key stands for h
  const steps = useMemo(() => runTwoPointers(h), [key]);
  const { index, step, seek, canNext, playback } = useRun(steps, key);

  const search =
    key === intsToParam(EXAMPLES[0].h) ? '' : new URLSearchParams({ h: key }).toString();
  useSyncSearch(search);

  const set = (next: number[]) => {
    playback.pause();
    setH(next);
  };
  const load = (id: string) => {
    if (id !== 'random') return set(EXAMPLES.find((e) => e.id === id)!.h);
    const next = Array.from({ length: randomInt(6, 12) }, () => randomInt(1, 12));
    setRandom(intsToParam(next));
    set(next);
  };
  useHotkeys({ r: () => load('random') });

  const chosen =
    EXAMPLES.find((e) => intsToParam(e.h) === key)?.id ?? (key === random ? 'random' : null);
  const { left, right, area } = step;

  return (
    <Workbench
      search={search}
      title="Two pointers"
      summary="LeetCode 11, Container With Most Water. Start with the widest container, then keep dropping the lower of the two end bars. A narrower container that keeps the lower bar can never hold more."
      controls={
        <Segmented
          label="Example heights"
          value={chosen}
          options={[
            ...EXAMPLES.map((e) => ({ value: e.id, label: e.label })),
            { value: 'random', label: 'Random' },
          ]}
          onChange={load}
          onRepeat={(id) => id === 'random' && load(id)}
        />
      }
      note={<Note tone={toneOf(step.kind)} text={step.note} playing={playback.playing} />}
      stage={
        <>
          <InputBar>
            <Field
              label={`Heights, up to ${MAX_BARS} numbers from 0 to ${MAX_HEIGHT}`}
              value={h.join(', ')}
              parse={parse}
              format={(v) => v.join(', ')}
              onChange={set}
              className="w-96 max-w-full"
            />
          </InputBar>
          <div className="flex flex-col items-center gap-6 px-4 py-8 lg:flex-1 lg:justify-center lg:px-6">
            <p className="min-h-6 text-center font-mono text-sm">
              {area !== null ? (
                <>
                  area = ({right} − {left}) × min({h[left]}, {h[right]}) ={' '}
                  <span className="font-semibold">{area}</span>
                </>
              ) : (
                <span className="font-sans text-muted">
                  {h.length < 2 ? 'Fewer than two bars.' : 'area = width × the lower end bar'}
                </span>
              )}
            </p>
            {h.length > 0 ? (
              <Bars h={h} step={step} />
            ) : (
              <p className="text-muted">There are no bars.</p>
            )}
            <dl className="text-sm">
              <dt className="text-muted">Best so far</dt>
              <dd className="text-base font-semibold tabular-nums">{step.best}</dd>
            </dl>
          </div>
          <Legend
            items={[
              { mark: <Swatch className="border-t-2 border-blue bg-blue/20" />, name: 'water' },
              { mark: <Swatch className="bg-ink" />, name: 'the two ends' },
              { mark: <Swatch className="bg-red" />, name: 'lower end, dropped next' },
              { mark: <Swatch className="border border-dashed border-muted" />, name: 'dropped' },
              { mark: <Swatch className="border-2 border-dashed border-ink" />, name: 'best' },
            ]}
          />
        </>
      }
      panel={
        <>
          <PanelSection title="The code, in Python">
            <Code label="Two pointers in Python" code={TWO_POINTERS_CODE} active={step.lines} />
          </PanelSection>
          <PanelSection title="Why the lower bar moves">
            <p className="text-sm text-pretty text-muted">
              The water is only as high as the lower end. Moving the higher end makes the container
              narrower and can't raise that limit, so it can only lose. Moving the lower end is the
              only move that might find a higher limit. Each step drops one bar for good, so the
              whole run is O(n).
            </p>
          </PanelSection>
        </>
      }
      transport={
        <Transport
          index={index}
          length={steps.length}
          canNext={canNext}
          playback={playback}
          onNext={() => seek(index + 1)}
          onSeek={seek}
        />
      }
    />
  );
}
