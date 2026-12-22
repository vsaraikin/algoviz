import { LayoutGroup, motion } from 'motion/react';
import type { ReactNode } from 'react';
import { PanelSection } from '@/components/Workbench';
import type { ConcurrentVariant } from '@/engine/concurrency/variant';
import {
  itemLabel,
  nodeName,
  opOf,
  POP_AT,
  TREIBER,
  type StackItem,
  type StackState,
  type StackTouched,
} from '@/engine/concurrency/treiber';
import { cn } from '@/lib/utils';
import { threadColor } from '../queue/threadColors';
import { ConcurrencyPage, type StageProps } from './ConcurrencyPage';

type Props = StageProps<StackState, StackTouched>;
type Variant = ConcurrentVariant<StackState, StackTouched>;

const LAYOUT = { duration: 0.22, ease: [0.22, 1, 0.36, 1] } as const;

/** The nodes head leads to, followed for the picture even through freed nodes. */
function chain(s: StackState): { nodes: number[]; loopsTo: number | null } {
  const nodes: number[] = [];
  for (let n = s.head; n !== null; n = s.nodes[n].next) {
    if (nodes.includes(n)) return { nodes, loopsTo: n };
    nodes.push(n);
  }
  return { nodes, loopsTo: null };
}

/** An item with the name of the thread that pushed it. The first three have no owner. */
function ItemChip({ item, variant, ghost }: { item: StackItem; variant: Variant; ghost: boolean }) {
  const c = item.by < 0 ? null : threadColor(variant.threads[item.by].name);
  return (
    <span
      className={cn(
        'inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-bold',
        ghost && 'border-2 border-dashed text-muted',
        !ghost && !c && 'border-2 border-ink',
      )}
      style={
        ghost
          ? { borderColor: c?.line ?? 'var(--muted)' }
          : c
            ? { background: c.fill, color: c.on }
            : undefined
      }
    >
      {itemLabel(item)}
    </span>
  );
}

/** The local pointers that point at a node, as labels in their thread's colour. */
function pointersAt(s: StackState, variant: Variant, n: number) {
  const out: { name: string; what: string }[] = [];
  s.threads.forEach((t, i) => {
    const { name } = variant.threads[i];
    if (t.node === n) out.push({ name, what: 'n' });
    if (t.old === n) out.push({ name, what: 'old' });
    if (t.next === n && t.pc > POP_AT + 1) out.push({ name, what: 'next' });
  });
  return out;
}

function NodeCard({
  n,
  state,
  variant,
  touched,
  broken,
}: {
  n: number;
  state: StackState;
  variant: Variant;
  touched: boolean;
  broken: boolean;
}) {
  const node = state.nodes[n];
  const pointers = pointersAt(state, variant, n);
  return (
    <motion.div
      layoutId={`node-${n}`}
      layout="position"
      transition={{ layout: LAYOUT }}
      className="flex flex-col items-center gap-1"
    >
      <div
        className={cn(
          'relative w-[4.5rem] overflow-hidden rounded-lg border-2 bg-raised px-2 pt-1 pb-1.5 text-center transition-colors duration-150',
          touched || broken ? 'border-ink' : 'border-line',
          node.free && !broken && 'border-dashed',
        )}
        role="img"
        aria-label={`Node ${nodeName(n)}${node.free ? ', free' : ''}, holds ${node.value ? itemLabel(node.value) : 'nothing'}, next ${nodeName(node.next)}${broken ? ', breaks the stack' : ''}`}
      >
        {broken && <div aria-hidden className="hatch absolute inset-x-0 top-0 h-2 text-ink" />}
        <div className={cn('text-lg leading-tight font-bold', broken && 'mt-1')}>{nodeName(n)}</div>
        <div className="my-0.5 flex justify-center">
          {node.value ? (
            <ItemChip item={node.value} variant={variant} ghost={node.free} />
          ) : (
            <span className="h-6 text-xs text-muted">empty</span>
          )}
        </div>
        <div className="font-mono text-[0.7rem] text-muted">next {nodeName(node.next)}</div>
      </div>
      <div className="flex min-h-5 flex-wrap justify-center gap-0.5">
        {pointers.map((p) => {
          const c = threadColor(p.name);
          return (
            <span
              key={`${p.name}-${p.what}`}
              className="rounded px-1 text-[0.65rem] leading-4 font-bold"
              style={{ background: c.fill, color: c.on }}
            >
              {p.name} {p.what}
            </span>
          );
        })}
      </div>
    </motion.div>
  );
}

function Arrow() {
  return (
    <svg aria-hidden viewBox="0 0 20 12" className="mb-6 h-3 w-5 shrink-0 text-muted">
      <path d="M1 6h15M12 2l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      <div className="flex min-h-[6.5rem] flex-wrap items-center gap-x-1 gap-y-2 rounded-lg bg-panel p-2">
        {children}
      </div>
    </section>
  );
}

