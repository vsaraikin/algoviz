import { QUICKSORT_CODE, runQuicksort, type QuicksortStep } from '@/engine/sort/quicksort';
import { ArrayPage, type ArrayPageConfig } from './ArrayPage';
import { CallStack } from './CallStack';

const CONFIG: ArrayPageConfig<QuicksortStep> = {
  title: 'Quicksort',
  summary:
    'Pick a pivot, move everything not bigger than it to its left, and the pivot is in its final place. Then sort the two sides the same way. This is Lomuto’s partition, with the last value as the pivot.',
  code: QUICKSORT_CODE,
  codeLabel: 'Quicksort in Python',
  run: (values) => runQuicksort(values),
  example: [6, 3, 9, 1, 8, 2, 7, 4, 10, 5],
  presets: ['random', 'sorted', 'reversed', 'duplicates', 'nearly'],
  legend: [
    { tone: 'pivot', name: 'pivot' },
    { tone: 'compare', name: 'a[j], compared with the pivot' },
    { tone: 'final', name: 'in its final place' },
  ],
  legendNote: 'The shaded box is the range being partitioned.',
  counters: [
    ['comparisons', 'Comparisons'],
    ['swaps', 'Swaps'],
  ],
  stage: ({ step, array, slots }) => (
    <>
      {array}
      <CallStack stack={step.stack} slots={slots} />
    </>
  ),
};

export default function QuicksortPage() {
  return <ArrayPage config={CONFIG} />;
}
