import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  FileEdit,
  Send,
  CheckCircle2,
  XCircle,
  Plus,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { getMyContent } from '../services/contentService';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage, formatDateShort, truncateText } from '../utils/formatters';
import { CONTENT_STATUS } from '../utils/constants';
import StatsCard from '../components/StatsCard';
import StatusBadge from '../components/StatusBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';

export default function AuthorDashboardPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({
    total: 0,
    DRAFT: 0,
    SUBMITTED: 0,
    PUBLISHED: 0,
    REJECTED: 0,
  });
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getMyContent();
      setItems(data.items || []);
      if (data.counts) {
        setCounts(data.counts);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load author dashboard.'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return <LoadingSpinner label="Loading your author dashboard..." />;
  }

  const recentItems = items.slice(0, 6);

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Welcome back, {user?.name}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage your drafts, track editorial reviews, and view published articles.
          </p>
        </div>

        <Link
          to="/author/create"
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors"
        >
          <Plus className="h-4 w-4" />
          Create Content
        </Link>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatsCard title="Total Content" value={counts.total} icon={FileText} accent="blue" />
        <StatsCard title="Drafts" value={counts.DRAFT} icon={FileEdit} accent="slate" />
        <StatsCard title="Submitted" value={counts.SUBMITTED} icon={Send} accent="indigo" />
        <StatsCard title="Published" value={counts.PUBLISHED} icon={CheckCircle2} accent="emerald" />
        <StatsCard title="Rejected" value={counts.REJECTED} icon={XCircle} accent="rose" />
      </div>

      {/* Recent Content */}
      <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recent Content</h2>
            <p className="text-xs text-slate-500">Your latest content across all workflow stages</p>
          </div>
          <Link
            to="/author/content"
            className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-700"
          >
            View all
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {recentItems.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No content yet"
              description="Create your first draft to begin the editorial publishing workflow."
              action={
                <Link
                  to="/author/create"
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  <Plus className="h-4 w-4" />
                  Create Draft
                </Link>
              }
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentItems.map((item) => {
              const isEditable =
                item.status === CONTENT_STATUS.DRAFT || item.status === CONTENT_STATUS.REJECTED;
              const isPublished = item.status === CONTENT_STATUS.PUBLISHED;

              return (
                <div
                  key={item._id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-6 py-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link
                        to={`/content/${item._id}`}
                        className="text-sm font-semibold text-slate-900 hover:text-blue-600 truncate"
                      >
                        {item.title}
                      </Link>
                      <StatusBadge status={item.status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500 line-clamp-1">
                      {truncateText(item.body, 110)}
                    </p>
                    {item.status === CONTENT_STATUS.REJECTED && item.rejectionReason && (
                      <p className="mt-1.5 text-xs font-medium text-rose-600">
                        Reason: {truncateText(item.rejectionReason, 95)}
                      </p>
                    )}
                    <p className="mt-1 text-[11px] text-slate-400">
                      Updated {formatDateShort(item.updatedAt)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      to={`/content/${item._id}`}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {isPublished ? (
                        <span className="inline-flex items-center gap-1">
                          <Lock className="h-3 w-3 text-emerald-600" />
                          View Read-Only
                        </span>
                      ) : (
                        'View'
                      )}
                    </Link>

                    {isEditable && (
                      <Link
                        to={`/author/edit/${item._id}`}
                        className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        Edit
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
