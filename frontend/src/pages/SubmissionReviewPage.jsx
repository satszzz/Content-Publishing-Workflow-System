import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, XCircle, Eye, Calendar, User as UserIcon } from 'lucide-react';
import { getContentById } from '../services/contentService';
import { getEditorSubmissions, publishContent, rejectContent } from '../services/editorService';
import { useToast } from '../hooks/useToast';
import { CONTENT_STATUS } from '../utils/constants';
import {
  countWords,
  extractErrorMessage,
  formatDateTime,
  truncateText,
} from '../utils/formatters';
import StatusBadge from '../components/StatusBadge';
import ImmutabilityBanner from '../components/ImmutabilityBanner';
import ContentTimeline from '../components/ContentTimeline';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import ConfirmModal from '../components/ConfirmModal';
import RejectModal from '../components/RejectModal';

export default function SubmissionReviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [submissions, setSubmissions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [publishTarget, setPublishTarget] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [processing, setProcessing] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (id) {
        const data = await getContentById(id);
        setSelected(data.content);
      } else {
        const data = await getEditorSubmissions();
        setSubmissions(data.items || []);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load submission data.'));
      if (id) navigate('/editor/submissions');
    } finally {
      setLoading(false);
    }
  }, [id, navigate, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handlePublish() {
    if (!publishTarget) return;
    setProcessing(true);
    try {
      await publishContent(publishTarget._id);
      toast.success('Submission published and permanently locked as read-only.');
      setPublishTarget(null);
      if (id) {
        await loadData();
      } else {
        await loadData();
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to publish submission.'));
    } finally {
      setProcessing(false);
    }
  }

  async function handleReject(reason) {
    if (!rejectTarget) return;
    setProcessing(true);
    try {
      await rejectContent(rejectTarget._id, reason);
      toast.success('Submission rejected and returned to author.');
      setRejectTarget(null);
      if (id) {
        await loadData();
      } else {
        await loadData();
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to reject submission.'));
    } finally {
      setProcessing(false);
    }
  }

  if (loading) {
    return <LoadingSpinner label={id ? 'Loading submission for review...' : 'Loading pending submissions...'} />;
  }

  if (id && selected) {
    const isSubmitted = selected.status === CONTENT_STATUS.SUBMITTED;
    const isPublished = selected.status === CONTENT_STATUS.PUBLISHED;

    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate('/editor/submissions')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Submissions Queue
          </button>

          {isSubmitted && (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setPublishTarget(selected)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
              >
                <CheckCircle2 className="h-4 w-4" />
                Publish Content
              </button>
              <button
                type="button"
                onClick={() => setRejectTarget(selected)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-rose-700"
              >
                <XCircle className="h-4 w-4" />
                Reject Content
              </button>
            </div>
          )}
        </div>

        {isPublished && (
          <ImmutabilityBanner
            publishedAt={selected.publishedAt}
            publishedBy={selected.publishedBy}
          />
        )}

        {selected.status === CONTENT_STATUS.REJECTED && selected.rejectionReason && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <p className="font-semibold text-rose-900">Rejected with feedback:</p>
            <p className="mt-1">{selected.rejectionReason}</p>
          </div>
        )}

        <article className="rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            {selected.contentNo && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-600">
                {selected.contentNo}
              </span>
            )}
            <StatusBadge status={selected.status} />
            <span className="text-xs text-slate-400">{countWords(selected.body)} words</span>
          </div>

          <h1 className="mt-4 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {selected.title}
          </h1>

          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-slate-100 pb-5 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <UserIcon className="h-3.5 w-3.5 text-slate-400" />
              Author: <strong className="text-slate-700">{selected.author?.name}</strong> (
              {selected.author?.email})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              Submitted: {formatDateTime(selected.submittedAt || selected.updatedAt)}
            </span>
          </div>

          <div className="mt-6 whitespace-pre-wrap text-base leading-relaxed text-slate-800">
            {selected.body}
          </div>
        </article>

        <ContentTimeline history={selected.history} />

        <ConfirmModal
          isOpen={Boolean(publishTarget)}
          title="Publish Content"
          message={`Are you sure you want to publish "${publishTarget?.title}"? Published content becomes permanently read-only and cannot be edited or deleted by anyone.`}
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Submissions Queue</h1>
        <p className="mt-1 text-sm text-slate-500">
          Review pending submissions from authors and decide whether to publish or request revisions.
        </p>
      </div>

      {submissions.length === 0 ? (
        <EmptyState
          title="All caught up!"
          description="There are no pending content submissions waiting for editorial review."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {submissions.map((item) => (
            <div
              key={item._id}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      to={`/editor/review/${item._id}`}
                      className="text-base font-semibold text-slate-900 hover:text-blue-600"
                    >
                      {item.title}
                    </Link>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="mt-1.5 text-sm text-slate-600">
                    {truncateText(item.body, 175)}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-slate-400">
                    <span>
                      Author: <strong className="text-slate-600">{item.author?.name}</strong>
                    </span>
                    <span>Submitted {formatDateTime(item.submittedAt || item.updatedAt)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Link
                    to={`/editor/review/${item._id}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Open Review
                  </Link>
                  <button
                    type="button"
                    onClick={() => setPublishTarget(item)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Publish
                  </button>
                  <button
                    type="button"
                    onClick={() => setRejectTarget(item)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(publishTarget)}
        title="Publish Content"
        message={`Publishing "${publishTarget?.title}" locks it permanently in read-only mode. Proceed?`}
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
