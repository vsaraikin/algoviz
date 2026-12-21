import { motion } from 'motion/react';
import { ToggleGroup } from 'radix-ui';
import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface Option<T extends string> {
  value: T;
  label: ReactNode;
}

interface Props<T extends string> {
  label: string;
  value: T | null;
  options: Option<T>[];
  onChange: (value: T) => void;
  /** Called when the option that is already chosen is pressed again. */
  onRepeat?: (value: T) => void;
  className?: string;
}

/**
 * One choice out of a few. A Radix toggle group with the sliding highlight
 * from motion-primitives' AnimatedBackground.
 */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  onRepeat,
  className,
}: Props<T>) {
  const id = useId();
  return (
    <ToggleGroup.Root
      type="single"
      aria-label={label}
      value={value ?? ''}
      // Radix sends '' when the active item is pressed again. One is always chosen here.
      onValueChange={(v) => {
        if (v) onChange(v as T);
        else if (value) onRepeat?.(value);
      }}
      className={cn('flex w-fit max-w-full overflow-x-auto rounded-lg bg-ink/8 p-1', className)}
    >
      {options.map((o) => (
        <ToggleGroup.Item
          key={o.value}
          value={o.value}
          // A mouse click must not take focus, or the arrow keys would stop moving the steps.
          onMouseDown={(e) => e.preventDefault()}
          className="relative h-7 shrink-0 rounded-md px-3 text-[0.8125rem] font-medium whitespace-nowrap text-muted -outline-offset-2 transition-colors duration-150 hover:text-ink data-[state=on]:text-ink"
        >
          {value === o.value && (
            <motion.span
              layoutId={id}
              className="absolute inset-0 rounded-md bg-raised shadow-[0_1px_2px_rgb(18_24_43/0.18)] dark:bg-line"
              transition={{ type: 'spring', bounce: 0, duration: 0.25 }}
            />
          )}
          <span className="relative">{o.label}</span>
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
