import { Plus, Trash2, X } from 'lucide-react';
import { useEffect, useRef, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { MAX_OPS } from '@/engine/ds/ops';
import { cn } from '@/lib/utils';

export interface OpItem {
  label: string;
  /** Shown once the operation has run. Empty for operations that return nothing. */
  result: string;
}

interface Props {
  ops: OpItem[];
  /** The operation the current step belongs to; -1 before the first. */
  current: number;
  finished: (op: number) => boolean;
  onSeek: (op: number) => void;
  onRemove: (op: number) => void;
  onClear: () => void;
  /** Called by the add form. The page checks the fields and sets `error`. */
  onSubmit: () => void;
  error: string | null;
  /** The fields of the add form. */
  children: ReactNode;
  /** Controls that change the whole run, such as the capacity. */
  extra?: ReactNode;
  damaged: boolean;
}

/** The input of a page that runs operations: a form to add one, and the list so far. */
export function OpsBar({
  ops,
  current,
  finished,
  onSeek,
  onRemove,
  onClear,
  onSubmit,
  error,
  children,
  extra,
  damaged,
}: Props) {
  const full = ops.length >= MAX_OPS;
  const list = useRef<HTMLOListElement>(null);
  // On a phone the list is one row that scrolls sideways; keep the running operation in it.
  // Only the list moves, never the page.
  useEffect(() => {
    const box = list.current;
    const chip = box?.children[current] as HTMLElement | undefined;
    if (!box || !chip || box.scrollWidth <= box.clientWidth) return;
    const left = chip.offsetLeft - box.offsetLeft;
    if (left < box.scrollLeft) box.scrollLeft = left - 16;
    else if (left + chip.offsetWidth > box.scrollLeft + box.clientWidth)
      box.scrollLeft = left + chip.offsetWidth - box.clientWidth + 16;
  }, [current]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };
  return (
    <div className="border-b border-line">
      {damaged && (
        <p
          role="alert"
          className="border-b border-line bg-yellow px-4 py-2 text-sm text-on-yellow lg:px-6"
        >
          The operations in this link are damaged, so this is the first example. Ask for the link
          again.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-3 lg:px-6">
        <form
          onSubmit={submit}
          aria-label="Add an operation"
          className="flex flex-wrap items-center gap-2"
        >
          {children}
          <Button type="submit" size="sm" disabled={full}>
            <Plus /> Add
          </Button>
        </form>
        {extra}
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto"
          disabled={ops.length === 0}
          onClick={onClear}
        >
          <Trash2 /> Clear
        </Button>
      </div>
      <p aria-live="polite" className={cn('px-4 text-sm font-medium lg:px-6', error && 'pt-2')}>
        {error ?? (full ? `That is ${MAX_OPS} operations, the most one run can hold.` : '')}
      </p>
      <ol
        ref={list}
        aria-label="Operations"
        className="flex gap-1.5 overflow-x-auto px-4 py-3 sm:flex-wrap lg:px-6"
      >
        {ops.length === 0 && (
          <li className="text-sm text-muted">
            No operations yet. Add one above, or pick an example.
          </li>
        )}
        {ops.map((op, i) => {
          const done = finished(i);
          const now = i === current;
          return (
            <li
              key={i}
              className={cn(
                'flex h-8 shrink-0 items-center rounded-md border text-[0.8125rem] transition-colors duration-150',
                now
                  ? 'border-ink bg-ink text-stage'
                  : i > current
                    ? 'border-dashed border-line text-muted'
                    : 'border-line bg-raised text-ink',
              )}
            >
              <button
                type="button"
                onClick={() => onSeek(i)}
                aria-current={now ? 'step' : undefined}
                aria-label={`Go to ${op.label}${done && op.result ? `, returned ${op.result}` : ''}`}
                className="flex h-full items-center gap-1.5 rounded-l-md pr-1 pl-2.5 font-mono whitespace-nowrap -outline-offset-2"
              >
                {op.label}
                {done && op.result && (
                  <span className={cn('font-sans', now ? 'text-stage/80' : 'text-muted')}>
                    → {op.result}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => onRemove(i)}
                aria-label={`Remove ${op.label}`}
                className={cn(
                  'grid h-full w-6 place-items-center rounded-r-md -outline-offset-2 transition-colors duration-150',
                  now ? 'hover:bg-stage/20' : 'hover:bg-ink/10',
                )}
              >
                <X className="size-3.5" />
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
}

/** A small labelled input for the add form. */
export function Field({ label, className, ...props }: FieldProps) {
  return (
    <label className="flex items-center gap-1.5 text-sm text-muted">
      {label}
      <input
        {...props}
        className={cn(
          'h-8 w-16 rounded-md border border-line bg-raised px-2 font-mono text-sm text-ink tabular-nums placeholder:text-muted/70 hover:border-muted',
          className,
        )}
      />
    </label>
  );
}

/** A colour swatch and its meaning, under the picture. */
export function Legend({
  items,
  note,
}: {
  items: { swatch: ReactNode; name: string }[];
  note?: string;
}) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 px-4 pb-3 text-sm lg:px-6">
      {items.map((l) => (
        <li key={l.name} className="flex items-center gap-2">
          {l.swatch} {l.name}
        </li>
      ))}
      {note && <li className="text-muted">{note}</li>}
    </ul>
  );
}
