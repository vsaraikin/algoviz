import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Code } from '@/components/Code';
import { Transport } from '@/components/Transport';
import { Segmented } from '@/components/ui/segmented';
import { Note, PanelSection, Workbench } from '@/components/Workbench';
import {
  COIN_CHANGE_CODE,
  MAX_AMOUNT,
  MAX_COIN,
  MAX_COINS,
  runCoinChange,
  showCount,
  type CoinStep,
} from '@/engine/dp/coinChange';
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
  type Parsed,
} from '../patterns/kit';
import { Field, InputBar, Legend, Swatch } from '../patterns/ui';
import { Formula } from './DpTable';

interface Input {
  coins: number[];
  amount: number;
}

const EXAMPLES: { id: string; label: string; input: Input }[] = [
  { id: 'leetcode', label: 'LeetCode', input: { coins: [1, 2, 5], amount: 11 } },
  { id: 'greedy', label: 'Greedy fails', input: { coins: [1, 3, 4], amount: 6 } },
  { id: 'impossible', label: 'Impossible', input: { coins: [4, 6], amount: 7 } },
];
const inputKey = (i: Input) => `${intsToParam(i.coins)}|${i.amount}`;

/** The same coin twice changes nothing, so the list keeps the first of each. */
const parseCoins = (text: string): Parsed<number[]> => {
  const r = parseInts(text, { min: 1, max: MAX_COIN, most: MAX_COINS, fewest: 1, what: 'coins' });
  return r.ok ? { ok: true, value: [...new Set(r.value)] } : r;
};
const parseAmount = (text: string): Parsed<number> =>
  /^\d+$/.test(text.trim()) && +text <= MAX_AMOUNT
    ? { ok: true, value: +text }
    : { ok: false, error: `Use a whole number from 0 to ${MAX_AMOUNT}.` };

function readLink(params: URLSearchParams): Input | null {
  const coins = intsFromParam(
    params.get('coins'),
    (xs) => xs.length >= 1 && xs.length <= MAX_COINS && xs.every((x) => x >= 1 && x <= MAX_COIN),
  );
  const raw = params.get('amount');
  const amount = Number(raw);
  if (!coins || raw === null || !Number.isInteger(amount) || amount < 0 || amount > MAX_AMOUNT)
    return null;
  return { coins: [...new Set(coins)], amount };
}

