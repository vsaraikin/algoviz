import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Code } from '@/components/Code';
import { Transport } from '@/components/Transport';
import { Segmented } from '@/components/ui/segmented';
import { Note, PanelSection, Workbench } from '@/components/Workbench';
import { int } from '@/engine/ds/ops';
import {
  bestAsk,
  bestBid,
  BOOK_CODE,
  BOOK_MAX_PRICE,
  BOOK_MAX_QTY,
  BOOK_PRESETS,
  bookOpLabel,
  decodeBookOps,
  encodeBookOps,
  orderIds,
  randomBookOps,
  runOrderBook,
  type BookOp,
  type BookStep,
  type Side,
} from '@/engine/trading/orderBook';
import { cn } from '@/lib/utils';
import { Field, Legend, OpsBar } from '../ds/OpsBar';
import { newSeed, useOpsRun, useSearchSync, useStartStep } from '../ds/useOpsRun';
import { Ladder } from './Ladder';

const PRESET_KEYS = new Map(BOOK_PRESETS.map((p) => [encodeBookOps(p.ops), p.id]));

type Kind = 'limit' | 'market' | 'cancel';

function Incoming({ step, op }: { step: BookStep; op: BookOp | undefined }) {
  const inc = step.incoming;
  if (op?.type === 'cancel')
    return (
      <p className="flex h-9 items-center rounded-md border border-dashed border-ink px-3 text-sm">
        cancel #{op.id}
      </p>
    );
  if (!inc) return <p className="flex h-9 items-center text-sm text-muted">No order in flight</p>;
  return (
    <p
      aria-label="Incoming order"
      className="flex h-9 flex-wrap items-center gap-x-2 rounded-md bg-yellow px-3 text-sm text-on-yellow tabular-nums"
    >
      <span className="font-semibold">
        #{inc.id} {inc.price === null ? 'market ' : ''}
        {inc.side} {inc.qty}
        {inc.price !== null && ` @ ${inc.price}`}
      </span>
      <span>
        {inc.left === 0
          ? 'filled'
          : inc.left === inc.qty
            ? 'nothing traded yet'
            : `${inc.left} left`}
      </span>
    </p>
  );
}

