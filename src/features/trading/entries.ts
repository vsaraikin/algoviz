import { lazy } from 'react';
import type { AlgorithmEntry } from '../../algorithms';

export const ENTRIES: AlgorithmEntry[] = [
  {
    slug: 'order-book',
    name: 'Order book',
    group: 'Trading systems',
    hint: 'Price-time matching',
    keys: [],
    Page: lazy(() => import('./OrderBookPage')),
  },
];
