import { describe, expect, it } from 'vitest';
import { mulberry32 } from '@/lib/random';
import {
  BOOK_CODE,
  BOOK_PRESETS,
  bestAsk,
  bestBid,
  decodeBookOps,
  encodeBookOps,
  orderIds,
  randomBookOps,
  runOrderBook,
  type BookOp,
  type BookStep,
  type Side,
  type Trade,
} from './orderBook';

/**
 * The slow way: keep every resting order in one list, and for each fill pick the
 * one with the best price, and among those the earliest.
 */
function reference(ops: BookOp[]) {
  type Order = { id: number; side: Side; price: number; qty: number };
  let resting: Order[] = [];
  const trades: Trade[] = [];
  let next = 1;
  for (const o of ops) {
    if (o.type === 'cancel') {
      resting = resting.filter((r) => r.id !== o.id);
      continue;
    }
    const id = next++;
    const limit = o.type === 'limit' ? o.price : null;
    let left = o.qty;
    for (;;) {
      const candidates = resting.filter(
        (r) =>
          r.side !== o.side &&
          (limit === null || (o.side === 'buy' ? r.price <= limit : r.price >= limit)),
      );
      if (left === 0 || candidates.length === 0) break;
      candidates.sort((a, b) =>
        a.price !== b.price
          ? o.side === 'buy'
            ? a.price - b.price
            : b.price - a.price
          : a.id - b.id,
      );
      const r = candidates[0];
      const q = Math.min(left, r.qty);
      trades.push({
        buyer: o.side === 'buy' ? id : r.id,
        seller: o.side === 'buy' ? r.id : id,
        price: r.price,
        qty: q,
        aggressor: o.side,
      });
      left -= q;
      r.qty -= q;
      resting = resting.filter((x) => x.qty > 0);
    }
    if (left > 0 && limit !== null) resting.push({ id, side: o.side, price: limit, qty: left });
  }
  return { trades, resting };
}

const flatten = (s: BookStep) =>
  [
    ...s.bids.flatMap((l) =>
      l.orders.map((o) => ({ id: o.id, side: 'buy', price: l.price, qty: o.qty })),
    ),
    ...s.asks.flatMap((l) =>
      l.orders.map((o) => ({ id: o.id, side: 'sell', price: l.price, qty: o.qty })),
    ),
  ].sort((a, b) => a.id - b.id);

function randomOps(seed: number): BookOp[] {
  const rand = mulberry32(seed);
  const n = 30;
  return Array.from({ length: n }, (_, i): BookOp => {
    const r = rand();
    const side: Side = rand() < 0.5 ? 'buy' : 'sell';
    const qty = 1 + Math.floor(rand() * 10);
    if (r < 0.15) return { type: 'cancel', id: 1 + Math.floor(rand() * (i + 2)) };
    if (r < 0.25) return { type: 'market', side, qty: qty * 2 };
    return { type: 'limit', side, qty, price: 95 + Math.floor(rand() * 10) };
  });
}

