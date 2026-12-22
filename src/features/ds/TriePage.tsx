import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Code } from '@/components/Code';
import { Transport } from '@/components/Transport';
import { Segmented } from '@/components/ui/segmented';
import { Note, PanelSection, Workbench } from '@/components/Workbench';
import {
  decodeTrieOps,
  encodeTrieOps,
  isTrieWord,
  randomTrieOps,
  runTrie,
  storedWords,
  TRIE_CODE,
  TRIE_MAX_WORD,
  TRIE_PRESETS,
  trieOpLabel,
  type TrieOp,
  type TrieOpType,
} from '@/engine/ds/trie';
import { Field, Legend, OpsBar } from './OpsBar';
import { TrieCanvas } from './TrieCanvas';
import { newSeed, useOpsRun, useSearchSync, useStartStep } from './useOpsRun';

const keyOf = (ops: readonly TrieOp[]) => encodeTrieOps(ops);
const PRESET_KEYS = new Map(TRIE_PRESETS.map((p) => [keyOf(p.ops), p.id]));

export default function TriePage() {
  const [params] = useSearchParams();
  const start = useStartStep();
  const [damaged, setDamaged] = useState(
    () => params.has('ops') && decodeTrieOps(params.get('ops')) === null,
  );
  const [ops, setOps] = useState<TrieOp[]>(
    () => (params.has('ops') && decodeTrieOps(params.get('ops'))) || TRIE_PRESETS[0].ops,
  );
  const [random, setRandom] = useState<string | null>(null);
  const [form, setForm] = useState({ type: 'insert' as TrieOpType, word: '' });
  const [error, setError] = useState<string | null>(null);

  const key = keyOf(ops);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key stands for the op list
  const run = useMemo(() => runTrie(ops), [key]);
  const { index, step, seek, seekOp, canNext, playback, restart, finished } = useOpsRun(
    key,
    run.steps,
    start,
  );

  const change = (next: TrieOp[], at: 'start' | 'last-op' = 'start') => {
    setDamaged(false);
    setError(null);
    setOps(next);
    restart(keyOf(next), at);
  };
  const load = (id: string) => {
    if (id === 'random') {
      const next = randomTrieOps(newSeed());
      setRandom(keyOf(next));
      change(next);
    } else change(TRIE_PRESETS.find((p) => p.id === id)!.ops);
  };
  const add = () => {
    const word = form.word.trim().toLowerCase();
    if (!isTrieWord(word))
      return setError(`Use 1 to ${TRIE_MAX_WORD} letters from a to z, with no spaces.`);
    change([...ops, { type: form.type, word }], 'last-op');
  };

  const search =
    PRESET_KEYS.get(key) === TRIE_PRESETS[0].id ? '' : new URLSearchParams({ ops: key }).toString();
  useSearchSync(search);
  const chosen = PRESET_KEYS.get(key) ?? (key === random ? 'random' : null);
  const tone = step.kind === 'found' ? 'good' : 'normal';
  const words = storedWords(step.nodes);

  return (
    <Workbench
      search={search}
      title="Trie"
      summary="A tree of letters. Words that start the same way share the same path from the root, so checking a word or a prefix takes one step per letter, however many words are stored."
      controls={
        <Segmented
          label="Example"
          value={chosen}
          options={[
            ...TRIE_PRESETS.map((p) => ({ value: p.id, label: p.name })),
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
            ops={ops.map((o, i) => ({ label: trieOpLabel(o), result: run.results[i] }))}
            current={step.op}
            finished={finished}
            onSeek={seekOp}
            onRemove={(i) => change(ops.filter((_, j) => j !== i))}
            onClear={() => change([])}
            onSubmit={add}
            error={error}
            damaged={damaged}
          >
            <Segmented
              label="Operation"
              value={form.type}
              options={[
                { value: 'insert', label: 'insert' },
                { value: 'search', label: 'search' },
                { value: 'startsWith', label: 'startsWith' },
              ]}
              onChange={(type) => setForm({ ...form, type })}
            />
            <Field
              label="word"
              className="w-28"
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              maxLength={TRIE_MAX_WORD}
              placeholder="apple"
              value={form.word}
              onChange={(e) => setForm({ ...form, word: e.target.value })}
            />
          </OpsBar>
          <div className="flex min-h-[18rem] items-center justify-center p-3 lg:min-h-0 lg:flex-1 lg:p-6">
            <TrieCanvas step={step} />
          </div>
          <Legend
            items={[
              {
                swatch: <span className="size-3 rounded-full bg-yellow" />,
                name: 'the path walked so far',
              },
              {
                swatch: <span className="size-3 rounded-full bg-blue" />,
                name: 'made by this insert',
              },
              {
                swatch: <span className="size-3 rounded-full border-2 border-dashed border-red" />,
                name: 'the letter that is missing',
              },
              {
                swatch: (
                  <span className="size-3.5 rounded-full border border-ink p-px outline outline-1 outline-offset-1 outline-ink" />
                ),
                name: 'a word ends here',
              },
            ]}
            note="The thick ring is where the walk is now."
          />
        </>
      }
      panel={
        <>
          <PanelSection title="The code, in Python">
            <Code label="Trie in Python" code={TRIE_CODE} active={step.lines} />
          </PanelSection>
          <PanelSection title="Words stored">
            <ul className="flex min-h-8 flex-wrap gap-1.5">
              {words.length === 0 && <li className="text-sm text-muted">None yet</li>}
              {words.map((w) => (
                <li
                  key={w}
                  className="rounded-md border border-line bg-raised px-2 py-1 font-mono text-[0.8125rem]"
                >
                  {w}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-pretty text-muted">
              A node with no end mark is only a prefix. That is why search("app") can be false while
              startsWith("app") is true.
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
