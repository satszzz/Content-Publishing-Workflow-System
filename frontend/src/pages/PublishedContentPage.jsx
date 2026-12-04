import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, Eye } from 'lucide-react';
import { getEditorContent } from '../services/editorService';
import { useToast } from '../hooks/useToast';
import { CONTENT_STATUS } from '../utils/constants';
import { extractErrorMessage, formatDateTime, truncateText } from '../utils/formatters';
import StatusBadge from '../components/StatusBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';

export default function PublishedContentPage() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadPublished = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getEditorContent(CONTENT_STATUS.PUBLISHED);
      setItems(data.items || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to fetch published content.'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadPublished();
  }, [loadPublished]);

  if (loading) {
    return <LoadingSpinner label="Loading published content..." />;
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Published Content</h1>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
            <Lock className="h-3 w-3" />
            Immutable Archive
          </span>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          All published articles are permanently read-only and protected against modification.
        </p>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No published articles yet"
          description="Approved submissions from the review queue will appear here once published."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {items.map((item) => (
            <article
              key={item._id}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      to={`/content/${item._id}`}
                      className="text-base font-semibold text-slate-900 hover:text-blue-600"
                    >
                      {item.title}
                    </Link>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="mt-1.5 text-sm text-slate-600">{truncateText(item.body, 165)}</p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-slate-400">
                    <span>
                      Author: <strong className="text-slate-600">{item.author?.name}</strong>
                    </span>
                    {item.publishedBy?.name && (
                      <span>
                        Published by:{' '}
                        <strong className="text-slate-600">{item.publishedBy.name}</strong>
                      </span>
                    )}
                    <span>Published {formatDateTime(item.publishedAt)}</span>
                  </div>
                </div>

                <Link
                  to={`/content/${item._id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Read-Only View
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
