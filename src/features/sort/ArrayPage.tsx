import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Code } from '@/components/Code';
import { Transport } from '@/components/Transport';
import { Segmented } from '@/components/ui/segmented';
import { SlidingNumber } from '@/components/ui/sliding-number';
import { Note, PanelSection, Workbench } from '@/components/Workbench';
import {
  formatValues,
  makePreset,
  MAX_VALUES,
  MIN_VALUE,
  MAX_VALUE,
  parseValues,
  PRESET_NAMES,
  shuffle,
  type PresetId,
} from '@/engine/sort/input';
import { num, type ArrayStep, type Tone } from '@/engine/sort/types';
import { useHotkeys } from '@/lib/useHotkeys';
import { usePlayback } from '@/lib/usePlayback';
import { ArrayInput } from './ArrayInput';
import { ArrayStage, Legend } from './ArrayStage';
import { scaleOf, type Scale, type ToneNames } from './stageKit';

type Counter = 'comparisons' | 'swaps' | 'writes';

export interface ExtraParam {
  /** Its name in the link. */
  key: string;
  label: string;
  example: number;
  min: (n: number) => number;
  max: (n: number) => number;
  /** A good value for a freshly made array. */
  fresh?: (values: number[]) => number;
  hint?: (n: number) => string;
}

export interface StageParts<S> {
  step: S;
  array: ReactNode;
  slots: number;
  scale: Scale;
}

export interface ArrayPageConfig<S extends ArrayStep> {
  title: string;
  summary: string;
  code: readonly string[];
  codeLabel: string;
  run: (values: number[], extra: number) => S[];
  example: number[];
  presets: PresetId[];
  /** Binary search: the values are kept sorted. */
  sortInput?: boolean;
  extra?: ExtraParam;
  legend: { tone: Tone; name: string }[];
  legendNote?: string;
  counters: [Counter, string][];
  endSlot?: boolean;
  /** Draws the extra number as a line across the bars, labelled like this. */
  targetLine?: (extra: number) => string;
  /** Lays the array out with the page's own pictures. */
  stage?: (parts: StageParts<S>) => ReactNode;
  /** Shown in the panel under the counters. */
  panel?: (step: S) => ReactNode;
}

const ascending = (a: number, b: number) => a - b;
const newSeed = () => Math.floor(Math.random() * 2 ** 31);

function readLink<S extends ArrayStep>(params: URLSearchParams, c: ArrayPageConfig<S>) {
  const raw = params.get('a');
  const parsed = raw === null ? null : parseValues(raw);
  const broken = parsed !== null && !parsed.ok;
  let values = parsed?.ok ? parsed.values : c.example;
  if (c.sortInput) values = [...values].sort(ascending);
  const x = Number(params.get(c.extra?.key ?? '') ?? NaN);
  const extra = c.extra && Number.isInteger(x) && params.has(c.extra.key) ? x : c.extra?.example;
  const step = Number(params.get('step'));
  return {
    values,
    extra: extra ?? 0,
    broken,
    step: Number.isInteger(step) && step > 0 ? step : 0,
    preset: (parsed?.ok ? null : 'example') as PresetId | 'example' | null,
  };
}

