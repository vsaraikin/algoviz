import { lazy } from 'react';
import type { AlgorithmEntry } from '../../algorithms';

const RANDOM: [string, string] = ['R', 'random input'];

export const ENTRIES: AlgorithmEntry[] = [
  {
    slug: 'edit-distance',
    name: 'Edit distance',
    group: 'Dynamic programming',
    hint: 'LeetCode 72',
    keys: [RANDOM],
    Page: lazy(() => import('./EditDistancePage')),
  },
  {
    slug: 'knapsack',
    name: '0/1 knapsack',
    group: 'Dynamic programming',
    hint: 'Take it or leave it',
    keys: [RANDOM],
    Page: lazy(() => import('./KnapsackPage')),
  },
  {
    slug: 'coin-change',
    name: 'Coin change',
    group: 'Dynamic programming',
    hint: 'LeetCode 322',
    keys: [RANDOM],
    Page: lazy(() => import('./CoinChangePage')),
  },
];
