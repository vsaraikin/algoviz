import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Code } from '@/components/Code';
import { Transport } from '@/components/Transport';
import { Segmented } from '@/components/ui/segmented';
import { Note, PanelSection, Workbench } from '@/components/Workbench';
import {
  decodeHashOps,
  encodeHashOps,
  HASH_MAP_CODE,
  HASH_MAX_KEY,
  HASH_MAX_VALUE,
  HASH_PRESETS,
  hashOf,
  hashOpLabel,
  homeOf,
  randomHashOps,
  runHashMap,
  type HashOp,
} from '@/engine/ds/hashMap';
import { int } from '@/engine/ds/ops';
import { Field, Legend, OpsBar } from './OpsBar';
import { SlotsGrid } from './SlotsGrid';
import { newSeed, useOpsRun, useSearchSync, useStartStep } from './useOpsRun';

const PRESET_KEYS = new Map(HASH_PRESETS.map((p) => [encodeHashOps(p.ops), p.id]));

export default function HashMapPage() {
  const [params] = useSearchParams();
  const start = useStartStep();
  const [damaged, setDamaged] = useState(
    () => params.has('ops') && decodeHashOps(params.get('ops')) === null,
  );
  const [ops, setOps] = useState<HashOp[]>(
    () => (params.has('ops') && decodeHashOps(params.get('ops'))) || HASH_PRESETS[0].ops,
  );
  const [random, setRandom] = useState<string | null>(null);
  const [form, setForm] = useState({ type: 'insert' as HashOp['type'], key: '', value: '' });
  const [error, setError] = useState<string | null>(null);

  const key = encodeHashOps(ops);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key stands for the op list
  const run = useMemo(() => runHashMap(ops), [key]);
  const { index, step, seek, seekOp, canNext, playback, restart, finished } = useOpsRun(
    key,
    run.steps,
    start,
  );

  const change = (next: HashOp[], at: 'start' | 'last-op' = 'start') => {
    setDamaged(false);
    setError(null);
    setOps(next);
    restart(encodeHashOps(next), at);
  };
  const load = (id: string) => {
    if (id === 'random') {
      const next = randomHashOps(newSeed());
      setRandom(encodeHashOps(next));
      change(next);
    } else change(HASH_PRESETS.find((p) => p.id === id)!.ops);
  };
  const add = () => {
    const k = int(form.key.trim(), 0, HASH_MAX_KEY);
    if (k === null) return setError(`The key must be a whole number from 0 to ${HASH_MAX_KEY}.`);
    if (form.type !== 'insert') return change([...ops, { type: form.type, key: k }], 'last-op');
    const v = int(form.value.trim(), 0, HASH_MAX_VALUE);
    if (v === null)
      return setError(`The value must be a whole number from 0 to ${HASH_MAX_VALUE}.`);
    change([...ops, { type: 'insert', key: k, value: v }], 'last-op');
  };

  const search =
    PRESET_KEYS.get(key) === HASH_PRESETS[0].id ? '' : new URLSearchParams({ ops: key }).toString();
  useSearchSync(search);
  const chosen = PRESET_KEYS.get(key) ?? (key === random ? 'random' : null);

  // The slot a typed key would start from, in the map as it is at the end of the run.
  const cap = run.steps[run.steps.length - 1].slots.length;
  const typed = int(form.key.trim(), 0, HASH_MAX_KEY);
  const tone = step.kind === 'found' || step.kind === 'cleared' ? 'good' : 'normal';

  return (
    <Workbench
      search={search}
      title="Open-addressing hash map"
      summary="The flat hash map low-latency code uses in place of std::unordered_map. Entries live in one array; on a collision, take the next slot. A search reads neighbouring slots, which sit in the same cache line."
      controls={
        <Segmented
          label="Example"
          value={chosen}
          options={[
            ...HASH_PRESETS.map((p) => ({ value: p.id, label: p.name })),
            { value: 'random', label: 'Random' },
          ]}
          onChange={load}
          onRepeat={(id) => id === 'random' && load(id)}
        />
      }
      note={<Note tone={tone} text={step.note} playing={playback.playing} />}
      stage={
        <>
          <OpsBar
            ops={ops.map((o, i) => ({ label: hashOpLabel(o), result: run.results[i] }))}
            current={step.op}
            finished={finished}
            onSeek={seekOp}
            onRemove={(i) => change(ops.filter((_, j) => j !== i))}
            onClear={() => change([])}
            onSubmit={add}
            error={error}
            damaged={damaged}
            extra={
              <p className="text-sm text-muted" aria-live="polite">
                {typed === null
                  ? `home = hash & ${cap - 1}`
                  : `hash(${typed}) = ${hashOf(typed)}, home slot ${homeOf(typed, cap)}`}
              </p>
            }
          >
            <Segmented
              label="Operation"
              value={form.type}
              options={[
                { value: 'insert', label: 'insert' },
                { value: 'find', label: 'find' },
                { value: 'erase', label: 'erase' },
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
            {form.type === 'insert' && (
              <Field
                label="value"
                inputMode="numeric"
                placeholder="0"
                value={form.value}
                onChange={(e) => setForm({ ...form, value: e.target.value })}
              />
            )}
          </OpsBar>
          <div className="flex justify-center p-3 lg:flex-1 lg:items-center lg:p-6">
            <SlotsGrid step={step} />
          </div>
          <Legend
            items={[
              {
                swatch: <span className="size-3 rounded-sm bg-yellow" />,
                name: 'probed in this operation',
              },
              {
                swatch: (
                  <span className="rounded-sm bg-blue px-1 text-[0.625rem] font-semibold text-on-blue">
                    home
                  </span>
                ),
                name: 'where the key starts',
              },
              {
                swatch: <span className="size-3 rounded-sm border-2 border-dashed border-red" />,
                name: 'gap left by erase',
              },
            ]}
            note="The black badge is the probe order, +n is how far a key sits from its home."
          />
        </>
      }
      panel={
        <>
          <PanelSection title="The code, in C++">
            <Code label="Flat hash map in C++" code={HASH_MAP_CODE} active={step.lines} />
          </PanelSection>
          <PanelSection title="The state">
            <dl className="grid grid-cols-3 gap-2 text-sm tabular-nums">
              {[
                ['entries', step.size],
                ['slots', step.slots.length],
                ['full', `${Math.round((step.size / step.slots.length) * 100)}%`],
              ].map(([k, v]) => (
                <div key={k} className="rounded-md border border-line bg-raised px-2.5 py-1.5">
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd className="font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          </PanelSection>
          <PanelSection title="Why not std::unordered_map">
            <p className="text-sm text-pretty text-muted">
              std::unordered_map keeps each entry in its own heap node, and a bucket is a linked
              list, so every lookup chases pointers to places the CPU did not load. Here a slot is 8
              bytes and the array is aligned to 64 bytes, so one cache line holds 8 slots and a
              short probe costs one trip to memory. The price: erase must move entries back, and the
              map must grow before it gets too full. The hash is multiply-shift: multiply the key by
              2654435769 in 32 bits and keep the top 16. It costs two instructions, and the mask
              then picks the low bits of that.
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
