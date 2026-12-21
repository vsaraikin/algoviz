---
version: 1
slug: "src-components-workbench-tsx"
primary_target: "src/components/Workbench.tsx"
related_targets: ["src/features/queue/QueuePage.tsx","src/features/graph/DijkstraPage.tsx"]
---

Scope: the workbench screen shared by every algorithm. Mode: Operate.
Audience and job: a developer stepping through an algorithm to understand why it is correct.
Constraints: standard controls, WCAG 2.2 AA, desktop first, phone usable. The user approved the plan and asked to build without a separate direction round, so the direction was chosen by the builder.

## Direction contract
THESIS: colour is a name. A thread has one colour in the ring, the code, the cards and the timeline, and an item keeps its producer's colour. Refuses the category default of a floating toolbar over a grey graph.
OWN-WORLD: Oliver Byrne's 1847 coloured Euclid: flat blue, red, yellow and ink on a cool white board, saturated blue rail, one workhorse sans, mono only for code.
STORY: the visitor presses a thread or Play, reads one sentence about what happened, rewinds, breaks the queue on purpose, and sees why the correct version holds.
FIRST VIEWPORT: blue rail left, title and version switch on top, picture in the centre, one-sentence note top right with code under it, timeline and Play along the bottom.
FORM: candidate 4, coloured geometric proof. seed:b4539087a9a7ec11. Signature: per-thread lanes that are both the history and the scrubber.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
