import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Info } from 'lucide-react';
import { getContentById, submitContent, updateContent } from '../services/contentService';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/formatters';
import { CONTENT_STATUS } from '../utils/constants';
import ContentForm from '../components/ContentForm';
import ImmutabilityBanner from '../components/ImmutabilityBanner';
import LoadingSpinner from '../components/LoadingSpinner';
import StatusBadge from '../components/StatusBadge';

export default function EditContentPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [content, setContent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const data = await getContentById(id);
        if (active) setContent(data.content);
      } catch (err) {
        toast.error(extractErrorMessage(err, 'Unable to load content.'));
        if (active) navigate('/author/content');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id, navigate, toast]);

  if (loading) {
    return <LoadingSpinner label="Loading content editor..." />;
  }

  if (!content) {
    return null;
  }

  const isPublished = content.status === CONTENT_STATUS.PUBLISHED;
  const isSubmitted = content.status === CONTENT_STATUS.SUBMITTED;
  const isRejected = content.status === CONTENT_STATUS.REJECTED;

  async function handleSaveChanges(payload) {
    setSaving(true);
    try {
      const res = await updateContent(id, payload);
      setContent(res.content);
      toast.success('Changes saved.');
      navigate('/author/content');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save changes.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitForReview(payload) {
    setSubmitting(true);
    try {
      await updateContent(id, payload);
      await submitContent(id);
      toast.success('Content updated and submitted for editorial review.');
      navigate('/author/content');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to submit content.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          <div className="mt-2 flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Edit Content</h1>
            <StatusBadge status={content.status} />
          </div>
        </div>
      </div>

      {isPublished ? (
        <div className="space-y-4">
          <ImmutabilityBanner
            publishedAt={content.publishedAt}
            publishedBy={content.publishedBy}
          />
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold text-slate-900">{content.title}</h2>
            <div className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
              {content.body}
            </div>
            <div className="mt-6 border-t border-slate-100 pt-4">
              <Link
                to={`/content/${content._id}`}
                className="inline-flex items-center rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Open Read-Only View
              </Link>
            </div>
          </div>
        </div>
      ) : isSubmitted ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-blue-900">
            <Info className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold">Currently Under Editorial Review</p>
              <p className="mt-0.5 text-blue-800">
                Submitted content cannot be edited while an editor is reviewing it.
              </p>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold text-slate-900">{content.title}</h2>
            <div className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
              {content.body}
            </div>
          </div>
        </div>
      ) : (
        <ContentForm
          initialTitle={content.title}
          initialBody={content.body}
          isEditing
          isRejected={isRejected}
          rejectionReason={content.rejectionReason}
          saving={saving}
          submitting={submitting}
          onSaveDraft={handleSaveChanges}
          onSubmitForReview={handleSubmitForReview}
          onCancel={() => navigate('/author/content')}
        />
      )}
    </div>
  );
}
