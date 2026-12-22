import { int, joinOps, MAX_OPS, splitOps, type OpRun, type OpStep } from '@/engine/ds/ops';
import { mulberry32 } from '@/lib/random';

export const BOOK_CODE = [
  'struct Order { int id, qty; };',
  'enum Side { Buy, Sell };',
  '',
  'std::map<int, std::deque<Order>, std::greater<int>> bids;  // high first',
  'std::map<int, std::deque<Order>> asks;  // low first',
  'std::unordered_map<int, std::pair<Side, int>> where;  // id -> side, price',
  '',
  'template <class Book, class Crosses>',
  'void match(Order& in, Book& book, Crosses crosses) {',
  '  while (in.qty > 0 && !book.empty()) {',
  '    auto level = book.begin();  // best price first',
  '    if (!crosses(level->first)) break;',
  '    std::deque<Order>& queue = level->second;',
  '    Order& rest = queue.front();  // then earliest time',
  '    int q = std::min(in.qty, rest.qty);',
  '    trade(in.id, rest.id, level->first, q);  // at the resting price',
  '    in.qty -= q;',
  '    rest.qty -= q;',
  '    if (rest.qty == 0) {',
  '      where.erase(rest.id);',
  '      queue.pop_front();',
  '    }',
  '    if (queue.empty()) book.erase(level);',
  '  }',
  '}',
  '',
  'void limit(Side side, Order in, int price) {',
  '  if (side == Buy) {',
  '    match(in, asks, [&](int ask) { return ask <= price; });',
  '    if (in.qty > 0) bids[price].push_back(in);',
  '  } else {',
  '    match(in, bids, [&](int bid) { return bid >= price; });',
  '    if (in.qty > 0) asks[price].push_back(in);',
  '  }',
  '  if (in.qty > 0) where[in.id] = {side, price};',
  '}',
  '',
  'void market(Side side, Order in) {',
  '  auto any = [](int) { return true; };',
  '  if (side == Buy) match(in, asks, any);',
  '  else match(in, bids, any);',
  '}  // what is left is dropped: a market order never rests',
  '',
  'template <class Book>',
  'void erase_order(Book& book, int price, int id) {',
  '  auto level = book.find(price);',
  '  std::deque<Order>& queue = level->second;',
  '  queue.erase(std::find_if(queue.begin(), queue.end(),',
  '      [&](const Order& o) { return o.id == id; }));',
  '  if (queue.empty()) book.erase(level);',
  '}',
  '',
  'bool cancel(int id) {',
  '  auto w = where.find(id);',
  '  if (w == where.end()) return false;  // not resting',
  '  auto [side, price] = w->second;',
  '  where.erase(w);',
  '  if (side == Buy) erase_order(bids, price, id);',
  '  else erase_order(asks, price, id);',
  '  return true;',
  '}',
] as const;

const lineAt = (snippet: string) => {
  const i = BOOK_CODE.findIndex((l) => l.startsWith(snippet));
  if (i === -1) throw new Error(snippet);
  return i;
};
const seq = (from: number, count: number) => Array.from({ length: count }, (_, i) => from + i);
const MATCH = lineAt('void match');
const WHILE = MATCH + 1;
const TOP = [WHILE, WHILE + 1, WHILE + 2];
const FILL = seq(WHILE + 3, 6);
const USED_UP = seq(WHILE + 9, 4);
const KEEPS = [WHILE + 9];
const LEVEL_GONE = WHILE + 13;
const LIMIT = lineAt('void limit');
const MARKET = lineAt('void market');
const ERASE_ORDER = seq(lineAt('void erase_order'), 7);
const CANCEL = lineAt('bool cancel');

export type Side = 'buy' | 'sell';
export const BOOK_MAX_PRICE = 999;
export const BOOK_MAX_QTY = 999;

export type BookOp =
  | { type: 'limit'; side: Side; qty: number; price: number }
  | { type: 'market'; side: Side; qty: number }
  | { type: 'cancel'; id: number };

