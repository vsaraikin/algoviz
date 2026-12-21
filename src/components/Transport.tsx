import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useHotkeys } from '@/lib/useHotkeys';
import { SPEEDS, type Playback } from '@/lib/usePlayback';
import { Button } from './ui/button';
import { Segmented } from './ui/segmented';
import { Slider } from './ui/slider';
import { SlidingNumber } from './ui/sliding-number';
import { Tip } from './ui/tooltip';

interface Props {
  index: number;
  length: number;
  canNext: boolean;
  playback: Playback;
  onNext: () => void;
  onSeek: (index: number) => void;
  /** Extra controls on the right. */
  children?: ReactNode;
  /** Drawn above the buttons in place of the plain slider. Hidden on phones to save height. */
  timeline?: ReactNode;
}

/** The player. Every algorithm uses this one, whatever its steps look like. */
export function Transport({
  index,
  length,
  canNext,
  playback,
  onNext,
  onSeek,
  children,
  timeline,
}: Props) {
  const { playing, speed, setSpeed, play, replay, pause } = playback;
  const last = length - 1;

  const seek = (i: number) => {
    pause();
    onSeek(Math.min(last, Math.max(0, i)));
  };
  const next = () => {
    pause();
    if (canNext) onNext();
  };
  // At the end there is nothing left to play, so the button starts over instead.
  const replaying = !playing && !canNext && last > 0;
  const toggle = () => {
    if (playing) pause();
    else if (replaying) {
      onSeek(0);
      replay();
    } else play();
  };
  const action = playing ? 'Pause' : replaying ? 'Replay' : 'Play';
  const faster = (by: number) => {
    const at = SPEEDS.indexOf(speed) + by;
    if (SPEEDS[at]) setSpeed(SPEEDS[at]);
  };

  useHotkeys({
    ' ': toggle,
    ArrowRight: next,
    ArrowLeft: () => seek(index - 1),
    Home: () => seek(0),
    End: () => seek(last),
    '+': () => faster(1),
    '=': () => faster(1),
    '-': () => faster(-1),
  });

  return (
    <section
      aria-label="Playback"
      className="sticky bottom-0 z-20 border-t border-line bg-panel px-4 py-2.5 lg:static lg:px-6 lg:py-3"
    >
      {timeline ? (
        <div className="hidden sm:block">{timeline}</div>
      ) : (
        <Slider
          aria-label="Step"
          min={0}
          max={Math.max(1, last)}
          value={[index]}
          disabled={last < 1}
          onValueChange={([v]) => seek(v)}
        />
      )}
      <div className="mt-2 flex items-center gap-x-3 sm:gap-x-5">
        <div className="flex items-center gap-1 sm:gap-1.5">
          <Tip label="First step" keys="Home">
            <Button
              variant="ghost"
              size="icon"
              className="hidden sm:inline-flex"
              aria-label="First step"
              disabled={index === 0}
              onClick={() => seek(0)}
            >
              <ChevronFirst />
            </Button>
          </Tip>
          <Tip label="Step back" keys="←">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Step back"
              disabled={index === 0}
              onClick={() => seek(index - 1)}
            >
              <ChevronLeft />
            </Button>
          </Tip>
          <Tip label={action} keys="Space">
            <Button
              variant="primary"
              className="w-24"
              disabled={last < 1 && !canNext}
              onClick={toggle}
            >
              {playing ? <Pause /> : replaying ? <RotateCcw /> : <Play />}
              {action}
            </Button>
          </Tip>
          <Tip label="Step forward" keys="→">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Step forward"
              disabled={!canNext}
              onClick={next}
            >
              <ChevronRight />
            </Button>
          </Tip>
          <Tip label="Last step" keys="End">
            <Button
              variant="ghost"
              size="icon"
              className="hidden sm:inline-flex"
              aria-label="Last step"
              disabled={index === last}
              onClick={() => seek(last)}
            >
              <ChevronLast />
            </Button>
          </Tip>
        </div>
        <p className="flex items-center gap-1.5 text-sm whitespace-nowrap text-muted">
          Step{' '}
          <span className="font-semibold text-ink">
            <SlidingNumber value={index} />
          </span>{' '}
          of {last}
        </p>
        <Button
          size="sm"
          className="ml-auto w-14 sm:hidden"
          aria-label={`Speed ${speed}×, press to change`}
          onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])}
        >
          {speed}×
        </Button>
        <div className="ml-auto hidden items-center gap-3 sm:flex">
          {children}
          <Segmented
            label="Speed"
            value={String(speed)}
            options={SPEEDS.map((s) => ({ value: String(s), label: `${s}×` }))}
            onChange={(v) => setSpeed(SPEEDS.find((s) => String(s) === v)!)}
          />
        </div>
      </div>
    </section>
  );
}
