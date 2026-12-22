import { Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Code } from '@/components/Code';
import { Transport } from '@/components/Transport';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { Note, PanelSection, Workbench } from '@/components/Workbench';
import {
  KNAPSACK_CODE,
  MAX_CAPACITY,
  MAX_ITEMS,
  MAX_VALUE,
  MAX_WEIGHT,
  runKnapsack,
  type Item,
} from '@/engine/dp/knapsack';
import { useHotkeys } from '@/lib/useHotkeys';
import {
  intsFromParam,
  intsToParam,
  randomInt,
  toneOf,
  useRun,
  useSyncSearch,
  type Parsed,
} from '../patterns/kit';
import { Field, InputBar, Legend, Swatch } from '../patterns/ui';
import { DpTable, Formula } from './DpTable';

interface Bag {
  items: Item[];
  cap: number;
}

const EXAMPLES: { id: string; label: string; bag: Bag }[] = [
  {
    id: 'classic',
    label: 'Classic',
    bag: {
      items: [
        { w: 1, v: 1 },
        { w: 3, v: 4 },
        { w: 4, v: 5 },
        { w: 5, v: 7 },
      ],
      cap: 7,
    },
  },
  {
    id: 'greedy',
    label: 'Greedy fails',
    bag: {
      items: [
        { w: 6, v: 30 },
        { w: 5, v: 20 },
        { w: 5, v: 20 },
      ],
      cap: 10,
    },
  },
  {
    id: 'none',
    label: 'Nothing fits',
    bag: {
      items: [
        { w: 5, v: 10 },
        { w: 7, v: 12 },
      ],
      cap: 4,
    },
  },
];

const bagKey = (b: Bag) =>
  `${intsToParam(b.items.map((i) => i.w))}|${intsToParam(b.items.map((i) => i.v))}|${b.cap}`;

const wholeNumber =
  (min: number, max: number) =>
  (text: string): Parsed<number> =>
    /^\d+$/.test(text.trim()) && +text >= min && +text <= max
      ? { ok: true, value: +text }
      : { ok: false, error: `Use a whole number from ${min} to ${max}.` };
const parseWeight = wholeNumber(1, MAX_WEIGHT);
const parseValue = wholeNumber(1, MAX_VALUE);
const parseCap = wholeNumber(0, MAX_CAPACITY);

function readLink(params: URLSearchParams): Bag | null {
  const w = intsFromParam(params.get('w'), (xs) => xs.every((x) => x >= 1 && x <= MAX_WEIGHT));
  const v = intsFromParam(params.get('v'), (xs) => xs.every((x) => x >= 1 && x <= MAX_VALUE));
  const cap = Number(params.get('cap'));
  if (!w || !v || w.length !== v.length || w.length > MAX_ITEMS) return null;
  if (!Number.isInteger(cap) || cap < 0 || cap > MAX_CAPACITY || params.get('cap') === null)
    return null;
  return { items: w.map((x, k) => ({ w: x, v: v[k] })), cap };
}

function ItemCard({
  k,
  item,
  onChange,
  onRemove,
}: {
  k: number;
  item: Item;
  onChange: (item: Item) => void;
  onRemove: () => void;
}) {
  return (
    <li className="flex items-center gap-1.5 rounded-lg border border-line bg-raised p-1 pl-2.5">
      <span className="pr-0.5 text-sm font-semibold">{k + 1}</span>
      <span aria-hidden className="pl-1 text-xs text-muted">
        w
      </span>
      <Field
        label={`Item ${k + 1} weight`}
        labelHidden
        value={String(item.w)}
        parse={parseWeight}
        format={String}
        onChange={(w) => onChange({ ...item, w })}
        inputMode="numeric"
        className="w-12"
      />
      <span aria-hidden className="pl-1 text-xs text-muted">
        v
      </span>
      <Field
        label={`Item ${k + 1} value`}
        labelHidden
        value={String(item.v)}
        parse={parseValue}
        format={String}
        onChange={(v) => onChange({ ...item, v })}
        inputMode="numeric"
        className="w-12"
      />
      <Button
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label={`Remove item ${k + 1}`}
        onClick={onRemove}
      >
        <X />
      </Button>
    </li>
  );
}

