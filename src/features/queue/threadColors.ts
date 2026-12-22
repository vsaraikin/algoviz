/** A thread's colour is its name: the same in the cards, the ring, the code and the timeline. */
const COLORS = {
  P1: { fill: 'var(--blue)', on: 'var(--on-blue)', line: 'var(--blue)' },
  P2: { fill: 'var(--red)', on: 'var(--on-red)', line: 'var(--red)' },
  C1: { fill: 'var(--yellow)', on: 'var(--on-yellow)', line: 'var(--yellow-line)' },
  C2: { fill: 'var(--green)', on: 'var(--on-green)', line: 'var(--green)' },
  // Seqlock: the writer and two readers. Treiber stack: two threads.
  W: { fill: 'var(--blue)', on: 'var(--on-blue)', line: 'var(--blue)' },
  R1: { fill: 'var(--yellow)', on: 'var(--on-yellow)', line: 'var(--yellow-line)' },
  R2: { fill: 'var(--green)', on: 'var(--on-green)', line: 'var(--green)' },
  T1: { fill: 'var(--blue)', on: 'var(--on-blue)', line: 'var(--blue)' },
  T2: { fill: 'var(--red)', on: 'var(--on-red)', line: 'var(--red)' },
} as const;

export const threadColor = (name: string) => COLORS[name as keyof typeof COLORS] ?? COLORS.P1;
