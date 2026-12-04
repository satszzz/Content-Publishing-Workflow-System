import { Lock } from 'lucide-react';
import { formatDateTime } from '../utils/formatters';

export default function ImmutabilityBanner({ publishedAt, publishedBy }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 text-emerald-900">
      <div className="rounded-xl bg-emerald-100 p-2 text-emerald-700 shrink-0">
        <Lock className="h-5 w-5" />
      </div>
      <div className="text-sm">
        <p className="font-semibold">Published & Permanently Locked (Read-Only)</p>
        <p className="mt-0.5 text-emerald-800/90">
          This content has been published and is strictly immutable. Neither authors nor editors can
          edit, delete, or resubmit published content.
        </p>
        {(publishedAt || publishedBy) && (
          <p className="mt-1.5 text-xs font-medium text-emerald-700">
            {publishedBy?.name ? `Published by ${publishedBy.name}` : 'Published'}
            {publishedAt ? ` on ${formatDateTime(publishedAt)}` : ''}
          </p>
        )}
      </div>
    </div>
  );
}