function StackStage({ variant, step }: Props) {
  const { state, touched, violation } = step;
  const tagged = variant.id === 'tagged';
  const { nodes: inStack, loopsTo } = chain(state);
  const free = state.free.filter((n) => !inStack.includes(n));
  const elsewhere = state.nodes
    .map((_, n) => n)
    .filter((n) => !inStack.includes(n) && !state.free.includes(n));
  const owner = (n: number) =>
    state.threads.findIndex((t) => t.node === n || (t.old === n && t.pc === POP_AT + 3));
  const broken = (n: number) =>
    violation?.node === n || (inStack.includes(n) && state.nodes[n].free);
  const card = (n: number) => (
    <NodeCard
      key={n}
      n={n}
      state={state}
      variant={variant}
      touched={touched === n}
      broken={broken(n)}
    />
  );

  return (
    <LayoutGroup>
      <div className="mx-auto grid w-full max-w-xl gap-4">
        <Row title="The stack">
          <div
            className={cn(
              'mb-6 rounded-lg border-2 bg-raised px-2.5 py-1.5 text-center transition-colors duration-150',
              touched === 'head' ? 'border-ink' : 'border-line',
            )}
          >
            <div className="font-mono text-xs text-muted">head</div>
            <div className="text-lg leading-tight font-bold">{nodeName(state.head)}</div>
            {tagged && <div className="text-xs font-medium">tag {state.version}</div>}
          </div>
          {inStack.map((n) => (
            <div key={n} className="flex items-center gap-1">
              <Arrow />
              {card(n)}
            </div>
          ))}
          <Arrow />
          <span className="mb-6 font-mono text-sm text-muted">
            {loopsTo === null ? 'null' : `back to ${nodeName(loopsTo)}`}
          </span>
        </Row>

        <Row title="Free list, freed first on the left">
          {free.map(card)}
          {state.free
            .filter((n) => inStack.includes(n))
            .map((n) => (
              <span
                key={`ref-${n}`}
                className="mb-6 rounded-md border-2 border-dashed border-ink px-2 py-1 text-xs font-semibold"
              >
                {nodeName(n)} is free, and also in the stack
              </span>
            ))}
          {state.free.length === 0 && (
            <span className="text-sm text-muted">Empty: every node is in use.</span>
          )}
        </Row>

        {elsewhere.length > 0 && (
          <Row title="Held by a thread">
            {elsewhere.map((n) => {
              const o = owner(n);
              return (
                <div key={n} className="flex flex-col items-center">
                  {card(n)}
                  <span className="text-xs text-muted">
                    {o === -1
                      ? 'nothing leads here'
                      : state.threads[o].node === n
                        ? `${variant.threads[o].name} is pushing it`
                        : `${variant.threads[o].name} popped it`}
                  </span>
                </div>
              );
            })}
          </Row>
        )}

        <div className="flex min-h-9 flex-wrap items-center gap-1.5 text-sm">
          <span className="mr-1 text-muted">
            {state.popped.length ? 'Popped:' : 'Nothing has been popped yet'}
          </span>
          {state.popped.slice(-10).map((p, k) => {
            const dup =
              p.item !== null &&
              violation?.item !== null &&
              violation?.item?.by === p.item.by &&
              violation.item.n === p.item.n;
            return (
              <span
                key={state.popped.length - Math.min(10, state.popped.length) + k}
                title={`${p.item ? itemLabel(p.item) : 'nothing'}, popped by ${variant.threads[p.by].name}`}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full',
                  dup && 'border-2 border-ink p-0.5',
                )}
              >
                {p.item ? <ItemChip item={p.item} variant={variant} ghost={false} /> : '?'}
              </span>
            );
          })}
        </div>
      </div>
    </LayoutGroup>
  );
}

function detail(v: Variant, state: StackState, thread: number) {
  const me = state.threads[thread];
  const op = opOf(me.completed);
  const tag = (t: number) => (v.id === 'tagged' ? ` (tag ${t})` : '');
  const parts: string[] = [];
  if (me.node !== null) parts.push(`n = ${nodeName(me.node)}`);
  if (me.old !== null) parts.push(`old = ${nodeName(me.old)}${tag(me.oldTag)}`);
  if (me.pc > POP_AT + 1 && op === 'pop') parts.push(`next = ${nodeName(me.next)}`);
  return `${op}${parts.length ? `: ${parts.join(', ')}` : ''}`;
}

export default function TreiberPage() {
  return (
    <ConcurrencyPage
      algorithm={TREIBER}
      Stage={StackStage}
      detail={detail}
      modelNote="Here steps take turns in one global order, so the memory orders in the code change nothing. compare_exchange_weak may also fail for no reason on a real CPU; the model leaves that out. Freed nodes go to a free list and push takes the one freed longest ago, so a node comes back soon, as it often does with a real allocator."
    >
      <PanelSection title="Why the tag fixes it">
        <p className="text-sm text-pretty text-muted">
          CAS only compares bits. A bare pointer to A looks the same after A was popped, freed and
          pushed again. The tag grows on every change, so the old head and the new head differ even
          when the pointer is the same. It needs a 16-byte CAS (cmpxchg16b on x86), or a tag packed
          into unused pointer bits. Reading{' '}
          <code className="font-mono text-[0.8em] whitespace-nowrap">old-&gt;next</code> from a node
          that was just freed is only safe because nodes stay in the free list and are never given
          back to the system. Hazard pointers and epoch reclamation are the other common fixes.
        </p>
      </PanelSection>
    </ConcurrencyPage>
  );
}
