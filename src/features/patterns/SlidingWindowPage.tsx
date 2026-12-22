import { ArrowDown, ArrowUp } from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Code } from '@/components/Code';
import { Transport } from '@/components/Transport';
import { Segmented } from '@/components/ui/segmented';
import { Note, PanelSection, Workbench } from '@/components/Workbench';
import {
  runSlidingWindow,
  SLIDING_WINDOW_CODE,
  type WindowStep,
} from '@/engine/patterns/slidingWindow';
import { useHotkeys } from '@/lib/useHotkeys';
import { cn } from '@/lib/utils';
import { randomInt, toneOf, useRun, useSyncSearch, type Parsed } from './kit';
import { Field, InputBar, Legend, Swatch } from './ui';

const MAX = 20;
const EXAMPLES = ['abcabcbb', 'bbbbb', 'pwwkew'];
const MOVE = { type: 'spring', bounce: 0, duration: 0.25 } as const;

function parse(text: string): Parsed<string> {
  if (/\s/.test(text))
    return { ok: false, error: 'Leave out spaces: each box holds one character.' };
  if ([...text].length > MAX) return { ok: false, error: `Use at most ${MAX} characters.` };
  return { ok: true, value: text };
}

function randomString() {
  const alphabet = 'abcdef'.slice(0, randomInt(3, 6));
  return Array.from(
    { length: randomInt(8, 16) },
    () => alphabet[randomInt(0, alphabet.length - 1)],
  ).join('');
}

function Strip({ chars, step }: { chars: string[]; step: WindowStep }) {
  const { left, right, repeat, ignored, bestRange } = step;
  const open = right >= left && right >= 0;
  const at = (k: number) => ({ gridColumn: k + 1 });
  return (
    <div
      className="grid w-full justify-center gap-x-1 sm:gap-x-2"
      style={{ gridTemplateColumns: `repeat(${Math.max(1, chars.length)}, minmax(0, 3rem))` }}
    >
      {chars.length > 0 && (
        <motion.div
          layout
          transition={MOVE}
          style={{ gridRow: 1, ...at(left) }}
          className="flex flex-col items-center pb-1 text-xs font-semibold"
        >
          left
          <ArrowDown aria-hidden className="size-3.5" />
        </motion.div>
      )}
      {open && (
        <motion.div
          layout
          transition={MOVE}
          aria-hidden
          style={{ gridRow: 2, gridColumn: `${left + 1} / ${right + 2}` }}
          className="border-yellow-line -m-1 rounded-lg border-2 sm:-m-1.5"
        />
      )}
      {chars.map((ch, k) => {
        const inside = open && k >= left && k <= right;
        return (
          <div
            key={k}
            style={{ gridRow: 2, ...at(k) }}
            className={cn(
              'relative flex aspect-square items-center justify-center rounded-md border font-mono text-sm font-semibold transition-colors duration-200 sm:text-lg',
              inside
                ? 'border-transparent bg-yellow text-on-yellow'
                : k === repeat
                  ? 'border-transparent bg-red text-on-red'
                  : k === ignored
                    ? 'border-dashed border-muted text-muted'
                    : k < left
                      ? 'border-line text-muted'
                      : 'border-line bg-raised text-ink',
            )}
          >
            {ch}
          </div>
        );
      })}
      {chars.map((_, k) => (
        <div
          key={k}
          style={{ gridRow: 3, ...at(k) }}
          className={cn(
            'pt-1 text-center text-[0.6875rem] leading-tight tabular-nums sm:text-xs',
            k === repeat ? 'font-semibold text-red' : 'text-muted',
          )}
        >
          {k}
          {k === repeat && <span className="block">repeat</span>}
          {k === ignored && <span className="block">old</span>}
        </div>
      ))}
      {right >= 0 && (
        <motion.div
          layout
          transition={MOVE}
          style={{ gridRow: 4, ...at(right) }}
          className="flex flex-col items-center pt-1 text-xs font-semibold"
        >
          <ArrowUp aria-hidden className="size-3.5" />
          right
        </motion.div>
      )}
      {bestRange && (
        <motion.div
          layout
          transition={MOVE}
          style={{ gridRow: 5, gridColumn: `${bestRange[0] + 1} / ${bestRange[1] + 2}` }}
          className="mt-2 border-t-2 border-blue pt-0.5 text-center text-xs font-semibold whitespace-nowrap text-blue"
        >
          best {step.best}
        </motion.div>
      )}
    </div>
  );
}

