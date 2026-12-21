import { SlidingNumber } from '@/components/ui/sliding-number';
import type { CacheModel, LineState, QueueState, QueueVariant } from '@/engine/queue';
import { cn } from '@/lib/utils';

const STATE_NAMES: Record<LineState, string> = { M: 'owns', S: 'shares', I: 'none' };

export function CachePanel({ variant, state }: { variant: QueueVariant; state: QueueState }) {
  const rows: { label: string; model: CacheModel; line: number }[] = [
    { label: 'head + tail', model: state.packed, line: 0 },
    { label: 'head alone', model: state.padded, line: 0 },
    { label: 'tail alone', model: state.padded, line: 1 },
  ];
  const total = (m: CacheModel) => m.misses.reduce((a, b) => a + b, 0);
  return (
    <div className="text-sm">
      <p className="text-pretty text-muted">
        A core always fetches a whole line, 64 bytes on most chips, even if it needs one number. If
        head and tail share a line, moving one takes the other away too. That is false sharing.
        Giving each its own line with <code className="font-mono text-[0.8em]">alignas(64)</code>{' '}
        fixes it (128 on Apple silicon).
      </p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <p>
          <span className="block text-2xl font-semibold">
            <SlidingNumber value={total(state.packed)} />
          </span>
          misses on one shared line
        </p>
        <p>
          <span className="block text-2xl font-semibold">
            <SlidingNumber value={total(state.padded)} />
          </span>
          misses with <code className="font-mono text-[0.8em]">alignas(64)</code>
        </p>
      </div>
      <table className="mt-3 w-full table-fixed text-left text-xs">
        <caption className="sr-only">Who has a copy of each cache line right now</caption>
        <thead>
          <tr className="text-muted">
            <th className="w-24 py-1 font-medium">Line</th>
            {variant.threads.map((t) => (
              <th key={t.name} className="font-medium">
                {t.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-line">
              <th className="py-1.5 font-medium">{r.label}</th>
              {r.model.lines[r.line].map((s, i) => (
                <td key={i} className={cn(s === 'I' && 'text-muted', s === 'M' && 'font-bold')}>
                  {STATE_NAMES[s]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
