# algoviz

Step through an algorithm, rewind it, and break it on purpose.

- **Dijkstra**: edit the graph, see the heap and the distances, add a negative edge and watch the answer go wrong.
- **SPSC queue**: a ring buffer with one producer and one consumer, and what happens with two producers.
- **MPMC queue**: Dmitry Vyukov's bounded queue, plus versions without CAS, without cell numbers, and with an ABA bug.

In the queues you are the scheduler: you choose which thread does the next atomic operation. "Try every schedule" goes through all interleavings (with a limit on the number of operations) and either finds the shortest one that breaks the queue or reports that there is none.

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
- `src/algorithms.ts` is the menu. To add an algorithm, write its page and list it there.

## What the queue model leaves out

Threads run one operation at a time in a single global order. A real CPU may also reorder relaxed operations, and the model does not simulate that. It also leaves out spurious failures of `compare_exchange_weak`, and it does not look for threads that wait forever. The cache counter only follows the lines that hold `head` and `tail`.