export interface Resting {
  id: number;
  qty: number;
}
export interface Level {
  price: number;
  /** First in, first out: the front of the queue trades first. */
  orders: Resting[];
}
export interface Trade {
  buyer: number;
  seller: number;
  price: number;
  qty: number;
  /** The side of the incoming order, the one that took liquidity. */
  aggressor: Side;
}
export interface Incoming {
  id: number;
  side: Side;
  price: number | null;
  qty: number;
  left: number;
}

export type BookKind = 'init' | 'arrive' | 'fill' | 'rest' | 'drop' | 'cancel' | 'missing';

export interface BookStep extends OpStep {
  kind: BookKind;
  lines: number[];
  note: string;
  /** Best first: the highest bid. */
  bids: Level[];
  /** Best first: the lowest ask. */
  asks: Level[];
  incoming: Incoming | null;
  /** The resting order that trades in this step. */
  matched: number | null;
  /** That trade from the resting side; `gone` when it used the order up. */
  fill: { id: number; side: Side; price: number; qty: number; gone: boolean } | null;
  /** The order taken out by a cancel in this step. */
  cancelled: { id: number; side: Side; price: number } | null;
  /** Every trade so far, oldest first. */
  trades: Trade[];
}

export const sideWord = (side: Side) => (side === 'buy' ? 'bid' : 'ask');

export function bookOpLabel(op: BookOp): string {
  if (op.type === 'cancel') return `cancel #${op.id}`;
  if (op.type === 'market') return `market ${op.side} ${op.qty}`;
  return `${op.side} ${op.qty} @ ${op.price}`;
}

/** The ids every order would get, in op order. Cancels get none. */
export function orderIds(ops: readonly BookOp[]): (number | null)[] {
  let next = 1;
  return ops.map((o) => (o.type === 'cancel' ? null : next++));
}

const ids = (orders: readonly Resting[]) => {
  const names = orders.map((o) => `#${o.id}`);
  if (names.length <= 2) return names.join(' and ');
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
};
const ordinal = (n: number) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);

type Fate = { kind: 'filled' } | { kind: 'cancelled' } | { kind: 'market' };