function Row({ step }: { step: CoinStep }) {
  const reads = new Map(step.reads.map((r) => [r.at, r]));
  // The coin taken from each sum on the walk back.
  const takes = new Map(step.used.map((c, k) => [step.path[k], c]));
  return (
    <ol className="flex w-full max-w-3xl flex-wrap justify-center gap-x-1.5 gap-y-3">
      {step.table.map((v, a) => {
        const read = reads.get(a);
        const onPath = step.path.includes(a);
        const filling = step.cell === a;
        const final = a <= step.upTo;
        return (
          <li key={a} className="flex w-11 flex-col items-center sm:w-12">
            <span className="text-[0.6875rem] text-muted tabular-nums">{a}</span>
            <div
              className={cn(
                'relative flex h-11 w-full items-center justify-center rounded-md border text-[0.9375rem] tabular-nums transition-colors duration-200 sm:h-12',
                onPath
                  ? 'border-transparent bg-red font-semibold text-on-red'
                  : filling
                    ? 'border-transparent bg-yellow font-semibold text-on-yellow'
                    : final
                      ? 'border-line bg-raised'
                      : 'border-dashed border-line text-muted',
              )}
            >
              {read && (
                <span
                  aria-hidden
                  className={cn(
                    'absolute -inset-0.5 rounded-lg border-blue',
                    read.chosen ? 'border-[3px]' : 'border-2 border-dashed',
                  )}
                />
              )}
              {v === null ? '' : showCount(v)}
              {filling && (
                <motion.span
                  layoutId="coin-cell"
                  transition={{ type: 'spring', bounce: 0, duration: 0.2 }}
                  className="absolute -inset-1 rounded-lg border-2 border-ink"
                />
              )}
            </div>
            <span
              className={cn(
                'h-4 text-[0.6875rem] leading-4 font-semibold whitespace-nowrap',
                read ? 'text-blue' : 'text-red',
              )}
            >
              {read ? `+${read.coin}` : takes.has(a) ? `−${takes.get(a)}` : ''}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export default function CoinChangePage() {
  const [params] = useSearchParams();
  const [input, setInput] = useState<Input>(() => readLink(params) ?? EXAMPLES[0].input);
  const [random, setRandom] = useState<string | null>(null);
  const key = inputKey(input);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key stands for the input
  const steps = useMemo(() => runCoinChange(input.coins, input.amount), [key]);
  const { index, step, seek, canNext, playback } = useRun(steps, key);

  const search =
    key === inputKey(EXAMPLES[0].input)
      ? ''
      : new URLSearchParams({
          coins: intsToParam(input.coins),
          amount: String(input.amount),
        }).toString();
  useSyncSearch(search);

  const set = (next: Input) => {
    playback.pause();
    setInput(next);
  };
  const load = (id: string) => {
    if (id !== 'random') return set(EXAMPLES.find((e) => e.id === id)!.input);
    const coins = [...new Set(Array.from({ length: randomInt(2, 3) }, () => randomInt(2, 9)))];
    const next = { coins, amount: randomInt(8, 24) };
    setRandom(inputKey(next));
    set(next);
  };
  useHotkeys({ r: () => load('random') });

  const chosen =
    EXAMPLES.find((e) => inputKey(e.input) === key)?.id ?? (key === random ? 'random' : null);
  const tracing = step.path.length > 0;

  return (
    <Workbench
      search={search}
      title="Coin change"
      summary="LeetCode 322, Coin Change. The fewest coins that add up to an amount, or −1 if no mix of coins does. Every sum tries each coin as the last one and builds on the answer for what is left."
      controls={
        <Segmented
          label="Example coins"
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
              label={`Coins, up to ${MAX_COINS}, from 1 to ${MAX_COIN}`}
              value={input.coins.join(', ')}
              parse={parseCoins}
              format={(v) => v.join(', ')}
              onChange={(coins) => set({ ...input, coins })}
              className="w-56"
            />
            <Field
              label={`Amount, 0 to ${MAX_AMOUNT}`}
              value={String(input.amount)}
              parse={parseAmount}
              format={String}
              onChange={(amount) => set({ ...input, amount })}
              inputMode="numeric"
              className="w-28"
            />
          </InputBar>
          <div className="flex flex-col items-center gap-6 px-4 py-6 lg:flex-1 lg:justify-center lg:px-6">
            <Formula
              formula={step.formula}
              fallback={
                tracing
                  ? 'Walking back: from each sum, take a coin that lands on a sum needing one coin less.'
                  : step.kind === 'impossible'
                    ? `dp[${input.amount}] = ∞, so the answer is −1.`
                    : 'dp[a] = fewest coins that add up to a. ∞ means no way found yet.'
              }
            />
            <Row step={step} />
            <p className="text-sm">
              <span className="text-muted">Coins used: </span>
              {step.used.length > 0 ? (
                <span className="font-semibold tabular-nums">{step.used.join(' + ')}</span>
              ) : (
                <span className="text-muted">
                  {step.kind === 'impossible'
                    ? 'none, the amount can’t be made'
                    : 'found during the walk back'}
                </span>
              )}
            </p>
          </div>
          <Legend
            items={[
              { mark: <Swatch className="bg-yellow" />, name: 'being filled' },
              { mark: <Swatch className="border-[3px] border-blue" />, name: 'read, the one used' },
              {
                mark: <Swatch className="border-2 border-dashed border-blue" />,
                name: 'read, not used',
              },
              { mark: <Swatch className="bg-red" />, name: 'answer path' },
            ]}
          >
            The number under a cell is the coin added to it (blue) or taken from it (red).
          </Legend>
        </>
      }
      panel={
        <PanelSection title="The code, in Python">
          <Code label="Coin change in Python" code={COIN_CHANGE_CODE} active={step.lines} />
        </PanelSection>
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
