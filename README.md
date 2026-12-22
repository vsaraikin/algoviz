# algoviz

Step through an algorithm, rewind it, and break it on purpose.

Live at https://algoviz.saraikin.com.

- **Graphs**: Dijkstra, BFS, DFS, A*, Bellman-Ford, topological sort (Kahn), Kruskal with union-find. Edit the graph and watch each one work, or break on a negative edge.
- **Sorting and search**: binary search, quicksort, merge sort, heap sort, quickselect.
- **Patterns** (LeetCode): sliding window, two pointers, monotonic stack, N-Queens backtracking.
- **Dynamic programming**: edit distance, 0/1 knapsack, coin change.
- **Data structures**: LRU cache, trie, open-addressing hash map with backward-shift delete.
- **Trading systems**: a limit order book with a price-time priority matching engine.
- **Concurrency**: SPSC and MPMC (Vyukov) queues, seqlock, Treiber stack, each with broken versions.

On the concurrency pages you are the scheduler: you choose which thread does the next atomic operation. "Try every schedule" goes through all interleavings (with a limit on the number of operations) and either finds the shortest one that breaks it or reports that there is none.

## Run

```sh
npm install
npm run dev
npm run check   # lint, types, tests, build
```

## Layout

- `src/engine` has the algorithms. They are plain functions with no React: input in, list of steps out.
- `src/features` has one folder per kind of visualization.
- `src/components` has the shared layout, player and controls.
- To add an algorithm, write its page and list it in `entries.ts` of its feature folder. The menu and the routes pick it up.

Pushing to `main` runs the checks and publishes to GitHub Pages.

## What the concurrency model leaves out

Threads run one operation at a time in a single global order. A real CPU may also reorder relaxed operations, and the model does not simulate that. It also leaves out spurious failures of `compare_exchange_weak`, and it does not look for threads that wait forever. The cache counter only follows the lines that hold `head` and `tail`.