export function runOrderBook(ops: readonly BookOp[]): OpRun<BookStep> {
  const steps: BookStep[] = [];
  const results: string[] = [];
  // Best first on both sides, as std::map with its comparator keeps them.
  const book: Record<Side, Level[]> = { buy: [], sell: [] };
  const trades: Trade[] = [];
  const fate = new Map<number, Fate>();
  let incoming: Incoming | null = null;
  let op = -1;
  let nextId = 1;

  const record = (
    kind: BookKind,
    lines: number[],
    note: string,
    marks: Partial<Pick<BookStep, 'matched' | 'cancelled' | 'fill'>> = {},
  ) =>
    steps.push({
      op,
      kind,
      lines,
      note,
      bids: book.buy.map((l) => ({ price: l.price, orders: l.orders.map((o) => ({ ...o })) })),
      asks: book.sell.map((l) => ({ price: l.price, orders: l.orders.map((o) => ({ ...o })) })),
      incoming: incoming && { ...incoming },
      matched: marks.matched ?? null,
      fill: marks.fill ?? null,
      cancelled: marks.cancelled ?? null,
      trades: [...trades],
    });

  const better = (side: Side, a: number, b: number) => (side === 'buy' ? a > b : a < b);
  const crosses = (side: Side, limit: number | null, price: number) =>
    limit === null || (side === 'buy' ? price <= limit : price >= limit);

  record(
    'init',
    seq(lineAt('std::map<int, std::deque<Order>, std'), 3),
    'An empty book. Bids are offers to buy and asks are offers to sell. Each price level keeps its orders in a queue, in the order they came.',
  );

  /** Trades `in` against the other side, best price first, then earliest order. */
  const match = (in_: Incoming) => {
    const other: Side = in_.side === 'buy' ? 'sell' : 'buy';
    const levels = book[other];
    const otherWord = sideWord(other);
    const best = in_.side === 'buy' ? 'lowest' : 'highest';
    let stoppedAt: number | null = null;
    while (in_.left > 0 && levels.length > 0) {
      const level = levels[0];
      if (!crosses(in_.side, in_.price, level.price)) {
        stoppedAt = level.price;
        break;
      }
      const rest = level.orders[0];
      const q = Math.min(in_.left, rest.qty);
      trades.push({
        buyer: in_.side === 'buy' ? in_.id : rest.id,
        seller: in_.side === 'buy' ? rest.id : in_.id,
        price: level.price,
        qty: q,
        aggressor: in_.side,
      });
      in_.left -= q;
      rest.qty -= q;
      const behind = level.orders.slice(1);
      const why =
        `${levels.length > 1 ? `${level.price} is the ${best} ${otherWord}` : `${level.price} is the only ${otherWord} price`}` +
        (behind.length
          ? `, and #${rest.id} came first there, ahead of ${ids(behind)}.`
          : ` and #${rest.id} is the only order there.`);
      const lines = [...TOP, ...FILL, ...(rest.qty === 0 ? USED_UP : KEEPS), LEVEL_GONE];
      let after: string;
      if (rest.qty === 0) {
        level.orders.shift();
        fate.set(rest.id, { kind: 'filled' });
        after =
          level.orders.length === 0
            ? `#${rest.id} is used up, and level ${level.price} is empty, so it goes away.`
            : `#${rest.id} is used up and leaves the queue.`;
        if (level.orders.length === 0) levels.shift();
      } else after = `#${rest.id} keeps ${rest.qty} and stays at the front.`;
      const done = in_.left === 0;
      if (done) fate.set(in_.id, { kind: 'filled' });
      record(
        'fill',
        done
          ? [
              ...lines,
              ...(in_.price === null
                ? [MARKET + 4]
                : [in_.side === 'buy' ? LIMIT + 3 : LIMIT + 6, LIMIT + 8]),
            ]
          : lines,
        `Match #${rest.id}: ${why} Trade ${q} at ${level.price}, the resting price. ${after} ${done ? `#${in_.id} is filled.` : `#${in_.id} has ${in_.left} left.`}`,
        {
          matched: rest.id,
          fill: { id: rest.id, side: other, price: level.price, qty: q, gone: rest.qty === 0 },
        },
      );
    }
    return stoppedAt;
  };

  for (const o of ops) {
    op++;
    if (o.type === 'cancel') {
      incoming = null;
      const side = (['buy', 'sell'] as Side[]).find((s) =>
        book[s].some((l) => l.orders.some((r) => r.id === o.id)),
      );
      if (!side) {
        const f = fate.get(o.id);
        const why =
          o.id >= nextId
            ? `there is no order #${o.id} yet`
            : f?.kind === 'filled'
              ? `#${o.id} was already filled`
              : f?.kind === 'market'
                ? `#${o.id} was a market order, and those never rest`
                : `#${o.id} was already cancelled`;
        record(
          'missing',
          [CANCEL, CANCEL + 1, CANCEL + 2],
          `Cancel #${o.id}: ${why}, so it is not in the book. Nothing changes.`,
        );
        results.push('not found');
        continue;
      }
      const levels = book[side];
      const li = levels.findIndex((l) => l.orders.some((r) => r.id === o.id));
      const level = levels[li];
      const pos = level.orders.findIndex((r) => r.id === o.id);
      const behind = level.orders.slice(pos + 1);
      level.orders.splice(pos, 1);
      if (level.orders.length === 0) levels.splice(li, 1);
      fate.set(o.id, { kind: 'cancelled' });
      const place =
        level.orders.length === 0
          ? `the only order at ${level.price}, so the level goes away`
          : `${ordinal(pos + 1)} of ${level.orders.length + 1} in that queue`;
      record(
        'cancel',
        [...seq(CANCEL, 5), CANCEL + (side === 'buy' ? 5 : 6), ...ERASE_ORDER, CANCEL + 7],
        `Cancel #${o.id}: it is ${side === 'buy' ? 'a bid' : 'an ask'} at ${level.price}, ${place}. ${behind.length === 0 ? 'Take it out.' : behind.length === 1 ? `Take it out; #${behind[0].id} behind it moves up one place.` : `Take it out; ${ids(behind)} behind it move up one place, in the same order.`}`,
        { cancelled: { id: o.id, side, price: level.price } },
      );
      results.push('cancelled');
      continue;
    }

    const id = nextId++;
    const isLimit = o.type === 'limit';
    const price = isLimit ? o.price : null;
    incoming = { id, side: o.side, price, qty: o.qty, left: o.qty };
    const other: Side = o.side === 'buy' ? 'sell' : 'buy';
    const otherWord = sideWord(other);
    const top = book[other][0];
    const what = isLimit ? `${o.side} ${o.qty} at ${o.price}` : `market ${o.side} ${o.qty}`;
    const call = isLimit
      ? o.side === 'buy'
        ? [LIMIT, LIMIT + 1, LIMIT + 2]
        : [LIMIT, LIMIT + 1, LIMIT + 4, LIMIT + 5]
      : o.side === 'buy'
        ? [MARKET, MARKET + 1, MARKET + 2]
        : [MARKET, MARKET + 1, MARKET + 2, MARKET + 3];
    let opening: string;
    if (!top) opening = `There are no ${otherWord}s, so nothing can trade.`;
    else if (!isLimit)
      opening = `It takes any price, best first. The best ${otherWord} is ${top.price}.`;
    else if (crosses(o.side, o.price, top.price))
      opening = `The best ${otherWord} is ${top.price}, ${top.price === o.price ? 'equal to' : o.side === 'buy' ? 'below' : 'above'} ${o.price}, so it crosses and trades.`;
    else
      opening = `The best ${otherWord} is ${top.price}, ${o.side === 'buy' ? 'above' : 'below'} ${o.price}, so nothing trades.`;
    record('arrive', [...call, MATCH, WHILE], `Order #${id} arrives: ${what}. ${opening}`);

    const stoppedAt = match(incoming);
    const filled = o.qty - incoming.left;
    if (incoming.left === 0) {
      results.push(`filled ${filled}`);
      continue;
    }

    if (!isLimit) {
      fate.set(id, { kind: 'market' });
      record(
        'drop',
        [WHILE, MARKET + 4],
        filled
          ? `No ${otherWord}s are left, and a market order never rests, so the other ${incoming.left} ${incoming.left === 1 ? 'is' : 'are'} dropped.`
          : `A market order never rests, so ${incoming.left === 1 ? 'it is' : `all ${incoming.left} are`} dropped.`,
      );
      results.push(
        filled ? `filled ${filled}, dropped ${incoming.left}` : `dropped ${incoming.left}`,
      );
      continue;
    }

    // A limit order with quantity left rests on its own side.
    const own = book[o.side];
    let li = own.findIndex((l) => !better(o.side, l.price, o.price));
    if (li === -1) li = own.length;
    const existing = own[li]?.price === o.price ? own[li] : null;
    const queue = existing ? [...existing.orders] : [];
    if (existing) existing.orders.push({ id, qty: incoming.left });
    else own.splice(li, 0, { price: o.price, orders: [{ id, qty: incoming.left }] });
    const why =
      filled === 0
        ? ''
        : stoppedAt === null
          ? `No ${otherWord}s are left. `
          : `The next ${otherWord}, ${stoppedAt}, is ${o.side === 'buy' ? 'above' : 'below'} ${o.price}, so matching stops. `;
    const where = queue.length
      ? `at the back of the queue at ${o.price}, behind ${ids(queue)}`
      : `at ${o.price}, a new price level`;
    const isBest = li === 0;
    record(
      'rest',
      [
        ...(filled ? (stoppedAt === null ? [WHILE] : TOP) : [WHILE]),
        o.side === 'buy' ? LIMIT + 3 : LIMIT + 6,
        LIMIT + 8,
      ],
      `${why}${filled ? `The ${incoming.left} left rest` : 'It rests'} as ${o.side === 'buy' ? 'a bid' : 'an ask'} ${where}.${isBest && !queue.length ? ` It is the best ${sideWord(o.side)} now.` : ''}`,
    );
    results.push(filled ? `filled ${filled}, ${incoming.left} rest` : `${incoming.left} rest`);
  }
  return { steps, results };
}

