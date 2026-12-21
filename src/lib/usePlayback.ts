import { useCallback, useEffect, useRef, useState } from 'react';

export const SPEEDS = [0.5, 1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];
const BASE_MS = 1100;

/**
 * Presses "next" on a timer. `advance` moves one step and returns false when
 * there is nowhere left to go, which stops playback. `byTimer` is false for the
 * first step, the one that answers the Play button.
 */
export function usePlayback(advance: (byTimer: boolean) => boolean) {
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>(1);
  const latest = useRef(advance);
  useEffect(() => {
    latest.current = advance;
  });

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      if (!latest.current(true)) setPlaying(false);
    }, BASE_MS / speed);
    return () => window.clearInterval(id);
  }, [playing, speed]);

  const pause = useCallback(() => setPlaying(false), []);
  const play = useCallback(() => {
    // Move at once, so the button answers before the first tick.
    if (latest.current(false)) setPlaying(true);
  }, []);
  /** Starts the timer without moving, for a run that was just rewound. */
  const replay = useCallback(() => setPlaying(true), []);
  return { playing, speed, setSpeed, play, replay, pause };
}

export type Playback = ReturnType<typeof usePlayback>;
