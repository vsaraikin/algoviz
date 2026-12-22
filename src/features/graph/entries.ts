import { lazy } from 'react';
import type { AlgorithmEntry } from '../../algorithms';

const EDIT_KEYS: AlgorithmEntry['keys'] = [
  ['V N E', 'move, add, connect'],
  ['Del', 'delete selected'],
];

export const ENTRIES: AlgorithmEntry[] = [
  {
    slug: 'dijkstra',
    name: 'Dijkstra',
    group: 'Graphs',
    hint: 'Shortest path',
    keys: EDIT_KEYS,
    Page: lazy(() => import('./DijkstraPage')),
  },
  {
    slug: 'bfs',
    name: 'Breadth-first search',
    group: 'Graphs',
    hint: 'Fewest edges, level by level',
    keys: EDIT_KEYS,
    Page: lazy(() => import('./BfsPage')),
  },
  {
    slug: 'dfs',
    name: 'Depth-first search',
    group: 'Graphs',
    hint: 'Go deep, find loops',
    keys: EDIT_KEYS,
    Page: lazy(() => import('./DfsPage')),
  },
  {
    slug: 'a-star',
    name: 'A*',
    group: 'Graphs',
    hint: 'Shortest path with a guess',
    keys: EDIT_KEYS,
    Page: lazy(() => import('./AStarPage')),
  },
  {
    slug: 'bellman-ford',
    name: 'Bellman-Ford',
    group: 'Graphs',
    hint: 'Negative edges and loops',
    keys: EDIT_KEYS,
    Page: lazy(() => import('./BellmanFordPage')),
  },
  {
    slug: 'topological-sort',
    name: 'Topological sort',
    group: 'Graphs',
    hint: "Kahn's algorithm",
    keys: EDIT_KEYS,
    Page: lazy(() => import('./TopoSortPage')),
  },
  {
    slug: 'kruskal',
    name: 'Kruskal',
    group: 'Graphs',
    hint: 'Minimum spanning tree',
    keys: EDIT_KEYS,
    Page: lazy(() => import('./KruskalPage')),
  },
];