export default function KnapsackPage() {
  const [params] = useSearchParams();
  const [bag, setBag] = useState<Bag>(() => readLink(params) ?? EXAMPLES[0].bag);
  const [random, setRandom] = useState<string | null>(null);
  const key = bagKey(bag);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key stands for the bag
  const steps = useMemo(() => runKnapsack(bag.items, bag.cap), [key]);
  const { index, step, seek, canNext, playback } = useRun(steps, key);

  const search =
    key === bagKey(EXAMPLES[0].bag)
      ? ''
      : new URLSearchParams({
          w: intsToParam(bag.items.map((i) => i.w)),
          v: intsToParam(bag.items.map((i) => i.v)),
          cap: String(bag.cap),
        }).toString();
  useSyncSearch(search);

  const set = (next: Bag) => {
    playback.pause();
    setBag(next);
  };
  const load = (id: string) => {
    if (id !== 'random') return set(EXAMPLES.find((e) => e.id === id)!.bag);
    const next = {
      items: Array.from({ length: randomInt(3, 5) }, () => ({
        w: randomInt(1, 6),
        v: randomInt(1, 15),
      })),
      cap: randomInt(5, 10),
    };
    setRandom(bagKey(next));
    set(next);
  };
  useHotkeys({ r: () => load('random') });

  const chosen =
    EXAMPLES.find((e) => bagKey(e.bag) === key)?.id ?? (key === random ? 'random' : null);
  const tracing = step.path.length > 0;
  const inBag = new Set(step.chosen);
  const weight = step.chosen.reduce((s, i) => s + bag.items[i - 1].w, 0);
  const value = step.chosen.reduce((s, i) => s + bag.items[i - 1].v, 0);

  return (
    <Workbench
      search={search}
      title="0/1 knapsack"
      summary="Pick items for a bag with limited room to get the most value. Each item goes in once or not at all. Row i allows the first i items; each cell compares skipping item i with taking it."
      controls={
        <Segmented
          label="Example items"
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
              label={`Room, 0 to ${MAX_CAPACITY}`}
              value={String(bag.cap)}
              parse={parseCap}
              format={String}
              onChange={(cap) => set({ ...bag, cap })}
              inputMode="numeric"
              className="w-24"
            />
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-xs font-medium text-muted">
                Items: w is the weight, 1 to {MAX_WEIGHT}; v is the value, 1 to {MAX_VALUE}
              </span>
              <ul className="flex flex-wrap items-end gap-2">
                {bag.items.map((item, k) => (
                  <ItemCard
                    key={k}
                    k={k}
                    item={item}
                    onChange={(it) =>
                      set({ ...bag, items: bag.items.map((x, j) => (j === k ? it : x)) })
                    }
                    onRemove={() => set({ ...bag, items: bag.items.filter((_, j) => j !== k) })}
                  />
                ))}
                <li className="self-center">
                  <Button
                    size="sm"
                    disabled={bag.items.length >= MAX_ITEMS}
                    onClick={() => set({ ...bag, items: [...bag.items, { w: 1, v: 1 }] })}
                  >
                    <Plus />
                    Add item
                  </Button>
                </li>
              </ul>
            </div>
          </InputBar>
          <div className="flex flex-col items-center gap-5 px-4 py-6 lg:flex-1 lg:justify-center lg:px-6">
            <Formula
              formula={step.formula}
              fallback={
                tracing
                  ? 'Walking back: a value that differs from the row above means that item was taken.'
                  : 'dp[i][c] = best value from the first i items with room c.'
              }
            />
            <div className="w-full max-w-3xl">
              <DpTable
                label={`Knapsack table for ${bag.items.length} items and room ${bag.cap}`}
                corner="item \ room"
                headWidth={78}
                rowHeads={[
                  { main: 'none' },
                  ...bag.items.map((it, k) => ({
                    main: String(k + 1),
                    sub: `w${it.w} v${it.v}${inBag.has(k + 1) ? ' · in' : ''}`,
                    marked: inBag.has(k + 1),
                  })),
                ]}
                colHeads={Array.from({ length: bag.cap + 1 }, (_, c) => ({ main: String(c) }))}
                table={step.table}
                cell={step.cell}
                fresh={[]}
                reads={step.reads}
                path={step.path}
                head={tracing ? step.path[step.path.length - 1] : null}
              />
            </div>
            <p className="text-sm">
              <span className="text-muted">In the bag: </span>
              {step.chosen.length > 0 ? (
                <>
                  item{step.chosen.length === 1 ? '' : 's'} {step.chosen.join(', ')}{' '}
                  <span className="text-muted">
                    · weight {weight} of {bag.cap} · value {value}
                  </span>
                </>
              ) : (
                <span className="text-muted">
                  {tracing ? 'nothing yet' : 'found during the walk back'}
                </span>
              )}
            </p>
          </div>
          <Legend
            items={[
              { mark: <Swatch className="bg-yellow" />, name: 'being filled' },
              { mark: <Swatch className="border-2 border-blue" />, name: 'read, the one used' },
              {
                mark: <Swatch className="border-2 border-dashed border-blue" />,
                name: 'read, not used',
              },
              { mark: <Swatch className="bg-red" />, name: 'answer path' },
            ]}
          />
        </>
      }
      panel={
        <PanelSection title="The code, in Python">
          <Code label="0/1 knapsack in Python" code={KNAPSACK_CODE} active={step.lines} />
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