describe('order book', () => {
  it('trades exactly like a brute-force matcher on 400 random order streams', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const ops = randomOps(seed);
      const { steps } = runOrderBook(ops);
      const truth = reference(ops);
      const last = steps.at(-1)!;
      expect(last.trades).toEqual(truth.trades);
      expect(flatten(last)).toEqual(truth.resting.sort((a, b) => a.id - b.id));
    }
  });

  it('never leaves the book crossed, and keeps levels sorted and non-empty', () => {
    for (let seed = 1; seed <= 200; seed++) {
      for (const s of runOrderBook(randomOps(seed)).steps) {
        const bid = bestBid(s);
        const ask = bestAsk(s);
        if (bid !== null && ask !== null) expect(bid).toBeLessThan(ask);
        s.bids.forEach((l, i) => {
          expect(l.orders.length).toBeGreaterThan(0);
          if (i) expect(l.price).toBeLessThan(s.bids[i - 1].price);
        });
        s.asks.forEach((l, i) => {
          expect(l.orders.length).toBeGreaterThan(0);
          if (i) expect(l.price).toBeGreaterThan(s.asks[i - 1].price);
        });
        // Time priority inside a level: earlier ids first.
        for (const l of [...s.bids, ...s.asks])
          expect(l.orders.map((o) => o.id)).toEqual(
            [...l.orders.map((o) => o.id)].sort((a, b) => a - b),
          );
      }
    }
  });

  it('conserves quantity: every order is traded, resting, cancelled or dropped', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const ops = randomOps(seed);
      const { steps } = runOrderBook(ops);
      const ids = orderIds(ops);
      const last = steps.at(-1)!;
      const traded = new Map<number, number>();
      for (const t of last.trades)
        for (const id of [t.buyer, t.seller]) traded.set(id, (traded.get(id) ?? 0) + t.qty);
      const resting = new Map(flatten(last).map((o) => [o.id, o.qty]));
      const cancelled = new Map<number, number>();
      steps.forEach((s, i) => {
        if (s.kind !== 'cancel') return;
        const before = flatten(steps[i - 1]).find((o) => o.id === s.cancelled!.id)!;
        cancelled.set(before.id, before.qty);
      });
      ops.forEach((o, i) => {
        const id = ids[i];
        if (id === null || o.type === 'cancel') return;
        const accounted = (traded.get(id) ?? 0) + (resting.get(id) ?? 0) + (cancelled.get(id) ?? 0);
        if (o.type === 'market') {
          expect(resting.has(id)).toBe(false);
          expect(accounted).toBeLessThanOrEqual(o.qty);
          const dropped = steps.find((s) => s.op === i && s.kind === 'drop');
          expect(accounted + (dropped ? dropped.incoming!.left : 0)).toBe(o.qty);
        } else expect(accounted).toBe(o.qty);
      });
      for (const s of steps) for (const l of s.lines) expect(BOOK_CODE[l]).toBeTruthy();
    }
  });

  it('sweeps two levels, earliest order first at each price', () => {
    const last = runOrderBook(BOOK_PRESETS.find((p) => p.id === 'sweep')!.ops).steps.at(-1)!;
    expect(last.trades.map((t) => [t.seller, t.qty, t.price])).toEqual([
      [1, 3, 101],
      [2, 2, 101],
      [3, 3, 102],
    ]);
    expect(last.asks[0]).toEqual({ price: 102, orders: [{ id: 3, qty: 1 }] });
  });

  it('rests the part of a limit order that does not trade', () => {
    const { steps, results } = runOrderBook(BOOK_PRESETS.find((p) => p.id === 'rest')!.ops);
    const last = steps.at(-1)!;
    expect(bestBid(last)).toBe(101);
    expect(last.bids[0].orders).toEqual([{ id: 5, qty: 6 }]);
    expect(last.note).toContain('The next ask, 102, is above 101, so matching stops.');
    expect(last.note).toContain('It is the best bid now.');
    expect(results.at(-1)).toBe('filled 4, 6 rest');
  });

  it('cancels from the middle of a queue, and the order behind keeps its turn', () => {
    const { steps } = runOrderBook(BOOK_PRESETS.find((p) => p.id === 'cancel')!.ops);
    const cancel = steps.find((s) => s.kind === 'cancel')!;
    expect(cancel.note).toContain('2nd of 3');
    expect(cancel.bids[0].orders.map((o) => o.id)).toEqual([1, 3]);
    expect(steps.at(-1)!.trades.map((t) => [t.buyer, t.qty])).toEqual([
      [1, 5],
      [3, 2],
    ]);
  });

  it('drops what a market order cannot fill', () => {
    const { steps, results } = runOrderBook(BOOK_PRESETS.find((p) => p.id === 'market')!.ops);
    expect(steps.at(-1)!.kind).toBe('drop');
    expect(steps.at(-1)!.asks).toEqual([]);
    expect(results.at(-1)).toBe('filled 9, dropped 3');
  });

  it('explains price before time, and why a cancel finds nothing', () => {
    const ops: BookOp[] = [
      { type: 'limit', side: 'sell', qty: 2, price: 101 },
      { type: 'limit', side: 'sell', qty: 2, price: 100 },
      { type: 'limit', side: 'sell', qty: 2, price: 100 },
      { type: 'limit', side: 'buy', qty: 1, price: 105 },
      { type: 'cancel', id: 9 },
      { type: 'market', side: 'buy', qty: 1 },
      { type: 'cancel', id: 5 },
      { type: 'market', side: 'buy', qty: 50 },
      { type: 'cancel', id: 6 },
      { type: 'cancel', id: 1 },
    ];
    const { steps } = runOrderBook(ops);
    const fill = steps.find((s) => s.kind === 'fill')!;
    expect(fill.matched).toBe(2);
    expect(fill.note).toContain('100 is the lowest ask, and #2 came first there, ahead of #3.');
    const missing = steps.filter((s) => s.kind === 'missing').map((s) => s.note);
    expect(missing[0]).toContain('there is no order #9 yet');
    expect(missing[1]).toContain('#5 was already filled');
    expect(missing[2]).toContain('#6 was a market order');
    expect(missing[3]).toContain('#1 was already filled');
  });

  it('handles an empty book and an empty list', () => {
    expect(runOrderBook([]).steps).toHaveLength(1);
    const { steps } = runOrderBook([{ type: 'market', side: 'sell', qty: 3 }]);
    expect(steps.at(-1)!.note).toContain('all 3 are dropped');
  });

  it('keeps the op list in the address', () => {
    const ops = randomBookOps(11);
    expect(decodeBookOps(encodeBookOps(ops))).toEqual(ops);
    expect(decodeBookOps('buy.10')).toBeNull();
    expect(decodeBookOps('mbuy.10.5')).toBeNull();
    expect(decodeBookOps('cancel.0')).toBeNull();
    expect(decodeBookOps('hold.1')).toBeNull();
  });
});
