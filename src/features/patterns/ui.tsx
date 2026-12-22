import { useId, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { Parsed } from './kit';

interface FieldProps<T> {
  label: string;
  /** The input in use, as text. */
  value: string;
  parse: (text: string) => Parsed<T>;
  format: (value: T) => string;
  onChange: (value: T) => void;
  className?: string;
  inputMode?: 'text' | 'numeric';
  maxLength?: number;
  /** For fields whose meaning is shown elsewhere, such as a column heading. */
  labelHidden?: boolean;
}

/**
 * A text field that runs the algorithm on every valid edit. While the text is
 * not valid it says why, and the picture keeps the last valid input.
 */
export function Field<T>({
  label,
  value,
  parse,
  format,
  onChange,
  className,
  inputMode = 'text',
  maxLength,
  labelHidden = false,
}: FieldProps<T>) {
  const id = useId();
  // What the person typed, and the input it stood for when they typed it. Once the
  // input changes some other way, such as an example, the field shows that instead.
  const [draft, setDraft] = useState<{ text: string; error: string | null; for: string } | null>(
    null,
  );
  const live = draft && draft.for === value ? draft : null;
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', className)}>
      <label
        htmlFor={id}
        className={cn('text-xs font-medium text-muted', labelHidden && 'sr-only')}
      >
        {label}
      </label>
      <input
        id={id}
        value={live ? live.text : value}
        inputMode={inputMode}
        maxLength={maxLength}
        spellCheck={false}
        autoComplete="off"
        aria-invalid={live?.error ? true : undefined}
        aria-describedby={live?.error ? `${id}-error` : undefined}
        onChange={(e) => {
          const text = e.target.value;
          const parsed = parse(text);
          if (parsed.ok) {
            setDraft({ text, error: null, for: format(parsed.value) });
            onChange(parsed.value);
          } else setDraft({ text, error: parsed.error, for: value });
        }}
        onBlur={() => setDraft(null)}
        className="h-9 w-full min-w-0 rounded-md border border-line bg-raised px-2.5 font-mono text-sm text-ink transition-colors duration-150 hover:border-muted aria-invalid:border-2 aria-invalid:border-red"
      />
      {live?.error && (
        <p id={`${id}-error`} role="alert" className="max-w-[48ch] text-xs text-red">
          {live.error} The picture keeps the last valid one.
        </p>
      )}
    </div>
  );
}

/** The row above the picture that holds the input. */
export function InputBar({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start gap-x-4 gap-y-2 border-b border-line px-4 py-3 lg:px-6">
      {children}
    </div>
  );
}

export interface LegendItem {
  /** A small drawing of the mark, so the legend does not rely on colour. */
  mark: ReactNode;
  name: string;
}

export function Legend({ items, children }: { items: LegendItem[]; children?: ReactNode }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1.5 px-4 pt-2 pb-3 text-sm lg:px-6">
      {items.map((l) => (
        <li key={l.name} className="flex items-center gap-2">
          {l.mark}
          {l.name}
        </li>
      ))}
      {children && <li className="text-muted">{children}</li>}
    </ul>
  );
}

/** A square swatch for the legend. */
export function Swatch({ className }: { className: string }) {
  return (
    <span aria-hidden className={cn('inline-block size-3.5 shrink-0 rounded-sm', className)} />
  );
}
