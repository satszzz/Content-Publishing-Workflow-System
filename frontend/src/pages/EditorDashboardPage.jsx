import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ClipboardList,
  Clock,
  CheckCircle2,
  XCircle,
  Eye,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { getEditorContent, publishContent, rejectContent } from '../services/editorService';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { CONTENT_STATUS } from '../utils/constants';
import { extractErrorMessage, formatDateShort, truncateText } from '../utils/formatters';
import StatsCard from '../components/StatsCard';
import StatusBadge from '../components/StatusBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import ConfirmModal from '../components/ConfirmModal';
import RejectModal from '../components/RejectModal';

export default function EditorDashboardPage() {
  const { user } = useAuth();
  const toast = useToast();

  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({
    totalSubmissions: 0,
    SUBMITTED: 0,
    PUBLISHED: 0,
    REJECTED: 0,
  });
  const [loading, setLoading] = useState(true);
  const [publishTarget, setPublishTarget] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [processing, setProcessing] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getEditorContent();
      setItems(data.items || []);
      if (data.counts) {
        setCounts(data.counts);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load editor dashboard.'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handlePublish() {
    if (!publishTarget) return;
    setProcessing(true);
    try {
      await publishContent(publishTarget._id);
      toast.success('Content published and permanently locked.');
      setPublishTarget(null);
      await loadDashboard();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to publish content.'));
    } finally {
      setProcessing(false);
    }
  }

  async function handleReject(reason) {
    if (!rejectTarget) return;
    setProcessing(true);
    try {
      await rejectContent(rejectTarget._id, reason);
      toast.success('Submission rejected with reason.');
      setRejectTarget(null);
      await loadDashboard();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to reject content.'));
    } finally {
      setProcessing(false);
    }
  }

  if (loading) {
    return <LoadingSpinner label="Loading editorial dashboard..." />;
  }

  const recentSubmissions = items.slice(0, 8);

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Editorial Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Welcome, {user?.name}. Review pending submissions, publish approved articles, or request revisions.
          </p>
        </div>

        <Link
          to="/editor/submissions"
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors"
        >
          Review Pending Queue ({counts.SUBMITTED})
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatsCard
          title="Total Submissions"
          value={counts.totalSubmissions}
          icon={ClipboardList}
          accent="blue"
        />
        <StatsCard
          title="Pending Reviews"
          value={counts.SUBMITTED}
          icon={Clock}
          accent="indigo"
        />
        <StatsCard
          title="Published Content"
          value={counts.PUBLISHED}
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatsCard
          title="Rejected Content"
          value={counts.REJECTED}
          icon={XCircle}
          accent="rose"
        />
      </div>

      {/* Recent Submissions & Editorial Activity */}
      <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recent Submissions</h2>
            <p className="text-xs text-slate-500">
              Latest submissions and editorial decisions across all authors
            </p>
          </div>
          <Link
            to="/editor/submissions"
            className="text-sm font-semibold text-blue-600 hover:text-blue-700"
          >
            Pending Queue
          </Link>
        </div>

        {recentSubmissions.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No submissions yet"
              description="Submitted author articles will appear here for editorial review."
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentSubmissions.map((item) => {
              const isSubmitted = item.status === CONTENT_STATUS.SUBMITTED;
              const isPublished = item.status === CONTENT_STATUS.PUBLISHED;

              return (
                <div
                  key={item._id}
                  className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 px-6 py-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link
                        to={isSubmitted ? `/editor/review/${item._id}` : `/content/${item._id}`}
                        className="text-sm font-semibold text-slate-900 hover:text-blue-600"
                      >
                        {item.title}
                      </Link>
                      <StatusBadge status={item.status} />
                    </div>

                    <p className="mt-1 text-xs text-slate-500">
                      By <strong className="text-slate-700">{item.author?.name || 'Author'}</strong> ·{' '}
                      {truncateText(item.body, 100)}
                    </p>

                    {item.status === CONTENT_STATUS.REJECTED && item.rejectionReason && (
                      <p className="mt-1.5 text-xs font-medium text-rose-600">
                        Rejection Reason: {item.rejectionReason}
                      </p>
                    )}

                    <p className="mt-1 text-[11px] text-slate-400">
                      Submitted {formatDateShort(item.submittedAt || item.updatedAt)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link
                      to={isSubmitted ? `/editor/review/${item._id}` : `/content/${item._id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {isPublished ? (
                        <>
                          <Lock className="h-3.5 w-3.5 text-emerald-600" />
                          View
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          Review
                        </>
                      )}
                    </Link>

                    {isSubmitted && (
                      <>
                        <button
                          type="button"
                          onClick={() => setPublishTarget(item)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Publish
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejectTarget(item)}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmModal
        isOpen={Boolean(publishTarget)}
        title="Publish Submission"
        message={`Publishing "${publishTarget?.title}" will make it permanently read-only and immutable. Proceed?`}
        confirmLabel="Publish & Lock"
        variant="success"
        loading={processing}
        onConfirm={handlePublish}
        onCancel={() => setPublishTarget(null)}
      />

      <RejectModal
        isOpen={Boolean(rejectTarget)}
        contentTitle={rejectTarget?.title}
        loading={processing}
        onConfirm={handleReject}
        onCancel={() => setRejectTarget(null)}
      />
    </div>
  );
}
