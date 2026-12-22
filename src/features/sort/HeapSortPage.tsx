import { HEAP_SORT_CODE, runHeapSort, type HeapStep } from '@/engine/sort/heapSort';
import { cn } from '@/lib/utils';
import { ArrayPage, type ArrayPageConfig } from './ArrayPage';
import { HeapTree } from './HeapTree';

const LEGEND: ArrayPageConfig<HeapStep>['legend'] = [
  { tone: 'pivot', name: 'being sifted down' },
  { tone: 'compare', name: 'its children, compared' },
  { tone: 'final', name: 'in its final place' },
];
const NAMES = Object.fromEntries(LEGEND.map((l) => [l.tone, l.name]));

const CONFIG: ArrayPageConfig<HeapStep> = {
  title: 'Heap sort',
  summary:
    'Turn the array into a max-heap, a tree stored in the array where each parent is at least as big as its children. Then move the root, the biggest value, to the end, and repair the heap. No extra array is needed.',
  code: HEAP_SORT_CODE,
  codeLabel: 'Heap sort in Python',
  run: (values) => runHeapSort(values),
  example: [4, 10, 3, 5, 1, 8, 2, 9, 7, 6],
  presets: ['random', 'sorted', 'reversed', 'duplicates', 'nearly'],
  legend: LEGEND,
  legendNote: 'The tree and the bars are the same values: a[i] has children a[2i+1] and a[2i+2].',
  counters: [
    ['comparisons', 'Comparisons'],
    ['swaps', 'Swaps'],
  ],
  stage: ({ step, array }) => (
    <div className="@container">
      <div
        className={cn(
          'grid gap-6',
          step.bars.length <= 16 && '@2xl:grid-cols-2 @2xl:items-center @2xl:gap-8',
        )}
      >
        {array}
        <HeapTree step={step} names={NAMES} />
      </div>
    </div>
  ),
};

export default function HeapSortPage() {
  return <ArrayPage config={CONFIG} />;
}
