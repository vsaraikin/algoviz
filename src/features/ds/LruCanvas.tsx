import { AnimatePresence, motion } from 'motion/react';
import { useId } from 'react';
import type { LruStep } from '@/engine/ds/lru';

const H = {
  pad: 24,
  nodeMain: 76,
  nodeCross: 56,
  gap: 40,
  endMain: 60,
  listCross: 48,
  mapCross: 214,
  cellMain: 52,
  cellCross: 40,
  cellGap: 14,
  crossTotal: 300,
};
const V = {
  pad: 40,
  nodeMain: 54,
  nodeCross: 116,
  gap: 30,
  endMain: 40,
  listCross: 200,
  mapCross: 24,
  cellMain: 44,
  cellCross: 76,
  cellGap: 14,
  crossTotal: 340,
};

const MOVE = { duration: 0.22, ease: [0.22, 1, 0.36, 1] } as const;

const TAGS: Partial<Record<LruStep['kind'], string>> = {
  found: 'found',
  move: 'moved',
  update: 'updated',
  room: 'new',
  insert: 'new',
};

interface Props {
  step: LruStep;
  capacity: number;
  vertical: boolean;
}

/** The doubly linked list across the top, the map below it, and the map's pointers into the list. */
export function LruCanvas({ step, capacity, vertical }: Props) {
  const id = useId();
  const D = vertical ? V : H;
  const n = step.list.length;
  const mainTotal = D.pad * 2 + D.endMain * 2 + D.gap + capacity * (D.nodeMain + D.gap);
  const box = (main: number, cross: number, sMain: number, sCross: number) =>
    vertical
      ? { x: cross, y: main, width: sCross, height: sMain }
      : { x: main, y: cross, width: sMain, height: sCross };
  const point = (main: number, cross: number) =>
    vertical ? { x: cross, y: main } : { x: main, y: cross };

  const nodeMain = (i: number) => D.pad + D.endMain + D.gap + i * (D.nodeMain + D.gap);
  const tailMain = nodeMain(n);

  // The map has no order of its own, so its cells are sorted by key. The pointers
  // cross each other, and that is the point: the map can reach any node at once.
  const keys = step.list.map((x) => x.key).sort((a, b) => a - b);
  const ghost = step.lookup !== null && !keys.includes(step.lookup) ? step.lookup : null;
  const cells = ghost === null ? keys : [...keys, ghost].sort((a, b) => a - b);
  const cellsSpan = cells.length * D.cellMain + Math.max(0, cells.length - 1) * D.cellGap;
  const cellMain = (i: number) => (mainTotal - cellsSpan) / 2 + i * (D.cellMain + D.cellGap);

  const linkPath = (from: number, to: number) => {
    const c = D.listCross + D.nodeCross / 2;
    const a = point(from + 4, c);
    const b = point(to - 4, c);
    return `M${a.x} ${a.y}L${b.x} ${b.y}`;
  };
  const pointer = (key: number) => {
    const ci = cells.indexOf(key);
    const ni = step.list.findIndex((x) => x.key === key);
    const cm = cellMain(ci) + D.cellMain / 2;
    const nm = nodeMain(ni) + D.nodeMain / 2;
    // From the cell's side facing the list to the node's side facing the map.
    const c0 = vertical ? D.mapCross + D.cellCross : D.mapCross;
    const c1 = vertical ? D.listCross - 6 : D.listCross + D.nodeCross + 6;
    const mid = (c0 + c1) / 2;
    const a = point(cm, c0);
    const p = point(cm, mid);
    const q = point(nm, mid);
    const b = point(nm, c1);
    return `M${a.x} ${a.y}C${p.x} ${p.y} ${q.x} ${q.y} ${b.x} ${b.y}`;
  };

  const width = vertical ? D.crossTotal : mainTotal;
  const height = vertical ? mainTotal : D.crossTotal;
  const tag = TAGS[step.kind];

  const end = (label: string, main: number) => (
    <motion.g initial={false} animate={point(main, D.listCross)} transition={MOVE}>
      <rect
        {...box(0, 0, D.endMain, D.nodeCross)}
        rx={8}
        fill="none"
        stroke="var(--muted)"
        strokeWidth={1.5}
        strokeDasharray="5 4"
      />
      <text
        {...centre(box(0, 0, D.endMain, D.nodeCross))}
        className="fill-muted text-[13px]"
        textAnchor="middle"
        dominantBaseline="central"
      >
        {label}
      </text>
    </motion.g>
  );

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`List from head to tail: ${step.list.map((x) => `${x.key} = ${x.val}`).join(', ') || 'empty'}. The map holds ${keys.length ? `keys ${keys.join(', ')}` : 'no keys'}.`}
      className="mx-auto block h-auto w-full"
      // Grows with the space, but not past the size its labels were drawn for.
      style={{ maxWidth: width * 1.15 }}
    >
      <defs>
        <marker
          id={`${id}-ink`}
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M0 0L10 5L0 10z" fill="var(--ink)" />
        </marker>
        <marker
          id={`${id}-line`}
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M0 0L10 5L0 10z" fill="var(--muted)" />
        </marker>
      </defs>

      {vertical ? (
        <>
          <text x={D.mapCross} y={22} className="fill-muted text-[13px]">
            map
          </text>
          <text x={D.listCross} y={22} className="fill-muted text-[13px]">
            list, newest at the top
          </text>
        </>
      ) : (
        <>
          <text x={D.pad} y={D.listCross - 16} className="fill-muted text-[13px]">
            list: newest after head, oldest before tail
          </text>
          <text x={D.pad} y={D.mapCross + D.cellCross + 26} className="fill-muted text-[13px]">
            map: key → node
          </text>
        </>
      )}

      {/* The prev and next links of the list, both ways at once. */}
      {[D.pad + D.endMain, ...step.list.map((_, i) => nodeMain(i) + D.nodeMain)].map((from, i) => (
        <motion.path
          key={`link-${i}`}
          initial={false}
          animate={{ d: linkPath(from, i < n ? nodeMain(i) : tailMain) }}
          transition={MOVE}
          stroke="var(--muted)"
          strokeWidth={1.5}
          fill="none"
          markerStart={`url(#${id}-line)`}
          markerEnd={`url(#${id}-line)`}
        />
      ))}

      {end('head', D.pad)}
      {end('tail', tailMain)}

      <AnimatePresence initial={false}>
        {step.list.map((node, i) => {
          const touched = node.key === step.touched;
          const victim = node.key === step.victim;
          const r = box(0, 0, D.nodeMain, D.nodeCross);
          const c = centre(r);
          return (
            <motion.g
              key={node.key}
              initial={{ opacity: 0, ...point(nodeMain(i), D.listCross) }}
              animate={{ opacity: 1, ...point(nodeMain(i), D.listCross) }}
              exit={{ opacity: 0 }}
              transition={MOVE}
            >
              <rect
                {...r}
                rx={8}
                strokeWidth={victim || touched ? 2.5 : 1.5}
                strokeDasharray={victim ? '6 4' : undefined}
                className={
                  victim
                    ? 'fill-red stroke-ink'
                    : touched
                      ? 'fill-yellow stroke-ink'
                      : 'fill-raised stroke-ink'
                }
              />
              <text
                x={c.x}
                y={c.y - 8}
                textAnchor="middle"
                dominantBaseline="central"
                className={`text-[19px] font-semibold ${victim ? 'fill-on-red' : touched ? 'fill-on-yellow' : 'fill-ink'}`}
              >
                {node.key}
              </text>
              <text
                x={c.x}
                y={c.y + 13}
                textAnchor="middle"
                dominantBaseline="central"
                className={`text-[12px] ${victim ? 'fill-on-red' : touched ? 'fill-on-yellow' : 'fill-muted'}`}
              >
                val {node.val}
              </text>
              {(victim || (touched && tag)) && (
                <Tag x={c.x} y={r.y} text={victim ? 'evict' : tag!} />
              )}
            </motion.g>
          );
        })}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {keys.map((key) => (
          <motion.path
            key={`ptr-${key}`}
            initial={{ opacity: 0, d: pointer(key) }}
            animate={{ opacity: 1, d: pointer(key) }}
            exit={{ opacity: 0 }}
            transition={MOVE}
            fill="none"
            stroke={key === step.lookup ? 'var(--ink)' : 'var(--muted)'}
            strokeWidth={key === step.lookup ? 2.5 : 1.25}
            strokeOpacity={key === step.lookup ? 1 : 0.6}
            markerEnd={`url(#${id}-${key === step.lookup ? 'ink' : 'line'})`}
          />
        ))}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {cells.map((key, i) => {
          const r = box(0, 0, D.cellMain, D.cellCross);
          const c = centre(r);
          const missing = key === ghost;
          return (
            <motion.g
              key={`cell-${key}`}
              initial={{ opacity: 0, ...point(cellMain(i), D.mapCross) }}
              animate={{ opacity: 1, ...point(cellMain(i), D.mapCross) }}
              exit={{ opacity: 0 }}
              transition={MOVE}
            >
              <rect
                {...r}
                rx={6}
                strokeWidth={key === step.lookup ? 2.5 : 1.5}
                strokeDasharray={missing ? '5 4' : undefined}
                className={missing ? 'fill-none stroke-ink' : 'fill-panel stroke-ink'}
              />
              <text
                x={c.x}
                y={missing ? c.y - 6 : c.y}
                textAnchor="middle"
                dominantBaseline="central"
                className="fill-ink text-[16px] font-semibold"
              >
                {key}
              </text>
              {missing && (
                <text
                  x={c.x}
                  y={c.y + 11}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="fill-muted text-[10px]"
                >
                  absent
                </text>
              )}
            </motion.g>
          );
        })}
      </AnimatePresence>
    </svg>
  );
}

const centre = (r: { x: number; y: number; width: number; height: number }) => ({
  x: r.x + r.width / 2,
  y: r.y + r.height / 2,
});

/** A small label on the top edge of a node. */
function Tag({ x, y, text }: { x: number; y: number; text: string }) {
  const w = text.length * 7 + 14;
  return (
    <g>
      <rect x={x - w / 2} y={y - 10} width={w} height={20} rx={10} className="fill-ink" />
      <text
        x={x}
        y={y}
        textAnchor="middle"
        dominantBaseline="central"
        className="fill-stage text-[11px] font-semibold"
      >
        {text}
      </text>
    </g>
  );
}
