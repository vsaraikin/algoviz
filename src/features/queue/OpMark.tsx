import type { OpKind } from '@/engine/queue';

/** Every kind of operation has its own shape, so the timeline reads without colour. */
export function OpMark({ kind, color }: { kind: OpKind; color: string }) {
  const s = { stroke: color, strokeWidth: 2, fill: 'none' };
  return (
    <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
      {kind === 'load' && <circle cx="8" cy="8" r="3.5" {...s} />}
      {kind === 'store' && <circle cx="8" cy="8" r="5.5" fill={color} />}
      {kind === 'cas' && <path d="M8 1.5 14.5 8 8 14.5 1.5 8Z" fill={color} />}
      {kind === 'cas-fail' && <path d="M8 2.2 13.8 8 8 13.8 2.2 8ZM5.4 5.4l5.2 5.2" {...s} />}
      {kind === 'write' && <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" fill={color} />}
      {kind === 'read' && <rect x="3" y="3" width="10" height="10" rx="1.5" {...s} />}
      {kind === 'blocked' && <path d="M3 8h10" {...s} strokeLinecap="round" />}
      {kind === 'bug' && (
        <>
          <rect x="0.5" y="0.5" width="15" height="15" rx="2" fill="var(--ink)" />
          <path
            d="M4.5 4.5l7 7M11.5 4.5l-7 7"
            stroke="var(--stage)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}