export const bestBid = (s: Pick<BookStep, 'bids'>) => s.bids[0]?.price ?? null;
export const bestAsk = (s: Pick<BookStep, 'asks'>) => s.asks[0]?.price ?? null;

// The address form: buy.10.101_sell.5.102_mbuy.20_cancel.3

export function encodeBookOps(ops: readonly BookOp[]): string {
  return joinOps(
    ops.map((o) =>
      o.type === 'cancel'
        ? ['cancel', o.id]
        : o.type === 'market'
          ? [`m${o.side}`, o.qty]
          : [o.side, o.qty, o.price],
    ),
  );
}

export function decodeBookOps(text: string | null): BookOp[] | null {
  const out: BookOp[] = [];
  for (const [code, a, b, ...rest] of splitOps(text)) {
    if (rest.length) return null;
    if (code === 'cancel') {
      const id = int(a, 1, 999);
      if (id === null || b !== undefined) return null;
      out.push({ type: 'cancel', id });
    } else if (code === 'mbuy' || code === 'msell') {
      const qty = int(a, 1, BOOK_MAX_QTY);
      if (qty === null || b !== undefined) return null;
      out.push({ type: 'market', side: code === 'mbuy' ? 'buy' : 'sell', qty });
    } else if (code === 'buy' || code === 'sell') {
      const qty = int(a, 1, BOOK_MAX_QTY);
      const price = int(b, 1, BOOK_MAX_PRICE);
      if (qty === null || price === null) return null;
      out.push({ type: 'limit', side: code, qty, price });
    } else return null;
  }
  return out.length <= MAX_OPS ? out : null;
}

