/** LeetCode 739. Daily temperatures. */
export const MONOTONIC_STACK_CODE = [
  'def daily_temperatures(temps):',
  '    answer = [0] * len(temps)',
  '    stack = []  # days still waiting, coldest on top',
  '    for i, t in enumerate(temps):',
  '        while stack and temps[stack[-1]] < t:',
  '            j = stack.pop()',
  '            answer[j] = i - j',
  '        stack.append(i)',
  '    return answer',
] as const;

export type StackKind = 'init' | 'pop' | 'push' | 'done';

export interface StackStep {
  kind: StackKind;
  lines: number[];
  note: string;
  /** The day being looked at, or -1 outside the loop. */
  i: number;
  /** Indices, bottom first. */
  stack: number[];
  /** null while a day has no answer yet. */
  answer: (number | null)[];
  /** The day that got its answer on this step. */
  popped: number | null;
}

const deg = (t: number) => `${t}°`;

export function runMonotonicStack(temps: number[]): StackStep[] {
  const steps: StackStep[] = [];
  const answer: (number | null)[] = temps.map(() => null);
  const stack: number[] = [];
  let i = -1;

  const record = (kind: StackKind, lines: number[], note: string, popped: number | null = null) =>
    steps.push({ kind, lines, note, i, stack: [...stack], answer: [...answer], popped });

  record(
    'init',
    [1, 2],
    temps.length === 0
      ? 'There are no days, so there is nothing to answer.'
      : 'The stack holds days that are still waiting for a warmer day. Each answer is filled in when its day leaves the stack.',
  );

  temps.forEach((t, day) => {
    i = day;
    let pops = 0;
    while (stack.length > 0 && temps[stack[stack.length - 1]] < t) {
      const j = stack.pop()!;
      answer[j] = i - j;
      pops++;
      record(
        'pop',
        [3, 4, 5, 6],
        `Day ${i} (${deg(t)}) is warmer than day ${j} (${deg(temps[j])}) on top of the stack. Day ${j} waited ${i - j} day${i - j === 1 ? '' : 's'}: answer[${j}] = ${i} − ${j} = ${i - j}.`,
        j,
      );
    }
    const top = stack[stack.length - 1];
    let note: string;
    if (top === undefined)
      note =
        pops > 0
          ? `The stack is empty now, so day ${i} waits alone. Push ${i}.`
          : `The stack is empty, so day ${i} just starts waiting. Push ${i}.`;
    else
      note = `Day ${i} (${deg(t)}) is not warmer than day ${top} (${deg(temps[top])}) on top, so it waits too. Push ${i}. The stack stays coldest on top.`;
    stack.push(i);
    record('push', [3, 4, 7], note);
  });

  i = -1;
  // They keep the 0 the list started with.
  for (const j of stack) answer[j] = 0;
  record(
    'done',
    [8],
    temps.length === 0
      ? 'Done: the answer is an empty list.'
      : stack.length === 0
        ? 'Done: every day found a warmer one.'
        : `Done. ${stack.length === 1 ? `Day ${stack[0]} never sees` : `Days ${stack.join(', ')} never see`} a warmer day, so ${stack.length === 1 ? 'its answer stays' : 'their answers stay'} 0.`,
  );
  return steps;
}

/** For each day, walk forward to the first warmer one. */
export function dailyTemperaturesBrute(temps: number[]): number[] {
  return temps.map((t, i) => {
    for (let j = i + 1; j < temps.length; j++) if (temps[j] > t) return j - i;
    return 0;
  });
}
