import { MPMC } from './mpmc';
import { SPSC } from './spsc';

export * from './types';
export * from './machine';
export { SPSC, MPMC };

export const QUEUES = { spsc: SPSC, mpmc: MPMC } as const;
export type QueueId = keyof typeof QUEUES;
