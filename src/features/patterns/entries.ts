import { lazy } from 'react';
import type { AlgorithmEntry } from '../../algorithms';

const RANDOM: [string, string] = ['R', 'random input'];

export const ENTRIES: AlgorithmEntry[] = [
  {
    slug: 'sliding-window',
    name: 'Sliding window',
    group: 'Patterns',
    hint: 'LeetCode 3',
    keys: [RANDOM],
    Page: lazy(() => import('./SlidingWindowPage')),
  },
  {
    slug: 'two-pointers',
    name: 'Two pointers',
    group: 'Patterns',
    hint: 'LeetCode 11',
    keys: [RANDOM],
    Page: lazy(() => import('./TwoPointersPage')),
  },
  {
    slug: 'monotonic-stack',
    name: 'Monotonic stack',
    group: 'Patterns',
    hint: 'LeetCode 739',
    keys: [RANDOM],
    Page: lazy(() => import('./MonotonicStackPage')),
  },
  {
    slug: 'n-queens',
    name: 'N-Queens',
    group: 'Patterns',
    hint: 'Backtracking, LeetCode 51',
    keys: [['S A', 'next, previous solution']],
    Page: lazy(() => import('./NQueensPage')),
  },
];
