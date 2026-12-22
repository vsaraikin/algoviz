import { lazy } from 'react';
import type { AlgorithmEntry } from '../../algorithms';

export const ENTRIES: AlgorithmEntry[] = [
  {
    slug: 'lru-cache',
    name: 'LRU cache',
    group: 'Data structures',
    hint: 'LeetCode 146',
    keys: [],
    Page: lazy(() => import('./LruPage')),
  },
  {
    slug: 'trie',
    name: 'Trie',
    group: 'Data structures',
    hint: 'LeetCode 208',
    keys: [],
    Page: lazy(() => import('./TriePage')),
  },
  {
    slug: 'hash-map',
    name: 'Flat hash map',
    group: 'Data structures',
    hint: 'Open addressing',
    keys: [],
    Page: lazy(() => import('./HashMapPage')),
  },
];
