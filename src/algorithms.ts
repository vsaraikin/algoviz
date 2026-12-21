import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export interface AlgorithmEntry {
  slug: string;
  name: string;
  group: 'Graphs' | 'Lock-free queues';
  hint: string;
  /** Keys that only this page has, next to the player's own. */
  keys: [key: string, what: string][];
  Page: LazyExoticComponent<ComponentType>;
}

/** To add an algorithm, write its page and list it here. The menu and routes follow. */
export const ALGORITHMS: AlgorithmEntry[] = [
  {
    slug: 'dijkstra',
    name: 'Dijkstra',
    group: 'Graphs',
    hint: 'Shortest path',
    keys: [
      ['V N E', 'move, add, connect'],
      ['Del', 'delete selected'],
    ],
    Page: lazy(() => import('./features/graph/DijkstraPage')),
  },
  {
    slug: 'spsc-queue',
    name: 'SPSC queue',
    group: 'Lock-free queues',
    hint: 'One to one',
    keys: [['1 – 3', 'run a thread']],
    Page: lazy(() => import('./features/queue/SpscPage')),
  },
  {
    slug: 'mpmc-queue',
    name: 'MPMC queue',
    group: 'Lock-free queues',
    hint: 'Many to many',
    keys: [['1 – 4', 'run a thread']],
    Page: lazy(() => import('./features/queue/MpmcPage')),
  },
];
