import { useState, useEffect } from 'react';
import { Save, Send, Eye, Edit3, AlertTriangle } from 'lucide-react';
import { countWords } from '../utils/formatters';

export default function ContentForm({
  initialTitle = '',
  initialBody = '',
  isEditing = false,
  isRejected = false,
  rejectionReason = '',
  saving = false,
  submitting = false,
  onSaveDraft,
  onSubmitForReview,
  onCancel,
}) {
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState(initialBody);
  const [previewMode, setPreviewMode] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    setTitle(initialTitle);
    setBody(initialBody);
  }, [initialTitle, initialBody]);

  function validate() {
    const nextErrors = {};
    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();

    if (trimmedTitle.length < 3) {
      nextErrors.title = 'Title must be at least 3 characters long.';
    } else if (trimmedTitle.length > 200) {
      nextErrors.title = 'Title cannot exceed 200 characters.';
    }

    if (trimmedBody.length < 10) {
      nextErrors.body = 'Content body must be at least 10 characters long.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  function handleSave(e) {
    e.preventDefault();
    if (!validate()) return;
    onSaveDraft({ title: title.trim(), body: body.trim() });
  }

  function handleSubmitReview() {
    if (!validate()) return;
    onSubmitForReview({ title: title.trim(), body: body.trim() });
  }

  const busy = saving || submitting;
  const wordCount = countWords(body);

  return (
    <div className="space-y-5">
      {isRejected && rejectionReason && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/90 p-4 text-rose-900">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold">Editor Feedback — Revision Requested</p>
              <p className="mt-1 text-sm text-rose-800 whitespace-pre-line">{rejectionReason}</p>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSave} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
        <div>
          <label htmlFor="content-title" className="block text-sm font-semibold text-slate-800">
            Title <span className="text-rose-500">*</span>
          </label>
          <input
            id="content-title"
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (errors.title) setErrors((prev) => ({ ...prev, title: '' }));
            }}
            placeholder="Enter a clear, descriptive article title..."
            disabled={busy}
            className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50"
          />
          <div className="mt-1.5 flex items-center justify-between text-xs">
            <span className="text-rose-600 font-medium">{errors.title || ''}</span>
            <span className="text-slate-400">{title.trim().length} / 200 characters</span>
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <label htmlFor="content-body" className="block text-sm font-semibold text-slate-800">
              Content Body <span className="text-rose-500">*</span>
            </label>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setPreviewMode(false)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                  !previewMode
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Edit3 className="h-3.5 w-3.5" />
                Write
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode(true)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                  previewMode
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                Preview
              </button>
            </div>
          </div>

          {!previewMode ? (
            <textarea
              id="content-body"
              rows={13}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                if (errors.body) setErrors((prev) => ({ ...prev, body: '' }));
              }}
              placeholder="Write your full article content here. Use clear paragraphs and structured thoughts..."
              disabled={busy}
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50"
            />
          ) : (
            <div className="min-h-[300px] rounded-xl border border-slate-200 bg-slate-50/70 p-5">
              <h2 className="text-xl font-bold text-slate-900">
                {title.trim() || 'Untitled Draft'}
              </h2>
              <div className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {body.trim() || 'Nothing written yet.'}
              </div>
            </div>
          )}

          <div className="mt-1.5 flex items-center justify-between text-xs">
            <span className="text-rose-600 font-medium">{errors.body || ''}</span>
            <span className="text-slate-400">
              {wordCount} {wordCount === 1 ? 'word' : 'words'} · {body.trim().length} characters
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-60 transition-colors"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Save Draft'}
            </button>

            <button
              type="button"
              onClick={handleSubmitReview}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60 transition-colors"
            >
              <Send className="h-4 w-4" />
              {submitting
                ? 'Submitting...'
                : isRejected
                ? 'Save & Resubmit'
                : 'Submit for Review'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
