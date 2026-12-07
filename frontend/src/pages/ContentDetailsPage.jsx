import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  User as UserIcon,
  Edit,
  Send,
  Trash2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import { deleteContent, getContentById, submitContent } from '../services/contentService';
import { publishContent, rejectContent } from '../services/editorService';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { CONTENT_STATUS, ROLES } from '../utils/constants';
import { extractErrorMessage, formatDateTime, countWords } from '../utils/formatters';
import StatusBadge from '../components/StatusBadge';
import ImmutabilityBanner from '../components/ImmutabilityBanner';
import ContentTimeline from '../components/ContentTimeline';
import LoadingSpinner from '../components/LoadingSpinner';
import ConfirmModal from '../components/ConfirmModal';
import RejectModal from '../components/RejectModal';

export default function ContentDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [content, setContent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [confirmAction, setConfirmAction] = useState(null); // 'submit' | 'delete' | 'publish' | null
  const [rejectOpen, setRejectOpen] = useState(false);
  const [processing, setProcessing] = useState(false);

  const loadContent = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getContentById(id);
      setContent(data.content);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load content details.'));
      navigate(user?.role === ROLES.EDITOR ? '/editor/dashboard' : '/author/dashboard');
    } finally {
      setLoading(false);
    }
  }, [id, navigate, toast, user?.role]);

  useEffect(() => {
    loadContent();
  }, [loadContent]);

  if (loading) {
    return <LoadingSpinner label="Loading content details..." />;
  }

  if (!content) {
    return null;
  }

  const isAuthor = user?.role === ROLES.AUTHOR;
  const isEditor = user?.role === ROLES.EDITOR;
  const isPublished = content.status === CONTENT_STATUS.PUBLISHED;
  const isSubmitted = content.status === CONTENT_STATUS.SUBMITTED;
  const isRejected = content.status === CONTENT_STATUS.REJECTED;
  const isEditableByAuthor =
    isAuthor && (content.status === CONTENT_STATUS.DRAFT || content.status === CONTENT_STATUS.REJECTED);

  async function handleConfirmedAction() {
    setProcessing(true);
    try {
      if (confirmAction === 'submit') {
        await submitContent(content._id);
        toast.success('Content submitted for editorial review.');
        await loadContent();
      } else if (confirmAction === 'delete') {
        await deleteContent(content._id);
        toast.success('Content deleted.');
        navigate('/author/content');
        return;
      } else if (confirmAction === 'publish') {
        await publishContent(content._id);
        toast.success('Content published and locked as read-only.');
        await loadContent();
      }
      setConfirmAction(null);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to process action.'));
    } finally {
      setProcessing(false);
    }
  }

  async function handleRejectConfirm(reason) {
    setProcessing(true);
    try {
      await rejectContent(content._id, reason);
      toast.success('Content rejected with feedback.');
      setRejectOpen(false);
      await loadContent();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to reject content.'));
    } finally {
      setProcessing(false);
    }
  }

  const confirmCopy = {
    submit: {
      title: 'Submit for Review',
      message: `Submit "${content.title}" to editors? You won't be able to edit it while under review.`,
      label: 'Submit',
      variant: 'primary',
    },
    delete: {
      title: 'Delete Content',
      message: `Permanently delete "${content.title}"? This action cannot be undone.`,
      label: 'Delete',
      variant: 'danger',
    },
    publish: {
      title: 'Publish Content',
      message: `Publishing "${content.title}" will permanently lock it in read-only mode. Neither authors nor editors can modify it afterward.`,
      label: 'Publish & Lock',
      variant: 'success',
    },
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {isEditableByAuthor && (
            <>
              <Link
                to={`/author/edit/${content._id}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              >
                <Edit className="h-3.5 w-3.5" />
                Edit Content
              </Link>
              <button
                type="button"
                onClick={() => setConfirmAction('submit')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Send className="h-3.5 w-3.5" />
                {isRejected ? 'Resubmit' : 'Submit for Review'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction('delete')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </>
          )}

          {isEditor && isSubmitted && (
            <>
              <button
                type="button"
                onClick={() => setConfirmAction('publish')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
              >
                <CheckCircle2 className="h-4 w-4" />
                Publish
              </button>
              <button
                type="button"
                onClick={() => setRejectOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-700"
              >
                <XCircle className="h-4 w-4" />
                Reject
              </button>
            </>
          )}
        </div>
      </div>

      {isPublished && (
        <ImmutabilityBanner publishedAt={content.publishedAt} publishedBy={content.publishedBy} />
      )}

      {isRejected && content.rejectionReason && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-900">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold">Content Rejected</p>
              <p className="mt-1 text-rose-800 whitespace-pre-line">{content.rejectionReason}</p>
              {content.rejectedAt && (
                <p className="mt-1.5 text-xs text-rose-600">
                  Rejected {content.rejectedBy?.name ? `by ${content.rejectedBy.name} ` : ''}on{' '}
                  {formatDateTime(content.rejectedAt)}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <article className="rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          {content.contentNo && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-600">
              {content.contentNo}
            </span>
          )}
          <StatusBadge status={content.status} />
          <span className="text-xs text-slate-400">
            {countWords(content.body)} words
          </span>
        </div>

        <h1 className="mt-4 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          {content.title}
        </h1>

        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-slate-100 pb-5 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <UserIcon className="h-3.5 w-3.5 text-slate-400" />
            Author: <strong className="text-slate-700">{content.author?.name || 'Unknown'}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            Updated: {formatDateTime(content.updatedAt)}
          </span>
          {content.submittedAt && (
            <span>Submitted: {formatDateTime(content.submittedAt)}</span>
          )}
        </div>

        <div className="mt-6 whitespace-pre-wrap text-base leading-relaxed text-slate-800">
          {content.body}
        </div>
      </article>

      <ContentTimeline history={content.history} />

      <ConfirmModal
        isOpen={Boolean(confirmAction)}
        title={confirmCopy[confirmAction]?.title || ''}
        message={confirmCopy[confirmAction]?.message || ''}
        confirmLabel={confirmCopy[confirmAction]?.label || 'Confirm'}
        variant={confirmCopy[confirmAction]?.variant || 'primary'}
        loading={processing}
        onConfirm={handleConfirmedAction}
        onCancel={() => setConfirmAction(null)}
      />

      <RejectModal
        isOpen={rejectOpen}
        contentTitle={content.title}
        loading={processing}
        onConfirm={handleRejectConfirm}
        onCancel={() => setRejectOpen(false)}
      />
    </div>
  );
}
