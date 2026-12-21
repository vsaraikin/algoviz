---
name: algoviz
colors:
  stage: "#ffffff"
  panel: "#eff2f8"
  ink: "#12182b"
  muted: "#505a75"
  line: "#ccd3e2"
  blue: "#1c45c4"
  red: "#d13a25"
  yellow: "#f7be16"
  yellow-line: "#946800"
  green: "#0b7a5b"
typography:
  ui: Onest Variable
  code: JetBrains Mono Variable
---

# Design

The source of the tokens, for both themes, is `src/index.css`.

## The idea

Colour is a name. The model is Oliver Byrne's 1847 Euclid, where a line is "the red one" and not "AB". A thread has one colour on its card, in the ring, in the code, in the note and on the timeline. An item keeps the colour of the producer that pushed it.

## Rules

- **A colour means one thing on a page.** Queues: P1 blue, P2 red, C1 yellow, C2 green. Dijkstra: yellow is in the heap, red is being processed or on the route, blue is finished. Highlights and the playhead are ink, never a thread's colour.
- **Colour never works alone.** Items carry their producer's name, operations have their own shapes, node states have their own rings.
- **Hatching means a broken rule.** Nothing else is hatched.
- **Yellow is for fills.** Thin lines and marks use `yellow-line`, because yellow on white can't be seen.
- **The rail is the only large coloured area.** The rest is white, the cool panel and ink.
- **One sentence per step.** It says what happened and why it matters, and it must be true in the broken versions too.

## Layout

Menu on the left, picture in the middle, the note at the top right with code under it, player at the bottom. On a phone the note and the player stay on screen while the page scrolls between them. Every algorithm uses `Workbench` and `Transport`.

## Components

Controls are in `src/components/ui`: button, segmented control, slider, tooltip and rolling number. They are adapted from shadcn/ui and motion-primitives (both MIT) and built on Radix.

## Motion

150 to 250 ms, and only when something changed. Head and tail move on a spring. With reduced motion everything jumps to its place.