export interface BookPreset {
  id: string;
  name: string;
  ops: BookOp[];
}

const buy = (qty: number, price: number): BookOp => ({ type: 'limit', side: 'buy', qty, price });
const sell = (qty: number, price: number): BookOp => ({ type: 'limit', side: 'sell', qty, price });
const mkt = (side: Side, qty: number): BookOp => ({ type: 'market', side, qty });
const cancel = (id: number): BookOp => ({ type: 'cancel', id });

export const BOOK_PRESETS: BookPreset[] = [
  {
    id: 'sweep',
    name: 'Sweep two levels',
    ops: [
      sell(3, 101),
      sell(2, 101),
      sell(4, 102),
      sell(5, 103),
      buy(4, 99),
      buy(3, 98),
      buy(8, 102),
    ],
  },
  {
    id: 'rest',
    name: 'Partial fill rests',
    ops: [sell(4, 100), sell(6, 102), buy(5, 99), buy(3, 98), buy(10, 101)],
  },
  {
    id: 'cancel',
    name: 'Cancel in a queue',
    ops: [buy(5, 100), buy(3, 100), buy(4, 100), sell(6, 102), cancel(2), sell(7, 100)],
  },
  {
    id: 'market',
    name: 'Market order too big',
    ops: [sell(3, 101), sell(4, 102), sell(2, 104), buy(5, 99), mkt('buy', 12)],
  },
];

export function randomBookOps(seed: number, count = 14): BookOp[] {
  const rand = mulberry32(seed);
  const pick = (n: number) => Math.floor(rand() * n);
  const ops: BookOp[] = [];
  let orders = 0;
  for (let i = 0; i < count; i++) {
    const r = rand();
    const side: Side = rand() < 0.5 ? 'buy' : 'sell';
    if (r < 0.12 && orders > 2) ops.push(mkt(side, 1 + pick(8)));
    else if (r < 0.27 && orders > 1) {
      ops.push(cancel(1 + pick(orders)));
      continue;
    } else {
      // Buyers mostly bid below 100 and sellers ask above it, with some overlap.
      const price = side === 'buy' ? 96 + pick(6) : 99 + pick(6);
      ops.push(side === 'buy' ? buy(1 + pick(9), price) : sell(1 + pick(9), price));
    }
    orders++;
  }
  return ops;
}
