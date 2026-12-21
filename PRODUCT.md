# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Vite, React, TypeScript (strict), Tailwind, shadcn-style components sourced from 21st.dev, SVG rendering, Motion, Zustand. Approved by the user in the project plan. Local only for now: no remote repository, no deploy.

## Users
Developers who read about an algorithm or a lock-free queue and want to see why it works. They sit at a laptop with a book, a blog post or source code open next to the app. (Inferred from the user's request: "to figure out what this is and how it works".)

## Product Purpose
An interactive visualizer for algorithms and concurrent data structures. Dijkstra is the default. SPSC and MPMC queues are first-class. Success: a person who did not understand why the thing is correct can explain it after stepping through it and breaking it.

## Positioning
For concurrent queues the user is the scheduler: they decide which thread performs the next atomic operation, so every interleaving, including the broken ones, can be reached by hand and replayed.

## Operating Context
Step-by-step exploration, rewinding, comparing a correct version with a deliberately broken one, reading the matching line of code. Used mostly with the keyboard on desktop, sometimes on a phone.

## Capabilities and Constraints
- Every run is a list of immutable steps, so it can be rewound to any point.
- Dijkstra: editable graph, presets, undo/redo, graph in the URL, negative edge demo.
- SPSC: ring buffer with head/tail, two atomics, no CAS.
- MPMC: bounded queue with per-cell sequence numbers (Dmitry Vyukov's design), CAS failures visible.
- Code shown for queues is C++ with memory orders.
- The queue model is sequentially consistent: it interleaves operations, it does not simulate hardware reordering. The interface must say so and never claim otherwise.
- Interface language: English (assumed, not confirmed by the user).

## Evidence on Hand
No users, benchmarks or testimonials exist. None may be invented.

## Product Principles
1. Show state, then explain it in one plain sentence.
2. Anything that can be stepped can be rewound.
3. Breaking the algorithm teaches more than watching it succeed.
4. Never show something the real algorithm does not do.

## Accessibility & Inclusion
Full keyboard operation, reduced-motion support, state never carried by colour alone. (Working standard: WCAG 2.2 AA.)
