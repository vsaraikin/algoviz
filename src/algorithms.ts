import type { ComponentType, LazyExoticComponent } from 'react';

/** Menu groups, in the order the menu shows them. */
export const GROUPS = [
  'Graphs',
  'Sorting and search',
  'Patterns',
  'Dynamic programming',
  'Data structures',
  'Trading systems',
  'Concurrency',
] as const;
export type Group = (typeof GROUPS)[number];

export interface AlgorithmEntry {
  slug: string;
  name: string;
  group: Group;
  hint: string;
  /** Keys that only this page has, next to the player's own. */
  keys: [key: string, what: string][];
  Page: LazyExoticComponent<ComponentType>;
}

/**
 * To add an algorithm, write its page and list it in `entries.ts` of its feature
 * folder. The menu and the routes pick it up from there.
 */
const modules = import.meta.glob<{ ENTRIES: AlgorithmEntry[] }>('./features/*/entries.ts', {
  eager: true,
});

export const ALGORITHMS: AlgorithmEntry[] = Object.keys(modules)
  .sort()
  .flatMap((path) => modules[path].ENTRIES)
  .sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group));
