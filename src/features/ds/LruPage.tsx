import { Minus, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Code } from '@/components/Code';
import { Transport } from '@/components/Transport';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { Note, PanelSection, Workbench } from '@/components/Workbench';
import {
  decodeLruOps,
  encodeLruOps,
  LRU_CODE,
  LRU_MAX_CAPACITY,
  LRU_MAX_KEY,
  LRU_MAX_VALUE,
  LRU_PRESETS,
  lruOpLabel,
  randomLruOps,
  runLru,
  type LruOp,
} from '@/engine/ds/lru';
import { int } from '@/engine/ds/ops';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { LruCanvas } from './LruCanvas';
import { Field, Legend, OpsBar } from './OpsBar';
import { newSeed, useOpsRun, useSearchSync, useStartStep } from './useOpsRun';

interface Doc {
  capacity: number;
  ops: LruOp[];
}

const keyOf = (d: Doc) => `c=${d.capacity}&ops=${encodeLruOps(d.ops)}`;
const PRESET_KEYS = new Map(LRU_PRESETS.map((p) => [keyOf(p), p.id]));

function readLink(params: URLSearchParams): Doc | null {
  if (!params.has('ops') && !params.has('c')) return null;
  const capacity = int(params.get('c') ?? '2', 1, LRU_MAX_CAPACITY);
  const ops = decodeLruOps(params.get('ops'));
  return capacity === null || ops === null ? null : { capacity, ops };
}

export default function LruPage() {
  const [params] = useSearchParams();
  const start = useStartStep();
  const [damaged, setDamaged] = useState(
    () => (params.has('ops') || params.has('c')) && !readLink(params),
  );
  const [doc, setDoc] = useState<Doc>(() => readLink(params) ?? LRU_PRESETS[0]);
  const [random, setRandom] = useState<string | null>(null);
  const [form, setForm] = useState({ type: 'put' as LruOp['type'], key: '', value: '' });
  const [error, setError] = useState<string | null>(null);
  const vertical = !useMediaQuery('(min-width: 640px)');

  const key = keyOf(doc);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key stands for the whole doc
  const run = useMemo(() => runLru(doc.capacity, doc.ops), [key]);
  const { index, step, seek, seekOp, canNext, playback, restart, finished } = useOpsRun(
    key,
    run.steps,
    start,
  );

  const change = (next: Doc, at: 'start' | 'last-op' = 'start') => {
    setDamaged(false);
    setError(null);
    setDoc(next);
    restart(keyOf(next), at);
  };
  const load = (id: string) => {
    if (id === 'random') {
      const next = randomLruOps(newSeed());
      setRandom(keyOf(next));
      change(next);
    } else change(LRU_PRESETS.find((p) => p.id === id)!);
  };
  const add = () => {
    const k = int(form.key.trim(), 0, LRU_MAX_KEY);
    if (k === null) return setError(`The key must be a whole number from 0 to ${LRU_MAX_KEY}.`);
    if (form.type === 'get')
      return change({ ...doc, ops: [...doc.ops, { type: 'get', key: k }] }, 'last-op');
    const v = int(form.value.trim(), 0, LRU_MAX_VALUE);
    if (v === null) return setError(`The value must be a whole number from 0 to ${LRU_MAX_VALUE}.`);
    change({ ...doc, ops: [...doc.ops, { type: 'put', key: k, value: v }] }, 'last-op');
  };

  const isDefault = PRESET_KEYS.get(key) === LRU_PRESETS[0].id;
  const search = isDefault
    ? ''
    : new URLSearchParams({ c: String(doc.capacity), ops: encodeLruOps(doc.ops) }).toString();
  useSearchSync(search);

  const chosen = PRESET_KEYS.get(key) ?? (key === random ? 'random' : null);

  return (
    <Workbench
      search={search}
      title="LRU cache"
      summary="A cache that throws out the least recently used key when it is full. A hash map finds a key's node at once, and a doubly linked list keeps the order of use, so get and put both take O(1)."
      controls={
        <Segmented
          label="Example"
          value={chosen}
          options={[
            ...LRU_PRESETS.map((p) => ({ value: p.id, label: p.name })),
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
            ops={doc.ops.map((o, i) => ({ label: lruOpLabel(o), result: run.results[i] }))}
            current={step.op}
            finished={finished}
            onSeek={seekOp}
            onRemove={(i) => change({ ...doc, ops: doc.ops.filter((_, j) => j !== i) })}
            onClear={() => change({ ...doc, ops: [] })}
            onSubmit={add}
            error={error}
            damaged={damaged}
            extra={
              <div
                className="flex items-center gap-1.5 text-sm text-muted"
                role="group"
                aria-label="Capacity"
              >
                capacity
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-8"
                  aria-label="Less capacity"
                  disabled={doc.capacity <= 1}
                  onClick={() => change({ ...doc, capacity: doc.capacity - 1 })}
                >
                  <Minus />
                </Button>
                <span
                  className="w-4 text-center font-semibold text-ink tabular-nums"
                  aria-live="polite"
                >
                  {doc.capacity}
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-8"
                  aria-label="More capacity"
                  disabled={doc.capacity >= LRU_MAX_CAPACITY}
                  onClick={() => change({ ...doc, capacity: doc.capacity + 1 })}
                >
                  <Plus />
                </Button>
              </div>
            }
          >
            <Segmented
              label="Operation"
              value={form.type}
              options={[
                { value: 'put', label: 'put' },
                { value: 'get', label: 'get' },
              ]}
              onChange={(type) => setForm({ ...form, type })}
            />
            <Field
              label="key"
              inputMode="numeric"
              placeholder="0"
              value={form.key}
              onChange={(e) => setForm({ ...form, key: e.target.value })}
            />
            {form.type === 'put' && (
              <Field
                label="value"
                inputMode="numeric"
                placeholder="0"
                value={form.value}
                onChange={(e) => setForm({ ...form, value: e.target.value })}
              />
            )}
          </OpsBar>
          <div className="flex min-h-[22rem] items-center justify-center p-3 sm:min-h-0 lg:flex-1 lg:p-6">
            <LruCanvas step={step} capacity={doc.capacity} vertical={vertical} />
          </div>
          <Legend
            items={[
              {
                swatch: <span className="size-3 rounded-sm bg-yellow" />,
                name: 'the node this operation uses',
              },
              {
                swatch: (
                  <span className="size-3 rounded-sm border-2 border-dashed border-ink bg-red" />
                ),
                name: 'the oldest node, thrown out',
              },
              { swatch: <span className="h-0.5 w-5 bg-ink" />, name: 'the map entry being read' },
            ]}
          />
        </>
      }
      panel={
        <>
          <PanelSection title="The code, in Python">
            <Code label="LRU cache in Python" code={LRU_CODE} active={step.lines} />
          </PanelSection>
          <PanelSection title="Why two structures">
            <p className="text-sm text-pretty text-muted">
              The map alone can't say which key is oldest, and the list alone needs a walk to find a
              key. Together, the map jumps to the node and the list moves it to the front by
              changing four pointers. The two empty end nodes mean the code never checks for None at
              the ends.
            </p>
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
