import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, AlertTriangle } from 'lucide-react';
import { getEditorContent } from '../services/editorService';
import { useToast } from '../hooks/useToast';
import { CONTENT_STATUS } from '../utils/constants';
import { extractErrorMessage, formatDateTime, truncateText } from '../utils/formatters';
import StatusBadge from '../components/StatusBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';

export default function RejectedContentPage() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadRejected = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getEditorContent(CONTENT_STATUS.REJECTED);
      setItems(data.items || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to fetch rejected content.'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadRejected();
  }, [loadRejected]);

  if (loading) {
    return <LoadingSpinner label="Loading rejected content..." />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Rejected Content</h1>
        <p className="mt-1 text-sm text-slate-500">
          Submissions returned to authors with editorial feedback awaiting revision and resubmission.
        </p>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No rejected content"
          description="Rejected submissions will appear here along with the reason provided to the author."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {items.map((item) => (
            <article
              key={item._id}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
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

                  <p className="mt-1.5 text-sm text-slate-600">{truncateText(item.body, 150)}</p>

                  {item.rejectionReason && (
                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                      <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold">Rejection Reason: </span>
                        {item.rejectionReason}
                      </div>
                    </div>
                  )}

                  <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-slate-400">
                    <span>
                      Author: <strong className="text-slate-600">{item.author?.name}</strong>
                    </span>
                    {item.rejectedBy?.name && (
                      <span>
                        Rejected by:{' '}
                        <strong className="text-slate-600">{item.rejectedBy.name}</strong>
                      </span>
                    )}
                    <span>Rejected {formatDateTime(item.rejectedAt || item.updatedAt)}</span>
                  </div>
                </div>

                <Link
                  to={`/content/${item._id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
                >
                  <Eye className="h-3.5 w-3.5" />
                  View Details
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
