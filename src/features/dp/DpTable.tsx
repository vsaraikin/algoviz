import { motion } from 'motion/react';
import { useId } from 'react';

export type Cell = [row: number, col: number];

export interface Head {
  main: string;
  sub?: string;
  /** Drawn in red: part of the answer. */
  marked?: boolean;
}

export interface TableRead {
  cell: Cell;
  label: string;
  chosen: boolean;
}

interface Props {
  label: string;
  rowHeads: Head[];
  colHeads: Head[];
  /** What the row and column numbers mean, for the corner. */
  corner: string;
  headWidth: number;
  table: (number | null)[][];
  cell: Cell | null;
  fresh: Cell[];
  reads: TableRead[];
  path: Cell[];
  /** The cell the walk back is at, during the walk back. */
  head: Cell | null;
}

const S = 48;
const TOP = 40;
const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];
const has = (list: Cell[], c: Cell) => list.some((x) => same(x, c));

/**
 * A DP table. The cell being filled is yellow, the cells it reads have blue
 * outlines with arrows (solid for the one it used), and the answer path is red.
 */
export function DpTable({
  label,
  rowHeads,
  colHeads,
  corner,
  headWidth,
  table,
  cell,
  fresh,
  reads,
  path,
  head,
}: Props) {
  const arrow = `arrow${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const rows = table.length;
  const cols = table[0]?.length ?? 0;
  const width = headWidth + cols * S;
  const height = TOP + rows * S;
  const x = (c: number) => headWidth + c * S;
  const y = (r: number) => TOP + r * S;
  // Small tables grow, tall ones stay short enough to see whole on a laptop.
  const scale = Math.min(1.5, Math.max(0.9, 440 / height));
  const mid = (c: Cell) => ({ x: x(c[1]) + S / 2, y: y(c[0]) + S / 2 });

  return (
    <div className="max-w-full overflow-x-auto pb-1">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={label}
        className="mx-auto block h-auto"
        style={{ width: '100%', maxWidth: width * scale, minWidth: width * 0.62 }}
      >
        <defs>
          <marker
            id={arrow}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M0 0 L10 5 L0 10 z" style={{ fill: 'var(--blue)' }} />
          </marker>
        </defs>
        <text x={4} y={TOP - 10} className="text-[10px]" style={{ fill: 'var(--muted)' }}>
          {corner}
        </text>
        {colHeads.map((h, c) => (
          <g key={c} textAnchor="middle">
            {h.sub && (
              <text
                x={x(c) + S / 2}
                y={12}
                className="text-[10px]"
                style={{ fill: 'var(--muted)' }}
              >
                {h.sub}
              </text>
            )}
            <text
              x={x(c) + S / 2}
              y={TOP - 9}
              className="font-mono text-[15px] font-semibold"
              style={{ fill: 'var(--ink)' }}
            >
              {h.main}
            </text>
          </g>
        ))}
        {rowHeads.map((h, r) => (
          <g key={r} style={{ fill: h.marked ? 'var(--red)' : 'var(--ink)' }}>
            <text
              x={headWidth - 10}
              y={y(r) + (h.sub ? S / 2 - 2 : S / 2 + 5)}
              textAnchor="end"
              className="font-mono text-[15px] font-semibold"
            >
              {h.main}
            </text>
            {h.sub && (
              <text
                x={headWidth - 10}
                y={y(r) + S / 2 + 13}
                textAnchor="end"
                className="text-[10px]"
                style={{ fill: h.marked ? 'var(--red)' : 'var(--muted)' }}
              >
                {h.sub}
              </text>
            )}
          </g>
        ))}
        {table.map((row, r) =>
          row.map((v, c) => {
            const here: Cell = [r, c];
            const onPath = has(path, here);
            const filling = (cell && same(cell, here)) || has(fresh, here);
            const fill = onPath ? 'var(--red)' : filling ? 'var(--yellow)' : 'var(--raised)';
            const ink = onPath ? 'var(--on-red)' : filling ? 'var(--on-yellow)' : 'var(--ink)';
            return (
              <g key={`${r}-${c}`}>
                <rect
                  x={x(c)}
                  y={y(r)}
                  width={S}
                  height={S}
                  style={{ fill, stroke: 'var(--line)', transition: 'fill 200ms' }}
                />
                {v !== null && (
                  <text
                    x={x(c) + S / 2}
                    y={y(r) + S / 2 + 5}
                    textAnchor="middle"
                    className="text-[15px] tabular-nums"
                    style={{ fill: ink, fontWeight: filling || onPath ? 600 : 400 }}
                  >
                    {v === Infinity ? '∞' : v}
                  </text>
                )}
              </g>
            );
          }),
        )}
        {reads.map((rd) => (
          <g key={`${rd.cell}`}>
            <rect
              x={x(rd.cell[1]) + 2}
              y={y(rd.cell[0]) + 2}
              width={S - 4}
              height={S - 4}
              rx={3}
              fill="none"
              strokeWidth={rd.chosen ? 3 : 2}
              strokeDasharray={rd.chosen ? undefined : '4 3'}
              style={{ stroke: 'var(--blue)' }}
            />
            <text
              x={x(rd.cell[1]) + S / 2}
              y={y(rd.cell[0]) + 13}
              textAnchor="middle"
              className="text-[9.5px] font-semibold"
              style={{ fill: 'var(--blue)' }}
            >
              {rd.label}
            </text>
          </g>
        ))}
        {cell &&
          reads.map((rd) => {
            const a = mid(rd.cell);
            const b = mid(cell);
            const len = Math.hypot(b.x - a.x, b.y - a.y);
            if (len === 0) return null;
            const ux = (b.x - a.x) / len;
            const uy = (b.y - a.y) / len;
            // From the edge of the cell it reads to the edge of the cell being filled.
            const from = Math.min(S * 0.3, len / 3);
            const to = Math.min(S * 0.42, len / 3);
            return (
              <line
                key={`a${rd.cell}`}
                x1={a.x + ux * from}
                y1={a.y + uy * from}
                x2={b.x - ux * to}
                y2={b.y - uy * to}
                strokeWidth={rd.chosen ? 2.5 : 1.5}
                strokeDasharray={rd.chosen ? undefined : '4 3'}
                markerEnd={`url(#${arrow})`}
                style={{ stroke: 'var(--blue)' }}
              />
            );
          })}
        {(cell ?? head) && (
          <motion.rect
            initial={false}
            animate={{ x: x((cell ?? head)![1]) + 1, y: y((cell ?? head)![0]) + 1 }}
            transition={{ type: 'spring', bounce: 0, duration: 0.2 }}
            width={S - 2}
            height={S - 2}
            fill="none"
            strokeWidth={2.5}
            style={{ stroke: 'var(--ink)' }}
          />
        )}
      </svg>
    </div>
  );
}

/** The rule in two lines: with names, then with numbers. */
export function Formula({
  formula,
  fallback,
}: {
  formula: [string, string] | null;
  fallback: string;
}) {
  return (
    <div className="min-h-14 w-full max-w-3xl rounded-lg border border-line bg-raised px-3 py-2 font-mono text-[0.8125rem] leading-relaxed">
      {formula ? (
        <>
          <p className="overflow-x-auto whitespace-nowrap text-muted">{formula[0]}</p>
          <p className="overflow-x-auto font-semibold whitespace-nowrap">{formula[1]}</p>
        </>
      ) : (
        <p className="font-sans text-sm text-muted">{fallback}</p>
      )}
    </div>
  );
}
