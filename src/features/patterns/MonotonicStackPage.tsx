import { ArrowUp } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Code } from '@/components/Code';
import { Transport } from '@/components/Transport';
import { Segmented } from '@/components/ui/segmented';
import { Note, PanelSection, Workbench } from '@/components/Workbench';
import {
  MONOTONIC_STACK_CODE,
  runMonotonicStack,
  type StackStep,
} from '@/engine/patterns/monotonicStack';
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

const MAX_DAYS = 14;
const MAX_TEMP = 120;
const EXAMPLES = [
  { id: 'leetcode', label: 'LeetCode', t: [73, 74, 75, 71, 69, 72, 76, 73] },
  { id: 'cooling', label: 'Cooling', t: [80, 76, 74, 74, 71, 90] },
];
const MOVE = { type: 'spring', bounce: 0, duration: 0.25 } as const;
const fits = (t: number[]) => t.length <= MAX_DAYS && t.every((x) => x >= 0 && x <= MAX_TEMP);
const parse = (text: string) =>
  parseInts(text, { min: 0, max: MAX_TEMP, most: MAX_DAYS, what: 'days' });

function Days({ t, step }: { t: number[]; step: StackStep }) {
  const n = t.length;
  const lo = Math.min(...t);
  const hi = Math.max(...t);
  const inStack = new Set(step.stack);
  const cols = { gridTemplateColumns: `repeat(${n}, minmax(0, 3.25rem))` };
  const at = (k: number) => ({ gridColumn: k + 1 });
  return (
    <div className="grid w-full justify-center gap-x-1 sm:gap-x-2" style={cols}>
      {t.map((x, k) => {
        const seen = k <= step.i || step.kind === 'done';
        const answered = step.answer[k] !== null;
        return (
          <div
            key={k}
            style={{ gridRow: 1, ...at(k) }}
            className="flex h-40 flex-col items-center justify-end sm:h-52"
          >
            <span className="text-xs tabular-nums">{x}°</span>
            <div
              style={{ height: `${22 + (hi === lo ? 50 : ((x - lo) / (hi - lo)) * 78)}%` }}
              className={cn(
                'w-4/5 rounded-t-sm transition-colors duration-200',
                k === step.popped
                  ? 'bg-red'
                  : inStack.has(k)
                    ? 'bg-yellow'
                    : answered
                      ? 'bg-blue'
                      : seen
                        ? 'bg-muted/45'
                        : 'border border-b-0 border-dashed border-muted',
              )}
            />
          </div>
        );
      })}
      <div style={{ gridRow: 2, gridColumn: `1 / ${n + 1}` }} className="border-t border-ink" />
      {t.map((_, k) => (
        <span
          key={k}
          style={{ gridRow: 3, ...at(k) }}
          className="pt-1 text-center text-xs text-muted tabular-nums"
        >
          day {k}
        </span>
      ))}
      {step.i >= 0 && (
        <motion.span
          layout
          transition={MOVE}
          style={{ gridRow: 4, ...at(step.i) }}
          className="flex flex-col items-center text-xs font-semibold"
        >
          <ArrowUp aria-hidden className="size-3.5" />i
        </motion.span>
      )}
      <span
        style={{ gridRow: 5, gridColumn: `1 / ${n + 1}` }}
        className="mt-3 text-xs font-medium text-muted"
      >
        answer
      </span>
      {step.answer.map((a, k) => (
        <span
          key={k}
          style={{ gridRow: 6, ...at(k) }}
          className={cn(
            'flex h-8 items-center justify-center rounded-md border text-sm font-semibold tabular-nums transition-colors duration-200',
            a === null
              ? 'border-dashed border-line text-muted'
              : k === step.popped
                ? 'border-transparent bg-red text-on-red'
                : 'border-line bg-raised',
          )}
        >
          {a ?? '·'}
        </span>
      ))}
      {step.popped !== null && step.i > step.popped && (
        <motion.div
          layout
          transition={MOVE}
          style={{ gridRow: 7, gridColumn: `${step.popped + 1} / ${step.i + 2}` }}
          className="mt-2 border-t-2 border-red pt-0.5 text-center text-xs font-semibold whitespace-nowrap text-red"
        >
          waited {step.i - step.popped}
        </motion.div>
      )}
    </div>
  );
}

