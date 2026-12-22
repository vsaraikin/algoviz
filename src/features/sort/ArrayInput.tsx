import { CircleAlert, Shuffle } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Tip } from '@/components/ui/tooltip';
import { isSorted, parseValues } from '@/engine/sort/input';
import { num } from '@/engine/sort/types';

export interface ExtraField {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  /** Shown under the field. */
  hint?: string;
}

interface Props {
  values: number[];
  maxSize: number;
  sortInput: boolean;
  onValues: (values: number[]) => void;
  onSize: (n: number) => void;
  onShuffle?: () => void;
  extra?: ExtraField;
}

const field =
  'h-8 rounded-md border border-muted bg-raised px-2 text-sm tabular-nums hover:border-ink aria-invalid:border-ink aria-invalid:border-2';

/** The bar above the picture: type the values, pick the size, shuffle, plus a page's own number. */
export function ArrayInput({
  values,
  maxSize,
  sortInput,
  onValues,
  onSize,
  onShuffle,
  extra,
}: Props) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [extraDraft, setExtraDraft] = useState<string | null>(null);
  const parsed = draft === null ? null : parseValues(draft, maxSize);
  const error = parsed && !parsed.ok ? parsed.error : null;
  const resorted = sortInput && parsed?.ok && !isSorted(parsed.values);
  const extraBad =
    extraDraft !== null &&
    (!/^\s*[-−]?\d+\s*$/.test(extraDraft) ||
      Number(extraDraft.replace('−', '-')) < (extra?.min ?? 0) ||
      Number(extraDraft.replace('−', '-')) > (extra?.max ?? 0));

  return (
    <div className="border-b border-line px-4 py-3 lg:px-6">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <label className="flex min-w-56 flex-1 basis-64 flex-col gap-1 text-[0.8125rem] font-medium">
          Values, separated by commas
          <input
            type="text"
            inputMode="text"
            spellCheck={false}
            autoComplete="off"
            value={draft ?? values.map(num).join(', ')}
            aria-invalid={error ? true : undefined}
            aria-describedby={`${id}-msg`}
            onChange={(e) => {
              setDraft(e.target.value);
              const p = parseValues(e.target.value, maxSize);
              if (p.ok) onValues(p.values);
            }}
            onBlur={() => !error && setDraft(null)}
            onKeyDown={(e) => e.key === 'Enter' && !error && setDraft(null)}
            className={`${field} w-full font-normal`}
          />
        </label>
        <div className="flex flex-col gap-1 text-[0.8125rem] font-medium">
          <span id={`${id}-size`}>
            Size <span className="tabular-nums">{values.length}</span>
          </span>
          <Slider
            aria-label="Size"
            className="h-8 w-28"
            min={1}
            max={maxSize}
            value={[values.length]}
            onValueChange={([v]) => {
              setDraft(null);
              onSize(v);
            }}
          />
        </div>
        {extra && (
          <label className="flex flex-col gap-1 text-[0.8125rem] font-medium">
            {extra.label}
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={extraDraft ?? num(extra.value)}
              aria-invalid={extraBad ? true : undefined}
              aria-describedby={`${id}-extra`}
              onChange={(e) => {
                const text = e.target.value;
                setExtraDraft(text);
                const v = Number(text.replace('−', '-'));
                if (/^\s*[-−]?\d+\s*$/.test(text) && v >= extra.min && v <= extra.max)
                  extra.onChange(v);
              }}
              onBlur={() => setExtraDraft(null)}
              onKeyDown={(e) => e.key === 'Enter' && setExtraDraft(null)}
              className={`${field} w-20 font-normal`}
            />
          </label>
        )}
        {onShuffle && (
          <Tip label="Shuffle the values" keys="S">
            <Button
              size="sm"
              onClick={() => {
                setDraft(null);
                onShuffle();
              }}
            >
              <Shuffle /> Shuffle
            </Button>
          </Tip>
        )}
      </div>
      <p
        id={`${id}-msg`}
        role={error ? 'alert' : undefined}
        className="mt-1.5 text-sm empty:hidden"
      >
        {error ? (
          <span className="flex items-center gap-1.5">
            <CircleAlert className="size-4 shrink-0" />
            {error} The picture still shows the last good array.
          </span>
        ) : resorted ? (
          <span className="text-muted">
            Binary search needs a sorted array, so the values are used in sorted order.
          </span>
        ) : null}
      </p>
      {extra && (
        <p id={`${id}-extra`} className="mt-1 text-sm text-muted empty:hidden">
          {extraBad
            ? `${extra.label} must be a whole number from ${num(extra.min)} to ${num(extra.max)}.`
            : (extra.hint ?? '')}
        </p>
      )}
    </div>
  );
}
