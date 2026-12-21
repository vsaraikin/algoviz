import { describe, expect, it } from 'vitest';
import { angleBetween, DOWN, freeAngle, UP } from './labels';

describe('freeAngle', () => {
  it('keeps the usual side when nothing is in the way', () => {
    expect(angleBetween(freeAngle([], UP), UP)).toBe(0);
    expect(angleBetween(freeAngle([0, 180], DOWN), DOWN)).toBe(0);
  });
  it('moves away from an edge on the usual side', () => {
    const edges = [UP, 0, 180];
    const a = freeAngle(edges, UP);
    expect(Math.min(...edges.map((e) => angleBetween(a, e)))).toBeGreaterThanOrEqual(45);
  });
});
