import { QUICKSELECT_CODE, runQuickselect, type SelectStep } from '@/engine/sort/quickselect';
import { ArrayPage, type ArrayPageConfig } from './ArrayPage';

const CONFIG: ArrayPageConfig<SelectStep> = {
  title: 'Quickselect: k-th largest',
  summary:
    'Find the k-th largest value (LeetCode 215) without sorting everything. Partition as quicksort does, then keep only the side that holds index n − k. On average that is linear time.',
  code: QUICKSELECT_CODE,
  codeLabel: 'Quickselect in Python',
  run: runQuickselect,
  example: [3, 2, 3, 1, 2, 4, 5, 5, 6],
  presets: ['random', 'sorted', 'reversed', 'duplicates', 'nearly'],
  extra: {
    key: 'k',
    label: 'k',
    example: 4,
    min: () => 1,
    max: (n) => Math.max(1, n),
    hint: (n) => `k = 1 is the largest, k = ${n} the smallest.`,
  },
  legend: [
    { tone: 'pivot', name: 'pivot' },
    { tone: 'compare', name: 'a[j], compared with the pivot' },
    { tone: 'faded', name: 'dropped, never looked at again' },
    { tone: 'final', name: 'the answer' },
  ],
  legendNote: 'The shaded box is the side that is kept.',
  counters: [
    ['comparisons', 'Comparisons'],
    ['swaps', 'Swaps'],
  ],
};

export default function QuickselectPage() {
  return <ArrayPage config={CONFIG} />;
}
