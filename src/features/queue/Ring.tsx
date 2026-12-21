import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useSpring,
  useMotionValueEvent,
} from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import type { Item, QueueStep, QueueVariant } from '@/engine/queue';
import { threadColor } from './threadColors';

const R_IN = 92;
const R_OUT = 168;
const CLAIM_GAP = 6;

const polar = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r };
};

function sector(from: number, to: number, inner: number, outer: number) {
  const [a, b, c, d] = [polar(from, outer), polar(to, outer), polar(to, inner), polar(from, inner)];
  const large = to - from > 180 ? 1 : 0;
  return `M${a.x} ${a.y}A${outer} ${outer} 0 ${large} 1 ${b.x} ${b.y}L${c.x} ${c.y}A${inner} ${inner} 0 ${large} 0 ${d.x} ${d.y}Z`;
}

function arc(from: number, to: number, r: number) {
  const [a, b] = [polar(from, r), polar(to, r)];
  return `M${a.x} ${a.y}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${b.x} ${b.y}`;
}

interface HandProps {
  label: string;
  value: number;
  angle: number;
  outside: boolean;
  touched: boolean;
}

/** An index as a hand of the clock: tail points in from outside, head points out from the centre. */
function Hand({ label, value, angle, outside, touched }: HandProps) {
  const reduced = useReducedMotion();
  const spring = useSpring(angle, { stiffness: 170, damping: 22 });
  useEffect(() => {
    if (reduced) spring.jump(angle);
    else spring.set(angle);
  }, [spring, angle, reduced]);

  const tip = outside ? R_OUT + 32 : R_IN - 6;
  const base = outside ? tip + 13 : tip - 13;
  const labelAt = outside ? base + 22 : base - 37;
  const place = (a: number) => {
    const { x, y } = polar(a, labelAt);
    // The label is wider than it is tall, so it moves out more on the sides.
    return { arrow: `rotate(${a})`, text: `translate(${x * (outside ? 1.1 : 1)} ${y})` };
  };

  // The spring writes the attributes itself, so React does not render on every frame.
  const arrow = useRef<SVGGElement>(null);
  const text = useRef<SVGGElement>(null);
  const [initial] = useState(() => place(angle));
  useMotionValueEvent(spring, 'change', (a) => {
    const at = place(a);
    arrow.current?.setAttribute('transform', at.arrow);
    text.current?.setAttribute('transform', at.text);
  });

  return (
    <>
      <g ref={arrow} transform={initial.arrow}>
        <path d={`M0 ${-tip}L-9 ${-base}L9 ${-base}Z`} fill="var(--ink)" />
      </g>
      <g ref={text} transform={initial.text}>
        <rect
          x={-34}
          y={-13}
          width={68}
          height={26}
          rx={6}
          fill={touched ? 'var(--ink)' : 'var(--stage)'}
        />
        <text
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={18}
          fontWeight={600}
          fill={touched ? 'var(--stage)' : 'var(--ink)'}
        >
          {label} {value}
        </text>
      </g>
    </>
  );
}

interface TokenProps {
  item: Item;
  variant: QueueVariant;
  /** ghost: already read, the bytes are still there. lost: overwritten before anyone read it. */
  look: 'fresh' | 'ghost' | 'lost';
}

/** An item with its producer's name on it, because numbers repeat between producers. */
function Token({ item, variant, look }: TokenProps) {
  const { name } = variant.threads[item.by];
  const c = threadColor(name);
  const solid = look === 'fresh';
  return (
    <>
      <rect
        x={-31}
        y={-16}
        width={62}
        height={32}
        rx={16}
        fill={solid ? c.fill : 'var(--stage)'}
        stroke={solid ? 'var(--stage)' : c.line}
        strokeWidth={2}
        strokeDasharray={solid ? undefined : '4 4'}
      />
      <text
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={18}
        fontWeight={700}
        fill={solid ? c.on : 'var(--muted)'}
      >
        {name}·{item.n}
      </text>
      {look === 'lost' && (
        <path d="M-36 0H36" stroke="var(--ink)" strokeWidth={3} strokeLinecap="round" />
      )}
    </>
  );
}

