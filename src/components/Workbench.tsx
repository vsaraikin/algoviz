import { Check, Link2 } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';

interface Props {
  /** The state on screen as a query string. The address bar may lag behind it. */
  search: string;
  title: string;
  summary: string;
  controls: ReactNode;
  /** One sentence about the current step. On a phone it stays on screen above the picture. */
  note: ReactNode;
  stage: ReactNode;
  panel: ReactNode;
  transport: ReactNode;
}

function CopyLink({ search }: { search: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (state === 'idle') return;
    const id = window.setTimeout(() => setState('idle'), 2000);
    return () => window.clearTimeout(id);
  }, [state]);
  const copy = () =>
    navigator.clipboard
      .writeText(`${window.location.origin}${window.location.pathname}${search && `?${search}`}`)
      .then(
        () => setState('copied'),
        () => setState('failed'),
      );
  return (
    <Button size="sm" onClick={copy} className="min-w-28" aria-live="polite">
      {state === 'copied' ? <Check /> : <Link2 />}
      {state === 'copied'
        ? 'Copied'
        : state === 'failed'
          ? 'Copy from the address bar'
          : 'Copy link'}
    </Button>
  );
}

/** The layout every algorithm shares: picture in the middle, explanation on the right, player below. */
export function Workbench({
  search,
  title,
  summary,
  controls,
  note,
  stage,
  panel,
  transport,
}: Props) {
  return (
    <div className="flex min-h-full flex-col lg:h-full lg:min-h-0">
      <header className="flex flex-wrap items-start gap-x-6 gap-y-3 border-b border-line px-4 py-4 lg:px-6">
        <div className="min-w-0 flex-1 basis-80">
          <h1 className="text-xl leading-tight font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 max-w-[70ch] text-sm text-pretty text-muted">{summary}</p>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-2">
          {controls}
          <CopyLink search={search} />
        </div>
      </header>
      <div className="flex flex-1 flex-col lg:grid lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_24rem] lg:grid-rows-[auto_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_27rem]">
        <div className="sticky top-0 z-20 border-b border-line bg-panel p-4 lg:static lg:col-start-2 lg:border-b-0 lg:border-l lg:p-5 lg:pb-4">
          {note}
        </div>
        <div className="relative flex min-w-0 flex-col lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:min-h-0 lg:overflow-y-auto">
          {stage}
        </div>
        <aside
          aria-label="Details"
          className="relative flex flex-col gap-6 border-t border-line bg-panel p-4 lg:col-start-2 lg:min-h-0 lg:overflow-y-auto lg:border-t-0 lg:border-l lg:p-5 lg:pt-1"
        >
          {panel}
        </aside>
      </div>
      {transport}
    </div>
  );
}

interface NoteProps {
  tone: 'normal' | 'bug' | 'good';
  text: string;
  /** The same text with markup, such as coloured thread names. */
  children?: ReactNode;
  playing: boolean;
}

export function Note({ tone, text, children, playing }: NoteProps) {
  return (
    <div
      data-testid="note"
      className={cn(
        'min-h-[4.5rem] rounded-lg text-base leading-snug text-pretty lg:min-h-[6rem] lg:text-[1.0625rem]',
        tone === 'bug' && 'overflow-hidden bg-ink text-stage',
        tone === 'good' && 'bg-green p-3 text-on-green lg:p-4',
      )}
    >
      {tone === 'bug' && <div aria-hidden className="hatch h-3 text-yellow" />}
      <p className={cn(tone === 'bug' && 'p-3 lg:p-4')}>{children ?? text}</p>
      {/* Silent while playing, or a screen reader would never finish a sentence.
          Filling it in when playback stops is what gets the last step read out. */}
      <p role="status" aria-label="Current step" className="sr-only">
        {playing ? '' : text}
      </p>
    </div>
  );
}

export function PanelSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="shrink-0">
      <h2 className="mb-2 text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}
