import { BINARY_SEARCH_CODE, runBinarySearch, type SearchStep } from '@/engine/sort/binarySearch';
import { MAX_VALUE, MIN_VALUE } from '@/engine/sort/input';
import { num } from '@/engine/sort/types';
import { ArrayPage, type ArrayPageConfig } from './ArrayPage';

const CONFIG: ArrayPageConfig<SearchStep> = {
  title: 'Binary search',
  summary:
    'Look for a value in a sorted array by checking the middle and throwing away the half it cannot be in. This version returns the first index whose value is at least the target, so it also says where a missing value would go.',
  code: BINARY_SEARCH_CODE,
  codeLabel: 'Lower bound in Python',
  run: runBinarySearch,
  example: [2, 3, 5, 6, 6, 6, 8, 10, 13, 15, 18, 21],
  presets: ['random', 'duplicates'],
  sortInput: true,
  endSlot: true,
  extra: {
    key: 't',
    label: 'Target',
    example: 6,
    min: () => MIN_VALUE,
    max: () => MAX_VALUE,
    fresh: (values) => values[Math.floor(values.length * 0.6)],
    hint: () => 'Try a value that is not in the array too.',
  },
  targetLine: (t) => `target ${num(t)}`,
  legend: [
    { tone: 'compare', name: 'a[mid], compared with the target' },
    { tone: 'faded', name: 'thrown away' },
    { tone: 'final', name: 'the answer' },
  ],
  legendNote: 'The shaded box is lo..hi, where the answer can still be.',
  counters: [['comparisons', 'Comparisons']],
};

export default function BinarySearchPage() {
  return <ArrayPage config={CONFIG} />;
}
