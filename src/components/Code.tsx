import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

const KEYWORDS =
  /\b(def|class|struct|while|if|elif|else|in|is|not|or|and|continue|break|for|return|lambda|None|True|False|inf|set|bool|auto|const|int|double|size_t|ptrdiff_t|uint64_t|uint32_t|void|true|false|nullptr|template|typename|using)\b/g;

function highlight(line: string): ReactNode {
  const comment = line.search(/\/\/|#/);
  const code = comment === -1 ? line : line.slice(0, comment);
  const parts = code.split(KEYWORDS);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <span key={i} className="font-semibold text-blue">
            {p}
          </span>
        ) : (
          p
        ),
      )}
      {comment !== -1 && <span className="text-muted">{line.slice(comment)}</span>}
    </>
  );
}

interface Props {
  label: string;
  code: readonly string[];
  active: number[];
  /** Markers in the gutter, by line. */
  gutter?: (line: number) => ReactNode;
}

export function Code({ label, code, active, gutter }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const first = active[0];
  const last = active[active.length - 1];
  // Keeps the running line visible. Only the side panel scrolls: on a phone the
  // code is part of the page, and moving the page under a finger would be rude.
  useEffect(() => {
    const panel = box.current?.closest('aside');
    if (!panel || first === undefined || getComputedStyle(panel).overflowY !== 'auto') return;
    const lines = box.current!.querySelectorAll('[data-line]');
    const view = panel.getBoundingClientRect();
    const top = lines[first].getBoundingClientRect().top - view.top;
    const bottom = lines[last].getBoundingClientRect().bottom - view.bottom;
    if (top < 8) panel.scrollTop += top - 8;
    else if (bottom > -8) panel.scrollTop += bottom + 8;
  }, [first, last, code]);

  return (
    <div
      ref={box}
      tabIndex={0}
      role="region"
      aria-label={label}
      className="overflow-x-auto rounded-lg border border-line bg-raised py-2"
    >
      <pre className="w-max min-w-full font-mono text-[0.75rem] leading-[1.65]">
        {code.map((line, i) => {
          const on = active.includes(i);
          return (
            <div
              key={i}
              data-line
              aria-current={on ? 'step' : undefined}
              className={cn('flex pr-3 transition-colors duration-150', on && 'bg-ink/12')}
            >
              {gutter ? (
                <span className="flex w-14 shrink-0 items-center gap-0.5 pl-2">{gutter(i)}</span>
              ) : (
                <span aria-hidden className="w-9 shrink-0 pr-3 text-right text-muted">
                  {i + 1}
                </span>
              )}
              <code>{highlight(line) || ' '}</code>
            </div>
          );
        })}
      </pre>
    </div>
  );
}
