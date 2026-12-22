import { MERGE_SORT_CODE, runMergeSort, type MergeStep } from '@/engine/sort/mergeSort';
import { ArrayPage, type ArrayPageConfig } from './ArrayPage';
import { AuxRow, Levels } from './MergeRows';

const CONFIG: ArrayPageConfig<MergeStep> = {
  title: 'Merge sort',
  summary:
    'Split the array in half, sort each half, then merge the two sorted halves into an extra array and copy it back. It always takes about n log n steps, and equal values keep their order.',
  code: MERGE_SORT_CODE,
  codeLabel: 'Merge sort in Python',
  run: (values) => runMergeSort(values),
  example: [38, 27, 43, 3, 9, 82, 10, 19],
  presets: ['random', 'sorted', 'reversed', 'duplicates', 'nearly'],
  legend: [
    { tone: 'compare', name: 'the two values just compared' },
    { tone: 'faded', name: 'already copied to aux' },
    { tone: 'final', name: 'sorted' },
  ],
  legendNote: 'The shaded box is the running call’s range.',
  counters: [
    ['comparisons', 'Comparisons'],
    ['writes', 'Writes to a'],
  ],
  stage: ({ step, array, slots, scale }) => (
    <>
      {array}
      <AuxRow step={step} slots={slots} scale={scale} />
      <Levels step={step} slots={slots} />
    </>
  ),
};

export default function MergeSortPage() {
  return <ArrayPage config={CONFIG} />;
}
