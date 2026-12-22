import { lazy } from 'react';
import type { AlgorithmEntry } from '../../algorithms';

const KEYS: AlgorithmEntry['keys'] = [
  ['R', 'new random array'],
  ['S', 'shuffle'],
];

export const ENTRIES: AlgorithmEntry[] = [
  {
    slug: 'binary-search',
    name: 'Binary search',
    group: 'Sorting and search',
    hint: 'Lower bound',
    keys: [['R', 'new random array']],
    Page: lazy(() => import('./BinarySearchPage')),
  },
  {
    slug: 'quicksort',
    name: 'Quicksort',
    group: 'Sorting and search',
    hint: 'Lomuto partition',
    keys: KEYS,
    Page: lazy(() => import('./QuicksortPage')),
  },
  {
    slug: 'merge-sort',
    name: 'Merge sort',
    group: 'Sorting and search',
    hint: 'Top-down',
    keys: KEYS,
    Page: lazy(() => import('./MergeSortPage')),
  },
  {
    slug: 'heap-sort',
    name: 'Heap sort',
    group: 'Sorting and search',
    hint: 'Array as a tree',
    keys: KEYS,
    Page: lazy(() => import('./HeapSortPage')),
  },
  {
    slug: 'quickselect',
    name: 'Quickselect',
    group: 'Sorting and search',
    hint: 'K-th largest',
    keys: KEYS,
    Page: lazy(() => import('./QuickselectPage')),
  },
];
