import { SkipForward } from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Code } from '@/components/Code';
import { Transport } from '@/components/Transport';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { Tip } from '@/components/ui/tooltip';
import { Note, PanelSection, Workbench } from '@/components/Workbench';
import {
  MAX_QUEENS,
  MIN_QUEENS,
  N_QUEENS_CODE,
  runNQueens,
  type QueensStep,
} from '@/engine/patterns/nQueens';
import { useHotkeys } from '@/lib/useHotkeys';
import { toneOf, useRun, useSyncSearch } from './kit';
import { InputBar, Legend, Swatch } from './ui';

const S = 60;
const LABEL = 34;
const SIZES = Array.from({ length: MAX_QUEENS - MIN_QUEENS + 1 }, (_, k) => MIN_QUEENS + k);
const DEFAULT_N = 4;

/** A crown, drawn in a 60 by 60 square. */
function Queen({
  row,
  col,
  look,
}: {
  row: number;
  col: number;
  look: 'placed' | 'solved' | 'gone';
}) {
  return (
    <motion.g
      initial={look === 'gone' ? false : { opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.18 }}
      style={{ originX: `${col * S + S / 2}px`, originY: `${row * S + S / 2}px` }}
    >
      <path
        transform={`translate(${col * S} ${row * S})`}
        d="M14 42 L11 20 L22 30 L30 15 L38 30 L49 20 L46 42 Z M14 46 H46 V50 H14 Z"
        strokeLinejoin="round"
        strokeWidth={2}
        strokeDasharray={look === 'gone' ? '4 3' : undefined}
        style={{
          fill: look === 'gone' ? 'none' : look === 'solved' ? 'var(--green)' : 'var(--ink)',
          stroke:
            look === 'gone' ? 'var(--muted)' : look === 'solved' ? 'var(--green)' : 'var(--ink)',
        }}
      />
    </motion.g>
  );
}

function Board({ n, step }: { n: number; step: QueensStep }) {
  const size = n * S;
  const solved = step.kind === 'solution';
  const center = (k: number) => k * S + S / 2;
  const [sr, sc] = step.square ?? [-1, -1];
  return (
    <svg
      viewBox={`${-LABEL} ${-LABEL} ${size + LABEL} ${size + LABEL}`}
      className="h-auto w-full max-w-[min(32rem,100%)]"
      role="img"
      aria-label={`${n} by ${n} board with ${step.queens.length} queen${step.queens.length === 1 ? '' : 's'}: ${
        step.queens.map((c, r) => `row ${r} column ${c}`).join(', ') || 'none'
      }`}
    >
      {Array.from({ length: n }, (_, k) => (
        <g key={k} className="text-[13px]" style={{ fill: 'var(--muted)' }}>
          <text x={center(k)} y={-7} textAnchor="middle">
            {k}
          </text>
          <text x={-10} y={center(k) + 4} textAnchor="end">
            {k}
          </text>
        </g>
      ))}
      {Array.from({ length: n * n }, (_, k) => {
        const r = Math.floor(k / n);
        const c = k % n;
        const hit = (step.attacked[r] >> c) & 1;
        return (
          <g key={k}>
            <rect
              x={c * S}
              y={r * S}
              width={S}
              height={S}
              style={{ fill: (r + c) % 2 ? 'var(--panel)' : 'var(--raised)' }}
            />
            {hit === 1 && (
              <circle cx={center(c)} cy={center(r)} r={4.5} style={{ fill: 'var(--muted)' }} />
            )}
          </g>
        );
      })}
      <rect
        x={0}
        y={0}
        width={size}
        height={size}
        fill="none"
        strokeWidth={1.5}
        style={{ stroke: 'var(--line)' }}
      />
      {/* The row being worked on: how deep the recursion is. */}
      {step.kind !== 'done' && step.kind !== 'solution' && step.kind !== 'init' && (
        <motion.rect
          initial={false}
          animate={{ y: sr * S }}
          transition={{ duration: 0.2 }}
          x={-LABEL + 2}
          width={4}
          height={S}
          rx={2}
          style={{ fill: 'var(--ink)' }}
        />
      )}
      {step.queens.map((c, r) => (
        <Queen key={`${r}-${c}`} row={r} col={c} look={solved ? 'solved' : 'placed'} />
      ))}
      {step.kind === 'remove' && <Queen row={sr} col={sc} look="gone" />}
      {step.kind === 'blocked' && step.attacker && (
        <g style={{ stroke: 'var(--red)' }} strokeWidth={3} strokeLinecap="round">
          <line
            x1={center(step.attacker[1])}
            y1={center(step.attacker[0])}
            x2={center(sc)}
            y2={center(sr)}
          />
          <path
            d={`M${center(sc) - 9} ${center(sr) - 9} l18 18 M${center(sc) + 9} ${center(sr) - 9} l-18 18`}
          />
          <rect
            x={step.attacker[1] * S + 3}
            y={step.attacker[0] * S + 3}
            width={S - 6}
            height={S - 6}
            rx={6}
            fill="none"
          />
        </g>
      )}
      {step.square && (
        <motion.rect
          initial={false}
          animate={{ x: sc * S + 1.5, y: sr * S + 1.5 }}
          transition={{ type: 'spring', bounce: 0, duration: 0.2 }}
          width={S - 3}
          height={S - 3}
          rx={4}
          fill="none"
          strokeWidth={3}
          style={{ stroke: step.kind === 'blocked' ? 'var(--red)' : 'var(--ink)' }}
        />
      )}
    </svg>
  );
}