function LastSeen({ chars, step }: { chars: string[]; step: WindowStep }) {
  const current = step.right >= 0 && step.kind !== 'done' ? chars[step.right] : null;
  const fresh = step.kind !== 'repeat';
  return (
    <div className="w-full max-w-xl">
      <h2 className="mb-1.5 text-sm font-semibold">
        last <span className="font-normal text-muted">where each character was seen last</span>
      </h2>
      <ul className="flex min-h-9 flex-wrap gap-1.5">
        {step.last.map(([ch, k]) => {
          const stale = k < step.left;
          return (
            <li
              key={ch}
              className={cn(
                'flex h-8 items-center gap-1.5 rounded-md border px-2 text-sm tabular-nums',
                stale ? 'border-dashed border-muted text-muted' : 'border-line bg-raised',
                ch === current && fresh && 'border-ink font-semibold ring-1 ring-ink',
              )}
            >
              <span className="font-mono">{ch}</span>
              <span className="text-muted">→</span>
              {k}
              {stale && <span className="sr-only">(left of the window)</span>}
            </li>
          );
        })}
        {step.last.length === 0 && <li className="text-sm text-muted">Empty</li>}
      </ul>
    </div>
  );
}

export default function SlidingWindowPage() {
  const [params] = useSearchParams();
  const [s, setS] = useState(() => {
    const p = params.get('s');
    return p !== null && parse(p).ok ? p : EXAMPLES[0];
  });
  const [random, setRandom] = useState<string | null>(null);
  const chars = useMemo(() => [...s], [s]);
  const steps = useMemo(() => runSlidingWindow(s), [s]);
  const { index, step, seek, canNext, playback } = useRun(steps, s);

  const search = s === EXAMPLES[0] ? '' : new URLSearchParams({ s }).toString();
  useSyncSearch(search);

  const set = (next: string) => {
    playback.pause();
    setS(next);
  };
  const load = (id: string) => {
    if (id !== 'random') return set(id);
    const next = randomString();
    setRandom(next);
    set(next);
  };
  useHotkeys({ r: () => load('random') });

  const win = step.right >= step.left ? chars.slice(step.left, step.right + 1).join('') : '';
  const chosen = EXAMPLES.includes(s) ? s : s === random ? 'random' : null;

  return (
    <Workbench
      search={search}
      title="Sliding window"
      summary="LeetCode 3, Longest Substring Without Repeating Characters. Grow a window to the right one character at a time. When a character repeats inside it, jump the left edge just past the old copy."
      controls={
        <Segmented
          label="Example string"
          value={chosen}
          options={[
            ...EXAMPLES.map((e) => ({ value: e, label: e })),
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
              label={`String, up to ${MAX} characters`}
              value={s}
              parse={parse}
              format={(v) => v}
              onChange={set}
              className="w-72 max-w-full"
            />
          </InputBar>
          <div className="flex flex-col items-center gap-8 px-4 py-8 lg:flex-1 lg:justify-center lg:px-6">
            {chars.length > 0 ? (
              <Strip chars={chars} step={step} />
            ) : (
              <p className="text-muted">The string is empty.</p>
            )}
            <dl className="flex gap-8 text-sm">
              <div>
                <dt className="text-muted">Window</dt>
                <dd className="font-mono text-base font-semibold">
                  {win ? `'${win}'` : '–'}{' '}
                  <span className="font-sans text-sm font-normal text-muted">
                    length {[...win].length}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-muted">Best so far</dt>
                <dd className="text-base font-semibold text-blue tabular-nums">{step.best}</dd>
              </div>
            </dl>
            <LastSeen chars={chars} step={step} />
          </div>
          <Legend
            items={[
              { mark: <Swatch className="bg-yellow" />, name: 'in the window' },
              { mark: <Swatch className="bg-red" />, name: 'the repeat that moved left' },
              {
                mark: <Swatch className="border border-dashed border-muted" />,
                name: 'old copy, ignored',
              },
              { mark: <span aria-hidden className="h-0.5 w-4 bg-blue" />, name: 'best window' },
            ]}
          />
        </>
      }
      panel={
        <>
          <PanelSection title="The code, in Python">
            <Code label="Sliding window in Python" code={SLIDING_WINDOW_CODE} active={step.lines} />
          </PanelSection>
          <PanelSection title="Why it is O(n)">
            <p className="text-sm text-pretty text-muted">
              Both edges only move to the right. Each character enters the window once and leaves it
              at most once, so the work grows in step with the length of the string.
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
