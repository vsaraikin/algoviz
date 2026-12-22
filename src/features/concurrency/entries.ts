import { lazy } from 'react';
import type { AlgorithmEntry } from '../../algorithms';

export const ENTRIES: AlgorithmEntry[] = [
  {
    slug: 'seqlock',
    name: 'Seqlock',
    group: 'Concurrency',
    hint: 'One writer, readers retry',
    keys: [['1 – 3', 'run a thread']],
    Page: lazy(() => import('./SeqlockPage')),
  },
  {
    slug: 'treiber-stack',
    name: 'Treiber stack',
    group: 'Concurrency',
    hint: 'Lock-free stack, ABA',
    keys: [['1 – 2', 'run a thread']],
    Page: lazy(() => import('./TreiberPage')),
  },
];