export function Ring({ variant, step }: { variant: QueueVariant; step: QueueStep }) {
  const { state, touched, violation } = step;
  const n = variant.capacity;
  // Two cells go one above the other, so head and tail have room without widening the picture.
  const base = n === 2 ? -90 : 0;
  const W = n === 2 ? 400 : 444;
  const H = n === 2 ? 500 : 400;
  const span = 360 / n;
  // A wrapped index would make the hand spin backwards, so it counts moves instead.
  const angle = (index: number, version: number) =>
    base + ((variant.wrapped ? version : index) + 0.5) * span;

  const guardText = (i: number) => {
    const c = state.cells[i];
    if (variant.cellGuard === 'seq') return `number ${c.seq}`;
    if (variant.cellGuard === 'flag') return c.full ? 'full' : 'empty';
    return null;
  };
  const cellText = (i: number) => {
    const c = state.cells[i];
    const guard = guardText(i);
    const content = c.value
      ? `item ${c.value.n} from ${variant.threads[c.value.by].name}${c.mark === 'taken' ? ', already read' : ''}`
      : 'nothing written';
    return `cell ${i}: ${content}${guard ? `, marked ${guard}` : ''}`;
  };

  return (
    <svg
      viewBox={`${-W / 2} ${-H / 2} ${W} ${H}`}
      role="img"
      aria-label={`Ring of ${n} cells. Head ${state.head}, tail ${state.tail}. ${state.cells.map((_, i) => cellText(i)).join('; ')}.`}
      className="mx-auto block h-full max-h-[36rem] w-full min-w-0"
    >
      <defs>
        <pattern
          id="bug-hatch"
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="8" height="8" fill="var(--stage)" />
          <rect width="3.5" height="8" fill="var(--ink)" />
        </pattern>
      </defs>

      {state.cells.map((c, i) => {
        const from = base + i * span + 1.2;
        const to = base + (i + 1) * span - 1.2;
        const mid = polar(base + (i + 0.5) * span, (R_IN + R_OUT) / 2);
        const broken = violation?.cell === i;
        const guard = guardText(i);
        const lost = broken && violation?.kind === 'lost' ? violation.item : null;
        return (
          <g key={i}>
            <path
              d={sector(from, to, R_IN, R_OUT)}
              fill={broken ? 'url(#bug-hatch)' : 'var(--panel)'}
              stroke={touched === i || broken ? 'var(--ink)' : 'var(--line)'}
              strokeWidth={touched === i || broken ? 3 : 1.5}
              className="transition-[stroke] duration-150"
            />
            <g transform={`translate(${mid.x} ${mid.y - (guard || lost ? 14 : 0)})`}>
              <AnimatePresence mode="popLayout" initial={false}>
                {c.value && (
                  <motion.g
                    key={`${c.value.by}-${c.value.n}`}
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.4, opacity: 0 }}
                    transition={{ type: 'spring', bounce: 0.2, duration: 0.35 }}
                  >
                    <Token
                      item={c.value}
                      variant={variant}
                      look={c.mark === 'fresh' ? 'fresh' : 'ghost'}
                    />
                  </motion.g>
                )}
              </AnimatePresence>
              {!c.value && (
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={18}
                  fill="var(--muted)"
                >
                  cell {i}
                </text>
              )}
              {lost && (
                <g transform="translate(0 33)">
                  <Token item={lost} variant={variant} look="lost" />
                </g>
              )}
              {guard && !lost && (
                <g transform="translate(0 33)">
                  <rect x={-43} y={-12} width={86} height={24} rx={5} fill="var(--stage)" />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={17}
                    fontWeight={600}
                    fill="var(--ink)"
                  >
                    {guard}
                  </text>
                </g>
              )}
            </g>
          </g>
        );
      })}

      {/* Which cell each thread is working with, in that thread's colour. */}
      <AnimatePresence>
        {state.threads.map((t, i) => {
          if (t.pos === null) return null;
          const cell = t.pos % n;
          const { name } = variant.threads[i];
          return (
            <motion.path
              key={`${name}-${cell}`}
              d={arc(
                base + cell * span + 3,
                base + (cell + 1) * span - 3,
                R_OUT + 8 + i * CLAIM_GAP,
              )}
              fill="none"
              stroke={threadColor(name).line}
              strokeWidth={4}
              strokeLinecap="round"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
            />
          );
        })}
      </AnimatePresence>

      <Hand
        label="tail"
        value={state.tail}
        angle={angle(state.tail, state.tailVersion)}
        outside
        touched={touched === 'tail'}
      />
      <Hand
        label="head"
        value={state.head}
        angle={angle(state.head, state.headVersion)}
        outside={false}
        touched={touched === 'head'}
      />
    </svg>
  );
}
