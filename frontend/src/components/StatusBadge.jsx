import { Lock } from 'lucide-react';
import { CONTENT_STATUS, STATUS_META } from '../utils/constants';

export default function StatusBadge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.DRAFT;
  const isPublished = status === CONTENT_STATUS.PUBLISHED;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
    >
      {isPublished ? (
        <Lock className="h-3 w-3 text-emerald-600" />
      ) : (
        <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      )}
      {meta.label}
    </span>
  );
}
