import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Code } from '@/components/Code';
import { Transport } from '@/components/Transport';
import { Segmented } from '@/components/ui/segmented';
import { Note, PanelSection, Workbench } from '@/components/Workbench';
import { EDIT_DISTANCE_CODE, MAX_WORD, runEditDistance, type Edit } from '@/engine/dp/editDistance';
import { useHotkeys } from '@/lib/useHotkeys';
import { cn } from '@/lib/utils';
import { randomInt, toneOf, useRun, useSyncSearch, type Parsed } from '../patterns/kit';
import { Field, InputBar, Legend, Swatch } from '../patterns/ui';
import { DpTable, Formula } from './DpTable';

const EXAMPLES = [
  { id: 'horse', a: 'horse', b: 'ros' },
  { id: 'intention', a: 'intention', b: 'execution' },
  { id: 'kitten', a: 'kitten', b: 'sitting' },
];

function parse(text: string): Parsed<string> {
  if (/\s/.test(text)) return { ok: false, error: 'Leave out spaces.' };
  if ([...text].length > MAX_WORD) return { ok: false, error: `Use at most ${MAX_WORD} letters.` };
  return { ok: true, value: text };
}

function randomWord() {
  const alphabet = 'abcdeo';
  return Array.from(
    { length: randomInt(3, 7) },
    () => alphabet[randomInt(0, alphabet.length - 1)],
  ).join('');
}

function EditChip({ e }: { e: Edit }) {
  return (
    <li
      className={cn(
        'flex h-8 items-center gap-1.5 rounded-md border px-2 text-sm',
        e.op === 'keep' ? 'border-line text-muted' : 'border-red font-medium',
      )}
    >
      <span className="text-xs">{e.op}</span>
      <span className="font-mono">
        {e.op === 'replace' ? `${e.from}→${e.to}` : e.op === 'insert' ? e.to : e.from}
      </span>
    </li>
  );
}

export default function EditDistancePage() {
  const [params] = useSearchParams();
  const [words, setWords] = useState(() => {
    const a = params.get('a');
    const b = params.get('b');
    return a !== null && b !== null && parse(a).ok && parse(b).ok
      ? { a, b }
      : { a: EXAMPLES[0].a, b: EXAMPLES[0].b };
  });
  const [random, setRandom] = useState<string | null>(null);
  const { a, b } = words;
  const key = `${a}|${b}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key stands for both words
  const steps = useMemo(() => runEditDistance(a, b), [key]);
  const { index, step, seek, canNext, playback } = useRun(steps, key);

  const isDefault = a === EXAMPLES[0].a && b === EXAMPLES[0].b;
  const search = isDefault ? '' : new URLSearchParams({ a, b }).toString();
  useSyncSearch(search);

  const set = (next: { a: string; b: string }) => {
    playback.pause();
    setWords(next);
  };
  const load = (id: string) => {
    if (id !== 'random') {
      const e = EXAMPLES.find((x) => x.id === id)!;
      return set({ a: e.a, b: e.b });
    }
    const next = { a: randomWord(), b: randomWord() };
    setRandom(`${next.a}|${next.b}`);
    set(next);
  };
  useHotkeys({ r: () => load('random') });

  const chosen =
    EXAMPLES.find((e) => `${e.a}|${e.b}` === key)?.id ?? (key === random ? 'random' : null);
  const A = [...a];
  const B = [...b];
  const tracing = step.path.length > 0;

  return (
    <Workbench
      search={search}
      title="Edit distance"
      summary="LeetCode 72, Edit Distance. The fewest inserts, deletes and replaces that turn one word into another. Each cell answers the question for two prefixes and reads three smaller answers: above, left and diagonal."
      controls={
        <Segmented
          label="Example words"
          value={chosen}
          options={[
            ...EXAMPLES.map((e) => ({ value: e.id, label: `${e.a} → ${e.b}` })),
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
              label={`From, up to ${MAX_WORD} letters`}
              value={a}
              parse={parse}
              format={(v) => v}
              onChange={(v) => set({ a: v, b })}
              className="w-44"
            />
            <Field
              label={`To, up to ${MAX_WORD} letters`}
              value={b}
              parse={parse}
              format={(v) => v}
              onChange={(v) => set({ a, b: v })}
              className="w-44"
            />
          </InputBar>
          <div className="flex flex-col items-center gap-5 px-4 py-6 lg:flex-1 lg:justify-center lg:px-6">
            <Formula
              formula={step.formula}
              fallback={
                tracing
                  ? 'Walking back: each step moves to the cell the value came from.'
                  : 'dp[i][j] = fewest edits from the first i letters of the top word to the first j of the other.'
              }
            />
            <div className="w-full max-w-3xl">
              <DpTable
                label={`Edit distance table for ${a || 'the empty word'} and ${b || 'the empty word'}`}
                corner="i \ j"
                headWidth={56}
                rowHeads={['', ...A].map((ch, i) => ({ main: ch || '∅', sub: String(i) }))}
                colHeads={['', ...B].map((ch, j) => ({ main: ch || '∅', sub: String(j) }))}
                table={step.table}
                cell={step.cell}
                fresh={step.fresh}
                reads={step.reads}
                path={step.path}
                head={tracing ? step.path[step.path.length - 1] : null}
              />
            </div>
            <div className="w-full max-w-3xl">
              <h2 className="mb-1.5 text-sm font-semibold">
                Edits <span className="font-normal text-muted">left to right, as read so far</span>
              </h2>
              <ul className="flex min-h-8 flex-wrap gap-1.5">
                {step.edits.map((e, k) => (
                  <EditChip key={k} e={e} />
                ))}
                {step.edits.length === 0 && (
                  <li className="text-sm text-muted">They appear during the walk back.</li>
                )}
              </ul>
            </div>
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
          >
            Down is a delete, right is an insert, diagonal is a replace or a keep.
          </Legend>
        </>
      }
      panel={
        <PanelSection title="The code, in Python">
          <Code label="Edit distance in Python" code={EDIT_DISTANCE_CODE} active={step.lines} />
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
