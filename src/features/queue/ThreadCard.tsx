import type { ReactNode } from 'react';
import { nextInstruction, type QueueState, type QueueVariant } from '@/engine/queue';
import { cn } from '@/lib/utils';
import { threadColor } from './threadColors';

interface Props {
  variant: QueueVariant;
  state: QueueState;
  thread: number;
  justRan: boolean;
  disabled: boolean;
  onRun: () => void;
}

export function ThreadChip({ name, className }: { name: string; className?: string }) {
  const c = threadColor(name);
  return (
    <span
      className={cn('inline-flex h-5 items-center rounded px-1.5 text-xs font-bold', className)}
      style={{ background: c.fill, color: c.on }}
    >
      {name}
    </span>
  );
}

/** A thread is a button: pressing it lets the thread do its next operation. */
export function ThreadCard({ variant, state, thread, justRan, disabled, onRun }: Props) {
  const { name, role } = variant.threads[thread];
  const { pos } = state.threads[thread];
  const next = nextInstruction(variant, state, thread);
  return (
    <ThreadButton
      name={name}
      role={role}
      thread={thread}
      label={next.label}
      detail={
        pos === null ? 'holds no index' : `holds index ${pos}, cell ${pos % variant.capacity}`
      }
      justRan={justRan}
      disabled={disabled}
      onRun={onRun}
    />
  );
}

interface ButtonProps {
  name: string;
  role: string;
  /** Zero-based. The key that runs it is one more. */
  thread: number;
  /** What the thread will do next. */
  label: string;
  /** What the thread holds privately. */
  detail: ReactNode;
  justRan: boolean;
  disabled: boolean;
  onRun: () => void;
}

/** The card itself, for any concurrency page: name, next operation, private state. */
export function ThreadButton({
  name,
  role,
  thread,
  label,
  detail,
  justRan,
  disabled,
  onRun,
}: ButtonProps) {
  return (
    <button
      type="button"
      onClick={onRun}
      disabled={disabled}
      aria-keyshortcuts={String(thread + 1)}
      className={cn(
        'w-full rounded-lg border-2 bg-raised p-3 text-left transition-colors duration-150 hover:border-ink active:bg-panel disabled:opacity-45',
        justRan ? 'border-ink' : 'border-line',
      )}
    >
      <span className="flex items-center gap-2">
        <ThreadChip name={name} />
        <span className="text-xs text-muted">{role}</span>
        <kbd className="ml-auto hidden rounded border border-line px-1.5 font-mono text-xs text-muted sm:block">
          {thread + 1}
        </kbd>
      </span>
      <span className="mt-2 block min-h-10 text-sm leading-tight font-semibold">
        <span className="sr-only">Run next: </span>
        {label}
      </span>
      <span className="block text-xs text-muted">{detail}</span>
    </button>
  );
}

/** Explanations name threads in their colours, so the eye can go straight to the picture. */
export function NoteText({ text }: { text: string }) {
  return text
    .split(/\b([PC][12])\b/)
    .map((part, i) =>
      i % 2 ? <ThreadChip key={i} name={part} className="mx-px align-[0.08em] text-sm" /> : part,
    );
}
