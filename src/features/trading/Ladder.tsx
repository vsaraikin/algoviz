import { AnimatePresence, motion } from 'motion/react';
import type { BookStep, Level, Resting, Side } from '@/engine/trading/orderBook';
import { cn } from '@/lib/utils';

const MOVE = { duration: 0.2, ease: [0.22, 1, 0.36, 1] } as const;
const MAX_ROWS = 16;

/** Which prices get a row: every tick in the range, or only the busy ones when it is wide. */
function prices(step: BookStep): number[] {
  const set = new Set<number>([...step.bids, ...step.asks].map((l) => l.price));
  if (step.incoming?.price != null) set.add(step.incoming.price);
  if (step.fill) set.add(step.fill.price);
  if (step.cancelled) set.add(step.cancelled.price);
  if (set.size === 0) return [];
  const hi = Math.max(...set);
  const lo = Math.min(...set);
  if (hi - lo < MAX_ROWS) return Array.from({ length: hi - lo + 1 }, (_, i) => hi - i);
  return [...set].sort((a, b) => b - a);
}

function Chip({ order, side, matched }: { order: Resting; side: Side; matched: boolean }) {
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.8 }}
      transition={MOVE}
      aria-label={`Order ${order.id}, ${order.qty} ${side === 'buy' ? 'to buy' : 'to sell'}${matched ? ', trading now' : ''}`}
      className={cn(
        'flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-xs tabular-nums',
        side === 'buy' ? 'bg-blue text-on-blue' : 'bg-red text-on-red',
        matched && 'ring-[3px] ring-ink ring-offset-1 ring-offset-stage',
      )}
    >
      <span className="opacity-85">#{order.id}</span>
      <span className="font-semibold">{order.qty}</span>
    </motion.li>
  );
}

interface QueueProps {
  price: number;
  level: Level | undefined;
  side: Side;
  step: BookStep;
}

function Queue({ price, level, side, step }: QueueProps) {
  // An order used up by this step's trade is gone from the book, so it is drawn as a ghost.
  const f = step.fill;
  const used = f && f.gone && f.side === side && f.price === price ? f : null;
  return (
    <ol
      aria-label={`${side === 'buy' ? 'Bids' : 'Asks'} at ${price}`}
      className={cn(
        'flex min-h-7 flex-wrap items-center gap-1',
        side === 'buy' ? 'flex-row-reverse' : 'flex-row',
      )}
    >
      {used && (
        <li
          aria-label={`Order ${used.id} traded ${used.qty} and is used up`}
          className="flex h-7 shrink-0 items-center gap-1 rounded-md border-2 border-dashed border-ink px-2 text-xs tabular-nums ring-[3px] ring-ink ring-offset-1 ring-offset-stage"
        >
          #{used.id} <span className="font-semibold">filled</span>
        </li>
      )}
      <AnimatePresence initial={false} mode="popLayout">
        {level?.orders.map((o) => (
          <Chip key={o.id} order={o} side={side} matched={o.id === step.matched} />
        ))}
      </AnimatePresence>
    </ol>
  );
}

/** The depth ladder: bids on the left, asks on the right, the price in the middle. */
export function Ladder({ step }: { step: BookStep }) {
  const rows = prices(step);
  const bid = new Map(step.bids.map((l) => [l.price, l]));
  const ask = new Map(step.asks.map((l) => [l.price, l]));
  const best = { buy: step.bids[0]?.price, sell: step.asks[0]?.price };
  const limit = step.incoming?.price ?? null;

  if (rows.length === 0)
    return (
      <p className="py-10 text-center text-sm text-muted">The book is empty. Add an order above.</p>
    );

  return (
    <div className="w-full max-w-[44rem]">
      <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_minmax(0,1fr)] gap-x-2 pb-1.5 text-xs text-muted sm:grid-cols-[minmax(0,1fr)_5.5rem_minmax(0,1fr)]">
        <span className="text-right">
          bids<span className="hidden sm:inline">, to buy · front of queue</span> →
        </span>
        <span className="text-center">price</span>
        <span>
          ← <span className="hidden sm:inline">front of queue · </span>asks{/* no gap */}
          <span className="hidden sm:inline">, to sell</span>
        </span>
      </div>
      <ol aria-label="Price levels" className="grid gap-1">
        {rows.map((p) => {
          const isLimit = p === limit;
          const isBest = p === best.buy || p === best.sell;
          return (
            <li
              key={p}
              className={cn(
                'grid grid-cols-[minmax(0,1fr)_4.5rem_minmax(0,1fr)] items-center gap-x-2 rounded-md py-0.5 sm:grid-cols-[minmax(0,1fr)_5.5rem_minmax(0,1fr)]',
                // Prices inside the spread: nobody wants to trade there yet.
                best.buy !== undefined &&
                  best.sell !== undefined &&
                  p > best.buy &&
                  p < best.sell &&
                  'bg-panel',
              )}
            >
              <Queue price={p} level={bid.get(p)} side="buy" step={step} />
              <div className="flex items-center justify-center gap-1">
                <span
                  className={cn(
                    'font-mono text-sm tabular-nums',
                    isBest ? 'font-bold text-ink' : 'text-muted',
                  )}
                >
                  {p}
                </span>
                {isLimit && (
                  <span className="rounded-sm bg-yellow px-1 text-[0.625rem] leading-4 font-semibold text-on-yellow">
                    limit
                  </span>
                )}
              </div>
              <Queue price={p} level={ask.get(p)} side="sell" step={step} />
            </li>
          );
        })}
      </ol>
    </div>
  );
}
