import { FlaskConical, RotateCcw, SearchCheck } from 'lucide-react';
import { useEffect, useReducer, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { Code } from '@/components/Code';
import { Transport } from '@/components/Transport';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { Note, PanelSection, Workbench } from '@/components/Workbench';
import { nextInstructionOf, type SimState } from '@/engine/concurrency/sim';
import {
  checkVariant,
  type ConcurrentAlgorithm,
  type ConcurrentStep,
  type ConcurrentVariant,
} from '@/engine/concurrency/variant';
import type { OpKind } from '@/engine/queue/types';
import { useHotkeys } from '@/lib/useHotkeys';
import { usePlayback } from '@/lib/usePlayback';
import { Lanes } from '../queue/Lanes';
import { OpMark } from '../queue/OpMark';
import { ThreadButton, ThreadChip } from '../queue/ThreadCard';
import { MAX_STEPS, newRun, parseSchedule, runReducer, scheduleOf, type Run } from './run';

type Scheduler = 'random' | 'turns';

export interface StageProps<S extends SimState, T> {
  variant: ConcurrentVariant<S, T>;
  step: ConcurrentStep<S, T>;
  /** The step before, to see what just changed. Null at the start. */
  prev: ConcurrentStep<S, T> | null;
}

interface Props<S extends SimState, T> {
  algorithm: ConcurrentAlgorithm<S, T>;
  Stage: (props: StageProps<S, T>) => ReactNode;
  /** What a thread holds privately, for its card. */
  detail: (variant: ConcurrentVariant<S, T>, state: S, thread: number) => ReactNode;
  /** Said under the code: what this model of the algorithm leaves out. */
  modelNote: ReactNode;
  /** Extra sections for the side panel. */
  children?: ReactNode;
}

/** Thread names in a note get their colour, so the eye can go straight to the picture. */
export function NoteText({ text, names }: { text: string; names: readonly string[] }) {
  const pattern = new RegExp(`\\b(${names.join('|')})\\b`);
  return text
    .split(pattern)
    .map((part, i) =>
      i % 2 ? <ThreadChip key={i} name={part} className="mx-px align-[0.08em] text-sm" /> : part,
    );
}

/** The page for every concurrency algorithm that is not a queue: threads, a picture, a checker. */
export function ConcurrencyPage<S extends SimState, T>({
  algorithm,
  Stage,
  detail,
  modelNote,
  children,
}: Props<S, T>) {
  const [params, setParams] = useSearchParams();
  const [run, dispatch] = useReducer(
    (r: Run<S, T>, a: Parameters<typeof runReducer<S, T>>[1]) => runReducer(r, a),
    null,
    () => {
      const variant =
        algorithm.variants.find((v) => v.id === params.get('v')) ?? algorithm.variants[0];
      return newRun(variant, parseSchedule(params.get('s'), variant.threads.length), 'end');
    },
  );
  const [scheduler, setScheduler] = useState<Scheduler>('random');
  const [verdict, setVerdict] = useState<string | null>(null);

  const { variant, steps, index } = run;
  const step = steps[index];
  const { state } = step;
  const atEnd = index === steps.length - 1;
  const canNext = !atEnd || steps.length <= MAX_STEPS;
  const names = variant.threads.map((t) => t.name);

  const forward = () => {
    if (!atEnd) return dispatch({ type: 'seek', index: index + 1 });
    const n = variant.threads.length;
    const thread =
      scheduler === 'random' ? Math.floor(Math.random() * n) : ((step.thread ?? -1) + 1) % n;
    dispatch({ type: 'thread', thread });
  };
  const playback = usePlayback((byTimer) => {
    // Stop on a bug, so there is time to read what went wrong.
    if (!canNext || (byTimer && step.violation)) return false;
    forward();
    return true;
  });

  const runThread = (thread: number) => {
    playback.pause();
    if (index < MAX_STEPS) dispatch({ type: 'thread', thread });
  };
  const load = (id: string) => {
    playback.pause();
    setVerdict(null);
    dispatch({ type: 'load', variant: algorithm.variants.find((v) => v.id === id)! });
  };
  const loadSchedule = (schedule: readonly number[]) => {
    playback.pause();
    dispatch({ type: 'load', variant, schedule });
  };
  const check = () => {
    const r = checkVariant(variant);
    const states = r.states.toLocaleString('en');
    if (r.kind === 'bug') {
      loadSchedule(r.schedule);
      setVerdict(
        `Found a bug after ${states} states. It takes ${r.schedule.length} steps and no schedule is shorter. It is loaded, press Play.`,
      );
    } else if (r.kind === 'ok') {
      const limits = variant.threads.map((t, i) => `${variant.quota[i]} for ${t.name}`);
      setVerdict(
        `Tried every order of steps: ${states} states, with up to ${limits.slice(0, -1).join(', ')} and ${limits.at(-1)} finished operations. ${algorithm.promise}`,
      );
    } else {
      setVerdict(`Stopped after ${states} states without finding a bug.`);
    }
  };

  useHotkeys(
    Object.fromEntries(variant.threads.map((_, i) => [String(i + 1), () => runThread(i)])),
  );

  const { playing } = playback;
  const query = new URLSearchParams();
  if (variant !== algorithm.variants[0]) query.set('v', variant.id);
  if (index > 0) query.set('s', scheduleOf(run, index));
  const search = query.toString();
  // The address follows the screen, but not while playing: browsers limit how often it may change.
  useEffect(() => {
    if (playing) return;
    const id = window.setTimeout(() => setParams(search, { replace: true }), 250);
    return () => window.clearTimeout(id);
  }, [search, playing, setParams]);

  const cards = (side: 'left' | 'right') =>
    variant.threads.map(
      (t, i) =>
        t.side === side && (
          <ThreadButton
            key={t.name}
            name={t.name}
            role={t.role}
            thread={i}
            label={nextInstructionOf(variant, state, i).label}
            detail={detail(variant, state, i)}
            justRan={step.thread === i}
            disabled={index >= MAX_STEPS}
            onRun={() => runThread(i)}
          />
        ),
    );

  const lanes = (
    <Lanes
      variant={variant}
      steps={steps}
      index={index}
      opNames={algorithm.opNames}
      onSeek={(i) => {
        playback.pause();
        dispatch({ type: 'seek', index: i });
      }}
    />
  );

  const legend = Object.entries(algorithm.opNames) as [OpKind, string][];

  return (
    <Workbench
      search={search}
      title={algorithm.name}
      summary={variant.summary}
      controls={
        <Segmented
          label="Version"
          value={variant.id}
          options={algorithm.variants.map((v) => ({ value: v.id, label: v.name }))}
          onChange={load}
        />
      }
      note={
        <Note tone={step.violation ? 'bug' : 'normal'} text={step.note} playing={playing}>
          <NoteText text={step.note} names={names} />
        </Note>
      }
      stage={
        <>
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2 lg:px-6">
            <Button size="sm" onClick={check}>
              <SearchCheck /> Try every schedule
            </Button>
            {variant.demo && (
              <Button
                size="sm"
                onClick={() => {
                  setVerdict('The failing example is loaded. Press Play, or step through it.');
                  loadSchedule(variant.demo!);
                }}
              >
                <FlaskConical /> Load the failing example
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto"
              disabled={steps.length === 1}
              onClick={() => load(variant.id)}
            >
              <RotateCcw /> Reset
            </Button>
          </div>
          <p
            role="status"
            aria-label="Check result"
            className={
              verdict ? 'border-b border-line bg-panel px-4 py-2.5 text-sm lg:px-6' : 'sr-only'
            }
          >
            {verdict}
          </p>
          <div className="grid flex-1 grid-cols-2 items-center gap-3 p-4 min-[1400px]:grid-cols-[10.5rem_minmax(0,1fr)_10.5rem] min-[1400px]:px-6 lg:min-h-0 lg:grid-cols-[9rem_minmax(0,1fr)_9rem] lg:gap-4">
            <div className="order-2 grid gap-3 self-stretch lg:order-1 lg:content-center">
              {cards('left')}
            </div>
            <div className="order-1 col-span-2 min-w-0 lg:order-2 lg:col-span-1">
              <Stage variant={variant} step={step} prev={index > 0 ? steps[index - 1] : null} />
            </div>
            <div className="order-3 grid gap-3 self-stretch lg:content-center">
              {cards('right')}
            </div>
          </div>
          <div className="px-4 pb-4 sm:hidden">{lanes}</div>
        </>
      }
      panel={
        <>
          <section className="shrink-0">
            <h2 className="mb-2 text-sm font-semibold">Where each thread is</h2>
            <Code
              label="Code"
              code={variant.code}
              active={step.thread !== null ? step.lines : []}
              gutter={(line) =>
                variant.threads.map(
                  (t, i) =>
                    nextInstructionOf(variant, state, i).lines[0] === line && (
                      <ThreadChip key={t.name} name={t.name} className="h-4 px-1 text-[0.625rem]" />
                    ),
                )
              }
            />
            <p className="mt-2 text-xs text-pretty text-muted">
              The highlight is the line that just ran. A chip marks what the thread runs next.{' '}
              {modelNote}
            </p>
          </section>
          {children}
          <PanelSection title="Marks on the timeline">
            <ul className="grid gap-1 text-sm">
              {legend.map(([kind, name]) => (
                <li key={kind} className="flex items-center gap-2">
                  <OpMark kind={kind} color="var(--ink)" /> {name}
                </li>
              ))}
            </ul>
          </PanelSection>
        </>
      }
      transport={
        <Transport
          index={index}
          length={steps.length}
          canNext={canNext}
          playback={playback}
          onNext={forward}
          onSeek={(i) => dispatch({ type: 'seek', index: i })}
          timeline={lanes}
        >
          <Segmented
            label="Who goes next when you press Play"
            value={scheduler}
            options={[
              { value: 'random', label: 'Random order' },
              { value: 'turns', label: 'Take turns' },
            ]}
            onChange={setScheduler}
          />
        </Transport>
      }
    />
  );
}