function Stack({ t, step }: { t: number[]; step: StackStep }) {
  return (
    <div className="w-40 shrink-0">
      <h2 className="mb-1.5 text-sm font-semibold">
        Stack <span className="font-normal text-muted">top first</span>
      </h2>
      <ul className="flex min-h-9 flex-col gap-1.5">
        <AnimatePresence mode="popLayout" initial={false}>
          {[...step.stack].reverse().map((k) => (
            <motion.li
              key={k}
              layout
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: 16 }}
              transition={{ type: 'spring', bounce: 0, duration: 0.25 }}
              className="flex h-8 items-center justify-between rounded-md bg-yellow px-2.5 text-sm text-on-yellow tabular-nums"
            >
              <span className="font-semibold">day {k}</span>
              {t[k]}°
            </motion.li>
          ))}
        </AnimatePresence>
        {step.stack.length === 0 && <li className="text-sm text-muted">Empty</li>}
      </ul>
    </div>
  );
}

export default function MonotonicStackPage() {
  const [params] = useSearchParams();
  const [t, setT] = useState(() => intsFromParam(params.get('t'), fits) ?? EXAMPLES[0].t);
  const [random, setRandom] = useState<string | null>(null);
  const key = intsToParam(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key stands for t
  const steps = useMemo(() => runMonotonicStack(t), [key]);
  const { index, step, seek, canNext, playback } = useRun(steps, key);

  const search =
    key === intsToParam(EXAMPLES[0].t) ? '' : new URLSearchParams({ t: key }).toString();
  useSyncSearch(search);

  const set = (next: number[]) => {
    playback.pause();
    setT(next);
  };
  const load = (id: string) => {
    if (id !== 'random') return set(EXAMPLES.find((e) => e.id === id)!.t);
    const next = Array.from({ length: randomInt(7, 12) }, () => randomInt(60, 80));
    setRandom(intsToParam(next));
    set(next);
  };
  useHotkeys({ r: () => load('random') });

  const chosen =
    EXAMPLES.find((e) => intsToParam(e.t) === key)?.id ?? (key === random ? 'random' : null);

  return (
    <Workbench
      search={search}
      title="Monotonic stack"
      summary="LeetCode 739, Daily Temperatures. For each day, how many days until a warmer one? Keep the days still waiting on a stack, coldest on top. A warmer day pops every cooler day off the top and answers them."
      controls={
        <Segmented
          label="Example temperatures"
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
              label={`Temperatures, up to ${MAX_DAYS} days, 0 to ${MAX_TEMP}`}
              value={t.join(', ')}
              parse={parse}
              format={(v) => v.join(', ')}
              onChange={set}
              className="w-96 max-w-full"
            />
          </InputBar>
          <div className="flex flex-col items-center gap-8 px-4 py-8 lg:flex-1 lg:flex-row lg:items-start lg:justify-center lg:px-6 lg:pt-16">
            {t.length > 0 ? (
              <Days t={t} step={step} />
            ) : (
              <p className="text-muted">There are no days.</p>
            )}
            <Stack t={t} step={step} />
          </div>
          <Legend
            items={[
              { mark: <Swatch className="bg-yellow" />, name: 'waiting in the stack' },
              { mark: <Swatch className="bg-red" />, name: 'answered on this step' },
              { mark: <Swatch className="bg-blue" />, name: 'answered' },
              {
                mark: <Swatch className="border border-dashed border-muted" />,
                name: 'not reached',
              },
            ]}
          />
        </>
      }
      panel={
        <>
          <PanelSection title="The code, in Python">
            <Code
              label="Monotonic stack in Python"
              code={MONOTONIC_STACK_CODE}
              active={step.lines}
            />
          </PanelSection>
          <PanelSection title="Why it is O(n)">
            <p className="text-sm text-pretty text-muted">
              Every day is pushed once and popped at most once, so the inner loop runs at most n
              times in total. The stack never has a warmer day above a cooler one: a warmer day
              would have popped it.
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
