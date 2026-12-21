export type Role = 'producer' | 'consumer';

export interface ThreadDef {
  name: string;
  role: Role;
}

/** An item remembers who pushed it, so its colour can follow it through the queue. */
export interface Item {
  by: number;
  n: number;
}

export interface Cell {
  value: Item | null;
  /** fresh: written, not read yet. taken: read, the old bytes are still there. */
  mark: 'empty' | 'fresh' | 'taken';
  seq: number;
  full: boolean;
}

export interface ThreadState {
  pc: number;
  /** The thread's private copy of an index. Null between operations. */
  pos: number | null;
  /** How many writes the shared index had seen when pos was loaded. Only used to spot ABA. */
  posVersion: number;
  /** What a consumer has copied out but not yet returned. */
  held: Item | null;
  completed: number;
}

export type LineState = 'I' | 'S' | 'M';

/** Which core holds the cache lines with head and tail, for one memory layout. */
export interface CacheModel {
  /** lines[line][thread] */
  lines: LineState[][];
  misses: number[];
}

export type ViolationKind = 'lost' | 'garbage' | 'duplicate';

export interface Violation {
  kind: ViolationKind;
  text: string;
  cell: number;
  /** The item that was lost or came out twice. */
  item: Item | null;
}

export interface Delivery {
  /** Null when a consumer read a cell nobody had written. */
  item: Item | null;
  by: number;
}

export interface QueueState {
  cells: Cell[];
  head: number;
  tail: number;
  headVersion: number;
  tailVersion: number;
  threads: ThreadState[];
  delivered: Delivery[];
  packed: CacheModel;
  padded: CacheModel;
  violations: Violation[];
}

export type OpKind = 'load' | 'store' | 'cas' | 'cas-fail' | 'write' | 'read' | 'blocked' | 'bug';

export interface Outcome {
  kind: OpKind;
  note: string;
  goto: number;
  touched: 'head' | 'tail' | number;
  /** The lines that really ran, when a branch skipped some of the instruction's own. */
  lines?: number[];
}

export interface Instruction {
  /** What the thread will do next, for its button. */
  label: string;
  /** Zero-based lines in the role's code. */
  lines: number[];
  /** Applies the operation to a private draft of the state. */
  run(draft: QueueState, thread: number): Outcome;
}

export interface Program {
  code: readonly string[];
  instructions: Instruction[];
}

export interface QueueVariant {
  id: string;
  name: string;
  correct: boolean;
  summary: string;
  capacity: number;
  threads: ThreadDef[];
  /** Whether cells show a sequence number, a full/empty flag, or nothing. */
  cellGuard: 'seq' | 'flag' | 'none';
  /** Indices wrap at the capacity instead of growing forever. */
  wrapped: boolean;
  producer: Program;
  consumer: Program;
  /**
   * The same queue with fewer cells, for trying every schedule. A small ring wraps
   * within a few operations, and mistakes on the second lap only show up there.
   */
  checkWith?: QueueVariant;
  /** A schedule that shows the bug, for broken variants. */
  demo?: number[];
}

export interface QueueAlgorithm {
  id: 'spsc' | 'mpmc';
  name: string;
  variants: QueueVariant[];
}

export interface QueueStep {
  thread: number | null;
  kind: OpKind | 'init';
  note: string;
  lines: number[];
  touched: 'head' | 'tail' | number | null;
  violation: Violation | null;
  state: QueueState;
}
