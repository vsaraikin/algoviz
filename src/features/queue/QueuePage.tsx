import { FlaskConical, RotateCcw, SearchCheck } from 'lucide-react';
import { useEffect, useReducer, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Code } from '@/components/Code';
import { Transport } from '@/components/Transport';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { Note, PanelSection, Workbench } from '@/components/Workbench';
import {
  nextInstruction,
  programOf,
  type OpKind,
  type QueueAlgorithm,
  type Role,
} from '@/engine/queue';
import { checkAllSchedules, limitsFor } from '@/engine/queue/checker';
import { useHotkeys } from '@/lib/useHotkeys';
import { usePlayback } from '@/lib/usePlayback';
import { CachePanel } from './CachePanel';
import { Lanes } from './Lanes';
import { OpMark } from './OpMark';
import { OP_NAMES } from './opNames';
import { Ring } from './Ring';
import { MAX_STEPS, newRun, parseSchedule, runReducer, scheduleOf } from './run';
import { NoteText, ThreadCard, ThreadChip } from './ThreadCard';
import { threadColor } from './threadColors';

type Scheduler = 'random' | 'turns';

const LEGEND = Object.entries(OP_NAMES) as [OpKind, string][];

export function QueuePage({ algorithm }: { algorithm: QueueAlgorithm }) {
  const [params, setParams] = useSearchParams();
  const [run, dispatch] = useReducer(runReducer, null, () => {
    const variant =
      algorithm.variants.find((v) => v.id === params.get('v')) ?? algorithm.variants[0];
    return newRun(variant, parseSchedule(params.get('s'), variant), 'end');
  });
  const [scheduler, setScheduler] = useState<Scheduler>('random');
  const [verdict, setVerdict] = useState<string | null>(null);
  const [tab, setTab] = useState<{ role: Role; at: number } | null>(null);

  const { variant, steps, index } = run;
  const step = steps[index];
  const { state } = step;
  const atEnd = index === steps.length - 1;
  const canExtend = steps.length <= MAX_STEPS;
  const canNext = !atEnd || canExtend;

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
    const limits = limitsFor(variant);
    const checked = variant.checkWith ?? variant;
    const r = checkAllSchedules(checked, limits);
    const states = r.states.toLocaleString('en');
    if (r.kind === 'bug') {
      loadSchedule(r.schedule);
      setVerdict(
        `Found a bug after ${states} states. It takes ${r.schedule.length} steps and no schedule is shorter. It is loaded, press Play.`,
      );
    } else if (r.kind === 'ok') {
      setVerdict(
        `Tried every order of steps on ${checked.capacity} cells: ${states} states, with up to ${limits.pushes} pushes per producer and ${limits.pops} pops per consumer. No item was overwritten before it was read, none came out twice, and no cell was read too early.`,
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

  const activeRole = step.thread === null ? 'producer' : variant.threads[step.thread].role;
  const role = tab?.at === index ? tab.role : activeRole;
  const program = role === 'producer' ? variant.producer : variant.consumer;

  const cards = (wanted: Role) =>
    variant.threads.map(
      (t, i) =>
        t.role === wanted && (
          <ThreadCard
            key={t.name}
            variant={variant}
            state={state}
            thread={i}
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
      onSeek={(i) => {
        playback.pause();
        dispatch({ type: 'seek', index: i });
      }}
    />
  );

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
          <NoteText text={step.note} />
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
          <div className="grid flex-1 grid-cols-2 items-center gap-3 p-4 min-[1400px]:grid-cols-[10.5rem_minmax(0,1fr)_10.5rem] min-[1400px]:px-6 lg:min-h-0 lg:grid-cols-[9rem_minmax(0,1fr)_9rem] lg:gap-2">
            <div className="order-2 grid gap-3 self-stretch lg:order-1 lg:content-center">
              {cards('producer')}
            </div>
            <div className="order-1 col-span-2 flex min-h-0 flex-col lg:order-2 lg:col-span-1 lg:h-full">
              <div className="min-h-0 flex-1">
                <Ring variant={variant} step={step} />
              </div>
              <div className="flex min-h-9 flex-wrap items-center justify-center gap-1.5 text-sm">
                <span className="mr-1 text-muted">
                  {state.delivered.length ? 'Came out:' : 'Nothing has come out yet'}
                </span>
                {state.delivered.slice(-10).map((d, i) => {
                  const c = d.item && threadColor(variant.threads[d.item.by].name);
                  return (
                    <span
                      key={state.delivered.length - Math.min(10, state.delivered.length) + i}
                      className="grid h-7 min-w-7 place-items-center rounded-full px-2 text-xs font-bold"
                      style={
                        c
                          ? { background: c.fill, color: c.on }
                          : { border: '2px dashed var(--ink)' }
                      }
                      title={
                        d.item
                          ? `Item ${d.item.n} from ${variant.threads[d.item.by].name}, taken by ${variant.threads[d.by].name}`
                          : 'Garbage'
                      }
                    >
                      {d.item ? `${variant.threads[d.item.by].name}·${d.item.n}` : '?'}
                    </span>
                  );
                })}
              </div>
            </div>
            <div className="order-3 grid gap-3 self-stretch lg:content-center">
              {cards('consumer')}
            </div>
          </div>
          <div className="px-4 pb-4 sm:hidden">{lanes}</div>
        </>
      }
      panel={
        <>
          <section className="shrink-0">
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold">Where each thread is</h2>
              <Segmented
                label="Code"
                value={role}
                options={[
                  { value: 'producer', label: 'push' },
                  { value: 'consumer', label: 'pop' },
                ]}
                onChange={(r) => setTab({ role: r, at: index })}
              />
            </div>
            <Code
              label={role === 'producer' ? 'Code of push' : 'Code of pop'}
              code={program.code}
              active={step.thread !== null && role === activeRole ? step.lines : []}
              gutter={(line) =>
                variant.threads.map(
                  (t, i) =>
                    programOf(variant, i) === program &&
                    nextInstruction(variant, state, i).lines[0] === line && (
                      <ThreadChip key={t.name} name={t.name} className="h-4 px-1 text-[0.625rem]" />
                    ),
                )
              }
            />
            <p className="mt-2 text-xs text-pretty text-muted">
              The highlight is the line that just ran. A chip marks what the thread runs next. Here
              threads take turns in one global order; a real CPU may also reorder relaxed
              operations, and acquire and release are there to stop that. compare_exchange_weak may
              also fail for no reason, which the model leaves out.
            </p>
          </section>
          <PanelSection title="Cache lines">
            <CachePanel variant={variant} state={state} />
          </PanelSection>
          <PanelSection title="Marks on the timeline">
            <ul className="grid gap-1 text-sm">
              {LEGEND.map(([kind, name]) => (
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
