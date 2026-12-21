import { Slider as Primitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** Based on the shadcn/ui slider, with a single thumb. */
export function Slider({
  className,
  'aria-label': label,
  ...props
}: ComponentProps<typeof Primitive.Root>) {
  return (
    <Primitive.Root
      className={cn(
        'relative flex h-6 w-full touch-none items-center select-none data-[disabled]:opacity-45',
        className,
      )}
      {...props}
    >
      <Primitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-line">
        <Primitive.Range className="absolute h-full bg-ink" />
      </Primitive.Track>
      <Primitive.Thumb
        aria-label={label}
        className="block size-4.5 rounded-full border-[3px] border-ink bg-raised transition-transform duration-150 hover:scale-115"
      />
    </Primitive.Root>
  );
}
