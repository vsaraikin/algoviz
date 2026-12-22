/** LeetCode 3. Longest substring without repeating characters. */
export const SLIDING_WINDOW_CODE = [
  'def length_of_longest_substring(s):',
  '    last = {}  # char -> index where it was seen last',
  '    left = best = 0',
  '    for right, ch in enumerate(s):',
  '        if ch in last and last[ch] >= left:',
  '            left = last[ch] + 1',
  '        last[ch] = right',
  '        best = max(best, right - left + 1)',
  '    return best',
] as const;

export type WindowKind = 'init' | 'add' | 'stale' | 'repeat' | 'record' | 'done';

export interface WindowStep {
  kind: WindowKind;
  lines: number[];
  note: string;
  /** The window is s[left..right]. Before the loop starts, right is -1. */
  left: number;
  right: number;
  /** The `last` map, in the order the characters were first seen. */
  last: [ch: string, index: number][];
  best: number;
  /** The first window that reached `best`. */
  bestRange: [number, number] | null;
  /** The earlier copy of s[right] that made left move. */
  repeat: number | null;
  /** An earlier copy of s[right] that is outside the window, so it does not count. */
  ignored: number | null;
  /** best grew on this step. */
  improved: boolean;
}

const q = (ch: string) => `'${ch}'`;

export function runSlidingWindow(s: string): WindowStep[] {
  const chars = [...s];
  const steps: WindowStep[] = [];
  const last = new Map<string, number>();
  let left = 0;
  let right = -1;
  let best = 0;
  let bestRange: [number, number] | null = null;
  // Another window as long as the best one, found later. Only the wording of the end depends on it.
  let tie = false;

  const record = (
    kind: WindowKind,
    lines: number[],
    note: string,
    extra: Partial<Pick<WindowStep, 'repeat' | 'ignored' | 'improved'>> = {},
  ) =>
    steps.push({
      kind,
      lines,
      note,
      left,
      right,
      last: [...last],
      best,
      bestRange,
      repeat: extra.repeat ?? null,
      ignored: extra.ignored ?? null,
      improved: extra.improved ?? false,
    });

  record(
    'init',
    [1, 2],
    chars.length === 0
      ? 'The string is empty, so the loop has nothing to do.'
      : 'The window starts empty. last will remember the index where each character was seen most recently.',
  );

  const grow = () => {
    const len = right - left + 1;
    const improved = len > best;
    if (improved) {
      best = len;
      bestRange = [left, right];
    } else if (len === best) tie = true;
    const window = q(chars.slice(left, right + 1).join(''));
    return {
      improved,
      text: `${window}, length ${len}${improved ? '. That is the best so far.' : `. The best is still ${best}.`}`,
    };
  };

  chars.forEach((ch, i) => {
    right = i;
    const seen = last.get(ch);
    if (seen !== undefined && seen >= left) {
      left = seen + 1;
      record(
        'repeat',
        [3, 4, 5],
        `${q(ch)} at ${i} is already in the window, at ${seen}. Move left to ${left}, just past the old copy, so the window has no repeats again.`,
        { repeat: seen },
      );
      last.set(ch, i);
      const { improved, text } = grow();
      record('record', [6, 7], `Remember ${q(ch)} at ${i}. The window is now ${text}`, {
        improved,
        repeat: seen,
      });
      return;
    }
    last.set(ch, i);
    const { improved, text } = grow();
    if (seen !== undefined)
      record(
        'stale',
        [3, 4, 6, 7],
        `${q(ch)} was seen at ${seen}, but the window starts at ${left}, so that copy doesn't count. The window grows to ${text}`,
        { ignored: seen, improved },
      );
    else
      record('add', [3, 4, 6, 7], `${q(ch)} is new, so the window grows to ${text}`, { improved });
  });

  right = chars.length - 1;
  const answer = bestRange ? q(chars.slice(bestRange[0], bestRange[1] + 1).join('')) : '';
  record(
    'done',
    [8],
    best === 0
      ? 'Done: the answer is 0, because an empty string has no characters.'
      : tie
        ? `Done: the answer is ${best}. ${answer} is the first window that long; another one ties with it.`
        : `Done: the answer is ${best}, from ${answer}.`,
  );
  return steps;
}

/** The answer, the slow and obvious way: try every start and grow until a repeat. */
export function longestUniqueBrute(s: string): number {
  const chars = [...s];
  let best = 0;
  for (let i = 0; i < chars.length; i++) {
    const seen = new Set<string>();
    for (let j = i; j < chars.length && !seen.has(chars[j]); j++) {
      seen.add(chars[j]);
      best = Math.max(best, j - i + 1);
    }
  }
  return best;
}
