import { motion, useReducedMotion, useSpring, useTransform, type MotionValue } from 'motion/react';
import { useEffect } from 'react';

const SPRING = { stiffness: 280, damping: 30, mass: 0.3 };
const DIGITS = Array.from({ length: 10 }, (_, i) => i);

function Glyph({ mv, digit }: { mv: MotionValue<number>; digit: number }) {
  const y = useTransform(mv, (latest) => {
    const offset = (10 + digit - (latest % 10)) % 10;
    return `${(offset > 5 ? offset - 10 : offset) * 100}%`;
  });
  return (
    <motion.span style={{ y }} className="absolute inset-0 text-center">
      {digit}
    </motion.span>
  );
}

function Digit({ value, place }: { value: number; place: number }) {
  const target = Math.floor(value / place);
  const mv = useSpring(target, SPRING);
  useEffect(() => mv.set(target), [mv, target]);
  return (
    <span className="relative inline-block w-[1ch] overflow-hidden">
      <span className="invisible">0</span>
      {DIGITS.map((d) => (
        <Glyph key={d} mv={mv} digit={d} />
      ))}
    </span>
  );
}

/** Rolling digits for whole numbers from 0 up, after motion-primitives' SlidingNumber. */
export function SlidingNumber({ value }: { value: number }) {
  const reduced = useReducedMotion();
  if (reduced) return <span className="tabular-nums">{value}</span>;
  const digits = String(value).length;
  return (
    <span className="tabular-nums">
      <span className="sr-only">{value}</span>
      <span aria-hidden className="inline-flex">
        {Array.from({ length: digits }, (_, i) => digits - 1 - i).map((p) => (
          <Digit key={p} value={value} place={10 ** p} />
        ))}
      </span>
    </span>
  );
}