export default function OrderBookPage() {
  const [params] = useSearchParams();
  const start = useStartStep();
  const [damaged, setDamaged] = useState(
    () => params.has('ops') && decodeBookOps(params.get('ops')) === null,
  );
  const [ops, setOps] = useState<BookOp[]>(
    () => (params.has('ops') && decodeBookOps(params.get('ops'))) || BOOK_PRESETS[0].ops,
  );
  const [random, setRandom] = useState<string | null>(null);
  const [form, setForm] = useState({
    side: 'buy' as Side,
    kind: 'limit' as Kind,
    qty: '',
    price: '',
    id: '',
  });
  const [error, setError] = useState<string | null>(null);

  const key = encodeBookOps(ops);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key stands for the op list
  const run = useMemo(() => runOrderBook(ops), [key]);
  const { index, step, seek, seekOp, canNext, playback, restart, finished } = useOpsRun(
    key,
    run.steps,
    start,
  );
  const ids = orderIds(ops);
  const nextId = ids.filter((x) => x !== null).length + 1;

  const change = (next: BookOp[], at: 'start' | 'last-op' = 'start') => {
    setDamaged(false);
    setError(null);
    setOps(next);
    restart(encodeBookOps(next), at);
  };
  const load = (id: string) => {
    if (id === 'random') {
      const next = randomBookOps(newSeed());
      setRandom(encodeBookOps(next));
      change(next);
    } else change(BOOK_PRESETS.find((p) => p.id === id)!.ops);
  };
  const add = () => {
    if (form.kind === 'cancel') {
      const id = int(form.id.trim().replace(/^#/, ''), 1, 999);
      if (id === null) return setError('The order id must be a whole number from 1 to 999.');
      return change([...ops, { type: 'cancel', id }], 'last-op');
    }
    const qty = int(form.qty.trim(), 1, BOOK_MAX_QTY);
    if (qty === null)
      return setError(`The quantity must be a whole number from 1 to ${BOOK_MAX_QTY}.`);
    if (form.kind === 'market')
      return change([...ops, { type: 'market', side: form.side, qty }], 'last-op');
    const price = int(form.price.trim(), 1, BOOK_MAX_PRICE);
    if (price === null)
      return setError(`The price must be a whole number of ticks from 1 to ${BOOK_MAX_PRICE}.`);
    change([...ops, { type: 'limit', side: form.side, qty, price }], 'last-op');
  };

  const search =
    PRESET_KEYS.get(key) === BOOK_PRESETS[0].id ? '' : new URLSearchParams({ ops: key }).toString();
  useSearchSync(search);
  const chosen = PRESET_KEYS.get(key) ?? (key === random ? 'random' : null);

  const bid = bestBid(step);
  const ask = bestAsk(step);
  const thisStep = step.kind === 'fill' ? step.trades.length - 1 : -1;

  return (
    <Workbench
      search={search}
      title="Order book and matching engine"
      summary="Buyers and sellers leave limit orders at a price. A new order trades against the best price on the other side first, and among orders at one price, the one that came first. What is left of a limit order waits in the book."
      controls={
        <Segmented
          label="Example"
          value={chosen}
          options={[
            ...BOOK_PRESETS.map((p) => ({ value: p.id, label: p.name })),
            { value: 'random', label: 'Random' },
          ]}
          onChange={load}
          onRepeat={(id) => id === 'random' && load(id)}
        />
      }
      note={<Note tone="normal" text={step.note} playing={playback.playing} />}
      stage={
        <>
          <OpsBar
            ops={ops.map((o, i) => ({
              label: ids[i] === null ? bookOpLabel(o) : `#${ids[i]} ${bookOpLabel(o)}`,
              result: run.results[i],
            }))}
            current={step.op}
            finished={finished}
            onSeek={seekOp}
            onRemove={(i) => change(ops.filter((_, j) => j !== i))}
            onClear={() => change([])}
            onSubmit={add}
            error={error}
            damaged={damaged}
            extra={
              <p className="text-sm text-muted">
                {form.kind === 'cancel'
                  ? 'cancel takes an order id'
                  : `the next order is #${nextId}`}
              </p>
            }
          >
            <Segmented
              label="Order type"
              value={form.kind}
              options={[
                { value: 'limit', label: 'limit' },
                { value: 'market', label: 'market' },
                { value: 'cancel', label: 'cancel' },
              ]}
              onChange={(kind) => setForm({ ...form, kind })}
            />
            {form.kind !== 'cancel' && (
              <Segmented
                label="Side"
                value={form.side}
                options={[
                  { value: 'buy', label: 'buy' },
                  { value: 'sell', label: 'sell' },
                ]}
                onChange={(side) => setForm({ ...form, side })}
              />
            )}
            {form.kind === 'cancel' ? (
              <Field
                label="id"
                inputMode="numeric"
                placeholder="1"
                value={form.id}
                onChange={(e) => setForm({ ...form, id: e.target.value })}
              />
            ) : (
              <Field
                label="qty"
                inputMode="numeric"
                placeholder="10"
                value={form.qty}
                onChange={(e) => setForm({ ...form, qty: e.target.value })}
              />
            )}
            {form.kind === 'limit' && (
              <Field
                label="@"
                inputMode="numeric"
                placeholder="100"
                aria-label="price"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
              />
            )}
          </OpsBar>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 pt-4 lg:px-6">
            <Incoming step={step} op={ops[step.op]} />
            <dl className="flex gap-4 text-sm tabular-nums">
              {[
                ['best bid', bid ?? '–'],
                ['best ask', ask ?? '–'],
                ['spread', bid !== null && ask !== null ? ask - bid : '–'],
              ].map(([k, v]) => (
                <div key={k} className="flex items-baseline gap-1.5">
                  <dt className="text-muted">{k}</dt>
                  <dd className="font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="flex justify-center p-3 lg:flex-1 lg:p-6">
            <Ladder step={step} />
          </div>
          <Legend
            items={[
              {
                swatch: <span className="size-3 rounded-sm bg-blue" />,
                name: 'bid, an order to buy',
              },
              {
                swatch: <span className="size-3 rounded-sm bg-red" />,
                name: 'ask, an order to sell',
              },
              {
                swatch: <span className="size-3 rounded-sm bg-yellow" />,
                name: 'the incoming order',
              },
              {
                swatch: (
                  <span className="size-3 rounded-sm ring-2 ring-ink ring-offset-1 ring-offset-stage" />
                ),
                name: 'trading now',
              },
            ]}
            note="A chip is #id and quantity. The shaded rows are the spread."
          />
        </>
      }
      panel={
        <>
          <PanelSection title="The code, in C++">
            <Code label="Matching engine in C++" code={BOOK_CODE} active={step.lines} />
            <p className="mt-2 text-xs text-pretty text-muted">
              std::map and std::deque keep the idea plain. Production books store price levels in a
              flat array indexed by price tick, so the best level is an index, not a tree walk, and
              keep an id → order map with intrusive lists, so a cancel takes O(1) instead of a
              search through the queue.
            </p>
          </PanelSection>
          <PanelSection title="Trades, newest first">
            <ol aria-label="Trades" className="grid gap-1 text-sm tabular-nums">
              {step.trades.length === 0 && <li className="text-muted">No trades yet</li>}
              {step.trades
                .map((t, i) => ({ t, i }))
                .reverse()
                .slice(0, 12)
                .map(({ t, i }) => (
                  <li
                    key={i}
                    className={cn(
                      'flex justify-between gap-3 border-t border-line pt-1',
                      i === thisStep && 'font-semibold',
                    )}
                  >
                    <span>
                      #{t.buyer} buys from #{t.seller}
                    </span>
                    <span>
                      {t.qty} @ {t.price}
                    </span>
                  </li>
                ))}
            </ol>
          </PanelSection>
        </>
      }
      transport={
        <Transport
          index={index}
          length={run.steps.length}
          canNext={canNext}
          playback={playback}
          onNext={() => seek(index + 1)}
          onSeek={seek}
        />
      }
    />
  );
}
