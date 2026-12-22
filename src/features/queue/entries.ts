import { lazy } from 'react';
import type { AlgorithmEntry } from '../../algorithms';

export const ENTRIES: AlgorithmEntry[] = [
  {
    slug: 'spsc-queue',
    name: 'SPSC queue',
    group: 'Concurrency',
    hint: 'One to one',
    keys: [['1 – 3', 'run a thread']],
    Page: lazy(() => import('./SpscPage')),
  },
  {
    slug: 'mpmc-queue',
    name: 'MPMC queue',
    group: 'Concurrency',
    hint: 'Many to many',
    keys: [['1 – 4', 'run a thread']],
    Page: lazy(() => import('./MpmcPage')),
  },
];
