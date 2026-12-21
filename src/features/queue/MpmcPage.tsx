import { MPMC } from '@/engine/queue';
import { QueuePage } from './QueuePage';

export default function MpmcPage() {
  return <QueuePage algorithm={MPMC} />;
}
