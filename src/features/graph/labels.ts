/** Angles are in degrees on the screen: 0 points right, 90 points down. */
export const UP = -90;
export const DOWN = 90;

export function angleBetween(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/**
 * Picks a side of a node for its label, so that it does not land on an edge.
 * Room beyond 50° does not help the reader, so past that the usual side wins.
 */
export function freeAngle(taken: number[], preferred: number): number {
  let best = preferred;
  let bestScore = -Infinity;
  for (let a = 0; a < 360; a += 15) {
    const room = Math.min(50, ...taken.map((t) => angleBetween(a, t)));
    const score = room - angleBetween(a, preferred) / 12;
    if (score > bestScore) {
      best = a;
      bestScore = score;
    }
  }
  return best;
}
