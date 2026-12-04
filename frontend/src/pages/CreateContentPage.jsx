import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { createContent, submitContent } from '../services/contentService';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/formatters';
import ContentForm from '../components/ContentForm';

export default function CreateContentPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSaveDraft(payload) {
    setSaving(true);
    try {
      await createContent(payload);
      toast.success('Draft saved successfully.');
      navigate('/author/content');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save draft.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitForReview(payload) {
    setSubmitting(true);
    try {
      const created = await createContent(payload);
      await submitContent(created.content._id);
      toast.success('Content created and submitted for editorial review.');
      navigate('/author/content');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to submit content.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">Create Content</h1>
        <p className="mt-1 text-sm text-slate-500">
          Write your article and either save it as a draft or submit it directly to editors.
        </p>
      </div>

      <ContentForm
        saving={saving}
        submitting={submitting}
        onSaveDraft={handleSaveDraft}
        onSubmitForReview={handleSubmitForReview}
        onCancel={() => navigate('/author/dashboard')}
      />
    </div>
  );
}