/** Everything the sorting and search pages share: input, link, player, panel. */
export function ArrayPage<S extends ArrayStep>({ config: c }: { config: ArrayPageConfig<S> }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [initial] = useState(() => readLink(params, c));
  const [values, setRawValues] = useState(initial.values);
  const [extraRaw, setExtra] = useState(initial.extra);
  const [preset, setPreset] = useState(initial.preset);
  const [seed, setSeed] = useState(newSeed);
  const [broken, setBroken] = useState(initial.broken);
  // Changes whenever the values come from somewhere other than the text field.
  const [version, setVersion] = useState(0);

  const n = values.length;
  const extra = c.extra ? Math.min(c.extra.max(n), Math.max(c.extra.min(n), extraRaw)) : 0;
  const key = `${formatValues(values)}|${extra}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key stands for values and extra
  const steps = useMemo(() => c.run(values, extra), [key]);
  const scale = useMemo(() => scaleOf(values), [values]);
  const [cursor, setCursor] = useState({ key, index: initial.step });
  // New input means a new run, and a new run starts from the beginning.
  const index = cursor.key === key ? Math.min(cursor.index, steps.length - 1) : 0;
  const seek = (i: number) => setCursor({ key, index: i });
  const step = steps[index];
  const canNext = index < steps.length - 1;
  const playback = usePlayback(() => {
    if (!canNext) return false;
    seek(index + 1);
    return true;
  });

  const setValues = (next: number[], from: PresetId | 'example' | null, typed = false) => {
    playback.pause();
    setBroken(false);
    setRawValues(c.sortInput ? [...next].sort(ascending) : next);
    setPreset(from);
    if (!typed) setVersion((v) => v + 1);
  };
  const load = (id: PresetId | 'example', size = n, s = newSeed()) => {
    if (id === 'example') {
      setValues(c.example, 'example');
      if (c.extra) setExtra(c.extra.example);
      return;
    }
    setSeed(s);
    const next = makePreset(id, size, s);
    setValues(next, id);
    if (c.extra?.fresh) setExtra(c.extra.fresh([...next].sort(ascending)));
  };
  const resize = (size: number) => {
    const kind = preset === null || preset === 'example' ? 'random' : preset;
    load(kind, size, kind === preset ? seed : newSeed());
  };
  const reshuffle = () =>
    setValues(shuffle(values, newSeed()), preset === 'random' ? 'random' : null);

  useHotkeys({
    r: () => load('random'),
    ...(c.sortInput ? {} : { s: reshuffle }),
  });

  const isExample =
    formatValues(values) === formatValues(c.example) && extra === (c.extra?.example ?? 0);
  const search = isExample
    ? ''
    : `a=${formatValues(values)}${c.extra ? `&${c.extra.key}=${extra}` : ''}`;
  useEffect(() => {
    const id = window.setTimeout(
      () => navigate({ search: search ? `?${search}` : '' }, { replace: true }),
      250,
    );
    return () => window.clearTimeout(id);
  }, [search, navigate]);

  const names: ToneNames = Object.fromEntries(c.legend.map((l) => [l.tone, l.name]));
  const slots = n + (c.endSlot ? 1 : 0);
  const array = (
    <ArrayStage
      step={step}
      scale={scale}
      names={names}
      endSlot={c.endSlot}
      target={c.targetLine ? { value: extra, label: c.targetLine(extra) } : null}
    />
  );
  const tone = step.kind === 'done' ? 'good' : 'normal';
  const hint = c.extra?.hint?.(n);

  return (
    <Workbench
      search={search}
      title={c.title}
      summary={c.summary}
      controls={
        <Segmented
          label="Input"
          value={preset}
          options={[
            { value: 'example' as const, label: 'Example' },
            ...c.presets.map((p) => ({ value: p, label: PRESET_NAMES[p] })),
          ]}
          onChange={(id) => load(id)}
          onRepeat={(id) => id !== 'example' && load(id)}
        />
      }
      note={<Note tone={tone} text={step.note} playing={playback.playing} />}
      stage={
        <>
          <ArrayInput
            key={version}
            values={values}
            maxSize={MAX_VALUES}
            sortInput={!!c.sortInput}
            onValues={(v) => setValues(v, null, true)}
            onSize={resize}
            onShuffle={c.sortInput ? undefined : reshuffle}
            extra={
              c.extra && {
                label: c.extra.label,
                value: extra,
                min: c.extra.min(n),
                max: c.extra.max(n),
                onChange: (v) => {
                  playback.pause();
                  setExtra(v);
                },
                hint,
              }
            }
          />
          {broken && (
            <p
              role="alert"
              className="border-b border-line bg-yellow px-4 py-2 text-sm text-on-yellow lg:px-6"
            >
              The values in this link can't be read, so this is the example. Values are whole
              numbers from {num(MIN_VALUE)} to {MAX_VALUE}, up to {MAX_VALUES} of them.
            </p>
          )}
          <div className="flex flex-col gap-6 px-4 pt-3 pb-5 lg:flex-1 lg:px-6">
            {c.stage ? c.stage({ step, array, slots, scale }) : array}
          </div>
          <Legend items={c.legend} note={c.legendNote} />
        </>
      }
      panel={
        <>
          <PanelSection title="The code, in Python">
            <Code label={c.codeLabel} code={c.code} active={step.lines} />
          </PanelSection>
          <PanelSection title="State">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              {c.counters.map(([k, label]) => (
                <div key={k} className="contents">
                  <dt className="text-muted">{label}</dt>
                  <dd className="font-semibold">
                    <SlidingNumber value={step[k]} />
                  </dd>
                </div>
              ))}
            </dl>
            {step.vars.length > 0 && (
              <table className="mt-3 w-full text-left text-sm tabular-nums">
                <caption className="sr-only">Variables</caption>
                <tbody>
                  {step.vars.map(([name, value]) => (
                    <tr key={name} className="border-t border-line">
                      <th scope="row" className="py-1 pr-4 font-mono text-[0.8125rem] font-medium">
                        {name}
                      </th>
                      <td className="w-full">{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </PanelSection>
          {c.panel?.(step)}
        </>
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
