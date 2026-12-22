import { AnimatePresence, motion } from 'motion/react';
import type { TrieStep } from '@/engine/ds/trie';
import { cn } from '@/lib/utils';

const X = 46;
const Y = 62;
const R = 16;
const PAD = 30;
const MOVE = { duration: 0.22, ease: [0.22, 1, 0.36, 1] } as const;
/** The node a missing letter would hang from is drawn as this id. */
const GHOST = -1;

interface Placed {
  x: number;
  y: number;
}

/** Leaves go left to right in letter order, and a parent sits over the middle of its children. */
function layout(step: TrieStep) {
  const kids = new Map<number, { id: number; ch: string }[]>();
  const add = (parent: number, id: number, ch: string) => {
    if (!kids.has(parent)) kids.set(parent, []);
    kids.get(parent)!.push({ id, ch });
  };
  for (const n of step.nodes) if (n.parent !== null) add(n.parent, n.id, n.ch);
  if (step.missing) add(step.missing.from, GHOST, step.missing.ch);
  for (const list of kids.values()) list.sort((a, b) => a.ch.localeCompare(b.ch));

  const pos = new Map<number, Placed>();
  let leaf = 0;
  let depth = 0;
  const place = (id: number, d: number): number => {
    depth = Math.max(depth, d);
    const children = kids.get(id) ?? [];
    let x: number;
    if (children.length === 0) x = leaf++;
    else {
      const xs = children.map((c) => place(c.id, d + 1));
      x = (xs[0] + xs[xs.length - 1]) / 2;
    }
    pos.set(id, { x: PAD + R + x * X, y: PAD + R + d * Y });
    return x;
  };
  place(0, 0);
  return {
    pos,
    width: PAD * 2 + R * 2 + Math.max(0, leaf - 1) * X,
    height: PAD * 2 + R * 2 + depth * Y,
    leaves: leaf,
  };
}

export function TrieCanvas({ step }: { step: TrieStep }) {
  const { pos, width, height, leaves } = layout(step);
  const onPath = new Set(step.path);
  const created = new Set(step.created);
  const current = step.path[step.path.length - 1];
  const ghost = step.missing && pos.get(GHOST)!;
  const from = step.missing && pos.get(step.missing.from)!;

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Trie with ${step.nodes.length - 1} letter nodes.${step.path.length > 1 ? ` The walk is at depth ${step.path.length - 1}.` : ''}`}
        className="mx-auto block h-auto"
        style={{
          width: '100%',
          maxWidth: width * 1.2,
          minWidth: Math.min(width, leaves * 34 + 60),
        }}
      >
        <AnimatePresence initial={false}>
          {step.nodes.map((n) => {
            if (n.parent === null) return null;
            const a = pos.get(n.parent)!;
            const b = pos.get(n.id)!;
            const walked = onPath.has(n.id);
            return (
              <motion.line
                key={`e${n.id}`}
                initial={{ opacity: 0, x1: a.x, y1: a.y, x2: b.x, y2: b.y }}
                animate={{ opacity: 1, x1: a.x, y1: a.y, x2: b.x, y2: b.y }}
                exit={{ opacity: 0 }}
                transition={MOVE}
                stroke={walked ? 'var(--ink)' : 'var(--line)'}
                strokeWidth={walked ? 3 : 1.75}
              />
            );
          })}
        </AnimatePresence>
        {ghost && from && (
          <line
            x1={from.x}
            y1={from.y}
            x2={ghost.x}
            y2={ghost.y}
            stroke="var(--red)"
            strokeWidth={2}
            strokeDasharray="5 4"
          />
        )}

        <AnimatePresence initial={false}>
          {step.nodes.map((n) => {
            const p = pos.get(n.id)!;
            const isNew = created.has(n.id);
            const walked = onPath.has(n.id);
            const here = n.id === current;
            return (
              <motion.g
                key={n.id}
                initial={{ opacity: 0, x: p.x, y: p.y, scale: 0.6 }}
                animate={{ opacity: 1, x: p.x, y: p.y, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={MOVE}
              >
                {n.end && <circle r={R + 4.5} fill="none" stroke="var(--ink)" strokeWidth={1.5} />}
                <circle
                  r={R}
                  strokeWidth={here ? 3 : 1.5}
                  className={cn(
                    'stroke-ink',
                    isNew ? 'fill-blue' : walked ? 'fill-yellow' : 'fill-raised',
                  )}
                />
                {n.parent === null ? (
                  <text y={-R - 9} textAnchor="middle" className="fill-muted text-[12px]">
                    root
                  </text>
                ) : (
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    className={cn(
                      'text-[16px] font-semibold',
                      isNew ? 'fill-on-blue' : walked ? 'fill-on-yellow' : 'fill-ink',
                    )}
                  >
                    {n.ch}
                  </text>
                )}
              </motion.g>
            );
          })}
        </AnimatePresence>

        {ghost && step.missing && (
          <g transform={`translate(${ghost.x} ${ghost.y})`}>
            <circle r={R} fill="none" stroke="var(--red)" strokeWidth={2} strokeDasharray="5 4" />
            <text
              textAnchor="middle"
              dominantBaseline="central"
              className="fill-ink text-[16px] font-semibold"
            >
              {step.missing.ch}
            </text>
            <text y={R + 14} textAnchor="middle" className="fill-ink text-[11px]">
              no edge
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
