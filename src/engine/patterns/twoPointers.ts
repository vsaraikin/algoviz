/** LeetCode 11. Container with most water. */
export const TWO_POINTERS_CODE = [
  'def max_area(height):',
  '    left, right = 0, len(height) - 1',
  '    best = 0',
  '    while left < right:',
  '        area = (right - left) * min(height[left], height[right])',
  '        best = max(best, area)',
  '        if height[left] < height[right]:',
  '            left += 1',
  '        else:',
  '            right -= 1',
  '    return best',
] as const;

export type ContainerKind = 'init' | 'measure' | 'move' | 'done';

export interface ContainerStep {
  kind: ContainerKind;
  lines: number[];
  note: string;
  left: number;
  right: number;
  /** The container measured on this step, or null. */
  area: number | null;
  best: number;
  /** The pair of bars that holds `best`. */
  bestPair: [number, number] | null;
  /** The bar that is dropped on a move step. */
  moving: number | null;
}

export function runTwoPointers(height: number[]): ContainerStep[] {
  const steps: ContainerStep[] = [];
  let left = 0;
  let right = height.length - 1;
  let best = 0;
  let bestPair: [number, number] | null = null;

  const record = (
    kind: ContainerKind,
    lines: number[],
    note: string,
    extra: Partial<Pick<ContainerStep, 'area' | 'moving'>> = {},
  ) =>
    steps.push({
      kind,
      lines,
      note,
      left,
      right,
      area: extra.area ?? null,
      best,
      bestPair,
      moving: extra.moving ?? null,
    });

  record(
    'init',
    [1, 2],
    height.length < 2
      ? `With ${height.length === 0 ? 'no bars' : 'one bar'} there is no container to measure.`
      : `Start with the widest container: the first bar and the last one. Every other container is narrower.`,
  );

  while (left < right) {
    const h = Math.min(height[left], height[right]);
    const width = right - left;
    const area = width * h;
    const improved = area > best;
    if (improved) {
      best = area;
      bestPair = [left, right];
    }
    record(
      'measure',
      [3, 4, 5],
      `Width ${width} times the lower bar, ${h}, holds ${area}. ${
        improved ? 'That is the best so far.' : `The best is still ${best}.`
      }`,
      { area },
    );

    const a = height[left];
    const b = height[right];
    // Why the lower bar can go: a narrower container that keeps it is at most h high
    // and less wide, so it holds less than this one. With h = 0 it holds nothing at all.
    const why = (side: string) =>
      width === 1
        ? ''
        : h === 0
          ? ` A bar of height 0 holds nothing with any partner.`
          : ` Any narrower container that keeps the ${side} is at most ${h} high and less wide, so it holds less than ${area}.`;
    if (a < b) {
      record(
        'move',
        [6, 7],
        `The left bar (${a}) is lower.${why('left bar')} Drop it: left moves to ${left + 1}${width === 1 ? ' and meets right' : ''}.`,
        { area, moving: left },
      );
      left += 1;
    } else {
      record(
        'move',
        [6, 8, 9],
        a === b
          ? `Both bars are ${a}.${why('either bar')} The code drops the right one: right moves to ${right - 1}${width === 1 ? ' and meets left' : ''}.`
          : `The right bar (${b}) is lower.${why('right bar')} Drop it: right moves to ${right - 1}${width === 1 ? ' and meets left' : ''}.`,
        { area, moving: right },
      );
      right -= 1;
    }
  }

  record(
    'done',
    [10],
    bestPair === null
      ? height.length < 2
        ? 'Done: the answer is 0.'
        : 'Done: the answer is 0, because no pair of bars holds any water.'
      : `Done: the most water is ${best}, between bars ${bestPair[0]} and ${bestPair[1]}.`,
  );
  return steps;
}

/** Every pair, the slow way. */
export function maxAreaBrute(height: number[]): number {
  let best = 0;
  for (let i = 0; i < height.length; i++)
    for (let j = i + 1; j < height.length; j++)
      best = Math.max(best, (j - i) * Math.min(height[i], height[j]));
  return best;
}
