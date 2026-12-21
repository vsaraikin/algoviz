import type { OpKind } from '@/engine/queue';

export const OP_NAMES: Record<OpKind, string> = {
  load: 'reads an index or a cell state',
  store: 'publishes with a store',
  cas: 'CAS succeeds',
  'cas-fail': 'CAS fails',
  write: 'writes the cell',
  read: 'reads the cell',
  blocked: 'full, empty or too late',
  bug: 'breaks the queue',
};