function Calls({ n, step }: { n: number; step: QueensStep }) {
  const trying = step.kind === 'blocked' ? step.square : null;
  const frames = step.queens.map((c, r) => ({ row: r, text: `queen in column ${c}` }));
  if (step.kind === 'solution') frames.push({ row: n, text: 'row == n: a solution' });
  else if (trying) frames.push({ row: trying[0], text: `trying column ${trying[1]}` });
  else if (step.kind === 'remove' && step.square)
    frames.push({ row: step.square[0], text: `took back column ${step.square[1]}` });
  return (
    <ol className="flex flex-col gap-1 font-mono text-xs">
      {frames.map((f) => (
        <li key={f.row} className="flex gap-2" style={{ paddingLeft: `${f.row * 0.75}rem` }}>
          <span className="font-semibold">place({f.row})</span>
          <span className="text-muted">{f.text}</span>
        </li>
      ))}
      {frames.length === 0 && <li className="font-sans text-sm text-muted">No calls yet.</li>}
    </ol>
  );
}

export default function NQueensPage() {
  const [params] = useSearchParams();
  const [n, setN] = useState(() => {
    const p = Number(params.get('n'));
    return SIZES.includes(p) ? p : DEFAULT_N;
  });
  const steps = useMemo(() => runNQueens(n), [n]);
  const solutions = useMemo(
    () => steps.flatMap((s, k) => (s.kind === 'solution' ? [k] : [])),
    [steps],
  );
  const { index, step, seek, canNext, playback } = useRun(steps, String(n));
  const total = solutions.length;
  const nextSolution = solutions.find((k) => k > index);
  const prevSolution = solutions.findLast((k) => k < index);

  const search = n === DEFAULT_N ? '' : new URLSearchParams({ n: String(n) }).toString();
  useSyncSearch(search);

  const jump = (to: number | undefined) => {
    if (to === undefined) return;
    playback.pause();
    seek(to);
  };
  useHotkeys({ s: () => jump(nextSolution), a: () => jump(prevSolution) });

  return (
    <Workbench
      search={search}
      title="Backtracking: N-Queens"
      summary="LeetCode 51, N-Queens. Put a queen in each row, from the top down, on a square no earlier queen attacks. When a row has no such square, take the last queen back and try its next column."
      controls={
        <Segmented
          label="Board size"
          value={String(n)}
          options={SIZES.map((s) => ({ value: String(s), label: `${s}×${s}` }))}
          onChange={(v) => {
            playback.pause();
            setN(Number(v));
          }}
        />
      }
      note={<Note tone={toneOf(step.kind)} text={step.note} playing={playback.playing} />}
      stage={
        <>
          <InputBar>
            <div className="flex flex-wrap items-center gap-2">
              <Tip label="Previous solution" keys="A">
                <Button
                  size="sm"
                  disabled={prevSolution === undefined}
                  onClick={() => jump(prevSolution)}
                >
                  <SkipForward className="rotate-180" />
                  Previous
                </Button>
              </Tip>
              <Tip label="Next solution" keys="S">
                <Button
                  size="sm"
                  disabled={nextSolution === undefined}
                  onClick={() => jump(nextSolution)}
                >
                  Next solution
                  <SkipForward />
                </Button>
              </Tip>
            </div>
            <p className="self-center text-sm" aria-live="polite">
              Found <span className="font-semibold tabular-nums">{step.found}</span>
              <span className="text-muted"> of {total} solutions</span>
            </p>
            <p className="self-center text-sm text-muted">{steps.length - 1} steps in all</p>
          </InputBar>
          <div className="flex flex-col items-center gap-4 px-4 py-6 lg:flex-1 lg:justify-center lg:px-6">
            <Board n={n} step={step} />
            <p className="text-sm text-muted">
              Depth:{' '}
              <span className="font-semibold text-ink tabular-nums">{step.queens.length}</span>{' '}
              queen{step.queens.length === 1 ? '' : 's'} placed
              {step.latest && (
                <>
                  {' · '}last solution, column per row:{' '}
                  <span className="font-mono text-ink">{step.latest.join(' ')}</span>
                </>
              )}
            </p>
          </div>
          <Legend
            items={[
              {
                mark: <span aria-hidden className="size-1.5 rounded-full bg-muted" />,
                name: 'attacked by a queen',
              },
              { mark: <Swatch className="border-2 border-ink" />, name: 'square being tried' },
              {
                mark: <Swatch className="border-2 border-red" />,
                name: 'attacked: the line shows by whom',
              },
              { mark: <Swatch className="bg-green" />, name: 'a full solution' },
              {
                mark: <Swatch className="border border-dashed border-muted" />,
                name: 'queen taken back',
              },
            ]}
          />
        </>
      }
      panel={
        <>
          <PanelSection title="The code, in Python">
            <Code label="N-Queens in Python" code={N_QUEENS_CODE} active={step.lines} />
          </PanelSection>
          <PanelSection title="The recursion">
            <Calls n={n} step={step} />
          </PanelSection>
          <PanelSection title="Why the sets">
            <p className="text-sm text-pretty text-muted">
              Squares on one diagonal share row − col, and squares on the other share row + col.
              With three sets the safety check is O(1) instead of a look at every queen.
            </p>
          </PanelSection>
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
