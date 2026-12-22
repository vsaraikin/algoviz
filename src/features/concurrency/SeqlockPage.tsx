import { AnimatePresence, motion } from 'motion/react';
import { PanelSection } from '@/components/Workbench';
import { SlidingNumber } from '@/components/ui/sliding-number';
import { SEQLOCK, type SeqState, type SeqTouched } from '@/engine/concurrency/seqlock';
import type { ConcurrentVariant } from '@/engine/concurrency/variant';
import { cn } from '@/lib/utils';
import { ThreadChip } from '../queue/ThreadCard';
import { threadColor } from '../queue/threadColors';
import { ConcurrencyPage, type StageProps } from './ConcurrencyPage';

type Props = StageProps<SeqState, SeqTouched>;

/** One word of shared memory: a name and a number that rolls when it changes. */
function Word({
  label,
  value,
  sub,
  touched,
}: {
  label: string;
  value: number;
  sub?: string;
  touched: boolean;
}) {
  return (
    <div
      className={cn(
        'rounded-lg border-2 bg-raised px-3 py-2 text-center transition-colors duration-150',
        touched ? 'border-ink' : 'border-line',
      )}
    >
      <div className="font-mono text-sm text-muted">{label}</div>
      <div className="text-4xl leading-tight font-semibold sm:text-5xl">
        <SlidingNumber value={value} />
      </div>
      {sub && <div className="text-sm font-medium">{sub}</div>}
    </div>
  );
}

/** A reader's private copy. Empty until read in this attempt. */
function Slot({ label, value, fresh }: { label: string; value: number | null; fresh: boolean }) {
  return (
    <div className="text-center">
      <div className="font-mono text-xs text-muted">{label}</div>
      <div
        className={cn(
          'mt-0.5 grid h-10 place-items-center rounded-md border-2 text-xl font-semibold transition-colors duration-150',
          value === null ? 'border-dashed border-line' : 'bg-raised',
          value !== null && (fresh ? 'border-ink' : 'border-line'),
        )}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {value !== null && (
            <motion.span
              key={value}
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
            >
              {value}
            </motion.span>
          )}
        </AnimatePresence>
        {value === null && <span className="sr-only">empty</span>}
      </div>
    </div>
  );
}

function SeqlockStage({ variant, step, prev }: Props) {
  const { state, touched, thread } = step;
  const odd = state.seq % 2 === 1;
  const writerBusy = state.threads[0].pc > 0;
  const readers = variant.threads.map((t, i) => ({ ...t, i })).filter((t) => t.role === 'reader');
  const changed = (i: number, key: 's1' | 'a' | 'b' | 's2') =>
    thread === i &&
    state.threads[i][key] !== null &&
    prev?.state.threads[i][key] !== state.threads[i][key];

  return (
    <div className="mx-auto grid w-full max-w-lg gap-5">
      <section aria-label="Shared memory">
        <h3 className="mb-2 text-sm font-semibold">Shared memory</h3>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <Word
            label="seq"
            value={state.seq}
            sub={odd ? 'odd' : 'even'}
            touched={touched === 'seq'}
          />
          <Word label="x" value={state.x} touched={touched === 'x'} />
          <Word label="y" value={state.y} touched={touched === 'y'} />
        </div>
        <p className="mt-2 text-sm text-pretty text-muted">
          {state.x === state.y
            ? writerBusy
              ? `x and y match, but the writer has not finished: seq is still ${state.seq}.`
              : `x and y match: the pair (${state.x}, ${state.y}).`
            : `x and y differ: the writer is half way through writing ${state.x}.`}
        </p>
      </section>

      <section aria-label="What each reader has copied">
        <h3 className="mb-2 text-sm font-semibold">What each reader has copied</h3>
        <div className="grid gap-2">
          {readers.map((r) => {
            const me = state.threads[r.i];
            return (
              <div
                key={r.name}
                className="grid grid-cols-[2.5rem_repeat(4,minmax(0,1fr))_3.5rem] items-end gap-2 rounded-lg bg-panel p-2"
              >
                <div className="self-center">
                  <ThreadChip name={r.name} />
                </div>
                <Slot label="s1" value={me.s1} fresh={changed(r.i, 's1')} />
                <Slot label="x" value={me.a} fresh={changed(r.i, 'a')} />
                <Slot label="y" value={me.b} fresh={changed(r.i, 'b')} />
                <Slot label="s2" value={me.s2} fresh={changed(r.i, 's2')} />
                <div className="text-center">
                  <div className="text-xs text-muted">retries</div>
                  <div className="grid h-10 place-items-center text-xl font-semibold">
                    <SlidingNumber value={me.retries} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section
        aria-label="Pairs returned"
        className="flex min-h-9 flex-wrap items-center gap-1.5 text-sm"
      >
        <span className="mr-1 text-muted">
          {state.returned.length ? 'Returned:' : 'No reader has returned a pair yet'}
        </span>
        {state.returned.slice(-8).map((p, k) => {
          const c = threadColor(variant.threads[p.by].name);
          const torn = p.a !== p.b;
          const key = state.returned.length - Math.min(8, state.returned.length) + k;
          return (
            <motion.span
              key={key}
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.2 }}
              title={`${variant.threads[p.by].name} returned x = ${p.a}, y = ${p.b}${torn ? ', a pair that never existed' : ''}`}
              className={cn(
                'inline-flex h-7 items-center gap-1 overflow-hidden rounded-full text-xs font-bold',
                torn ? 'border-2 border-ink bg-stage pr-2' : 'px-2',
              )}
              style={torn ? undefined : { background: c.fill, color: c.on }}
            >
              {torn && <span aria-hidden className="hatch h-full w-3 shrink-0 text-ink" />}
              {variant.threads[p.by].name} ({p.a}, {p.b})
              {torn && <span className="sr-only">, torn</span>}
            </motion.span>
          );
        })}
      </section>
    </div>
  );
}

function detail(_v: ConcurrentVariant<SeqState, SeqTouched>, state: SeqState, thread: number) {
  const me = state.threads[thread];
  if (thread === 0)
    return me.pc > 0 ? `writing the pair ${me.completed + 1}` : `next pair: ${me.completed + 1}`;
  return `${me.completed} returned, ${me.retries} ${me.retries === 1 ? 'retry' : 'retries'}`;
}

export default function SeqlockPage() {
  return (
    <ConcurrencyPage
      algorithm={SEQLOCK}
      Stage={SeqlockStage}
      detail={detail}
      modelNote="Here steps take turns in one global order. On a real CPU the loads and stores of x and y may be reordered around the loads of seq; the release and acquire fences in the code are what stop that, and this model leaves them out."
    >
      <PanelSection title="Why trading systems use it">
        <p className="text-sm text-pretty text-muted">
          A market data handler writes the latest price many times a second while strategy threads
          read it. With a seqlock the writer never waits for a reader: it never takes a lock and
          never checks who is reading. Readers pay instead, by copying again when they lose a race.
          That suits data with one writer, small snapshots and readers that only want the latest
          value, such as top of the book.
        </p>
      </PanelSection>
    </ConcurrencyPage>
  );
}
