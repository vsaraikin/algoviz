import { Tooltip as Primitive } from 'radix-ui';
import type { ReactElement } from 'react';

export const TooltipProvider = Primitive.Provider;

interface Props {
  label: string;
  keys?: string;
  children: ReactElement;
}

/** Based on the shadcn/ui tooltip. */
export function Tip({ label, keys, children }: Props) {
  return (
    <Primitive.Root>
      <Primitive.Trigger asChild>{children}</Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          sideOffset={6}
          className="z-50 flex items-center gap-2 rounded-md bg-ink px-2.5 py-1.5 text-xs text-stage"
        >
          {label}
          {keys && <kbd className="font-mono opacity-70">{keys}</kbd>}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
