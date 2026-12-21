import { SPSC } from '@/engine/queue';
import { QueuePage } from './QueuePage';

export default function SpscPage() {
  return <QueuePage algorithm={SPSC} />;
}
