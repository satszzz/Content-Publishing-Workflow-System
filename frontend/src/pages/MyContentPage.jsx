import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Send, Trash2, Edit, Eye, Lock } from 'lucide-react';
import { deleteContent, getMyContent, submitContent } from '../services/contentService';
import { useToast } from '../hooks/useToast';
import { CONTENT_STATUS } from '../utils/constants';
import { extractErrorMessage, formatDateShort, truncateText } from '../utils/formatters';
import StatusBadge from '../components/StatusBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import ConfirmModal from '../components/ConfirmModal';

const FILTER_TABS = [
  { key: 'ALL', label: 'All' },
  { key: CONTENT_STATUS.DRAFT, label: 'Drafts' },
  { key: CONTENT_STATUS.SUBMITTED, label: 'Submitted' },
  { key: CONTENT_STATUS.PUBLISHED, label: 'Published' },
  { key: CONTENT_STATUS.REJECTED, label: 'Rejected' },
];

export default function MyContentPage() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({ total: 0, DRAFT: 0, SUBMITTED: 0, PUBLISHED: 0, REJECTED: 0 });
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const [confirmState, setConfirmState] = useState({
    isOpen: false,
    type: null,
    item: null,
  });
  const [actionLoading, setActionLoading] = useState(false);

  const loadContent = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getMyContent(activeFilter);
      setItems(data.items || []);
      if (data.counts) {
        setCounts(data.counts);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to fetch your content.'));
    } finally {
      setLoading(false);
    }
  }, [activeFilter, toast]);

  useEffect(() => {
    loadContent();
  }, [loadContent]);

  const filteredItems = items.filter((item) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      item.title.toLowerCase().includes(q) ||
      item.body.toLowerCase().includes(q)
    );
  });

  async function handleConfirmAction() {
    if (!confirmState.item) return;
    setActionLoading(true);
    try {
      if (confirmState.type === 'delete') {
        await deleteContent(confirmState.item._id);
        toast.success('Content deleted successfully.');
      } else if (confirmState.type === 'submit') {
        await submitContent(confirmState.item._id);
        toast.success('Content submitted for editorial review.');
      }
      setConfirmState({ isOpen: false, type: null, item: null });
      await loadContent();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Action failed.'));
    } finally {
      setActionLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Content</h1>
          <p className="mt-1 text-sm text-slate-500">
            Browse, edit, submit, or track the publication status of your articles.
          </p>
        </div>

        <Link
          to="/author/create"
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors"
        >
          <Plus className="h-4 w-4" />
          New Draft
        </Link>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap gap-1.5">
          {FILTER_TABS.map((tab) => {
            const countValue = tab.key === 'ALL' ? counts.total : counts[tab.key] || 0;
            const active = activeFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveFilter(tab.key)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {tab.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    active ? 'bg-blue-500 text-white' : 'bg-white text-slate-600'
                  }`}
                >
                  {countValue}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title or text..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading your content..." />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          title="No matching content found"
          description={
            activeFilter === 'ALL'
              ? 'Start writing by creating a new content draft.'
              : `You currently have no content with status "${activeFilter}".`
          }
          action={
            activeFilter === 'ALL' && (
              <Link
                to="/author/create"
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
                Create Draft
              </Link>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredItems.map((item) => {
            const isEditable =
              item.status === CONTENT_STATUS.DRAFT || item.status === CONTENT_STATUS.REJECTED;
            const isPublished = item.status === CONTENT_STATUS.PUBLISHED;

            return (
              <article
                key={item._id}
                className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      {item.contentNo && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                          {item.contentNo}
                        </span>
                      )}
                      <Link
                        to={`/content/${item._id}`}
                        className="text-base font-semibold text-slate-900 hover:text-blue-600"
                      >
                        {item.title}
                      </Link>
                      <StatusBadge status={item.status} />
                    </div>

                    <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                      {truncateText(item.body, 180)}
                    </p>

                    {item.status === CONTENT_STATUS.REJECTED && item.rejectionReason && (
                      <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                        <span className="font-semibold">Editor Rejection Reason: </span>
                        {item.rejectionReason}
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-400">
                      <span>Created {formatDateShort(item.createdAt)}</span>
                      <span>Updated {formatDateShort(item.updatedAt)}</span>
                      {item.submittedAt && <span>Submitted {formatDateShort(item.submittedAt)}</span>}
                      {item.publishedAt && (
                        <span className="text-emerald-600 font-medium">
                          Published {formatDateShort(item.publishedAt)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link
                      to={`/content/${item._id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {isPublished ? <Lock className="h-3.5 w-3.5 text-emerald-600" /> : <Eye className="h-3.5 w-3.5" />}
                      {isPublished ? 'Read-Only' : 'Details'}
                    </Link>

                    {isEditable && (
                      <>
                        <Link
                          to={`/author/edit/${item._id}`}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <Edit className="h-3.5 w-3.5" />
                          Edit
                        </Link>
                        <button
                          type="button"
                          onClick={() => setConfirmState({ isOpen: true, type: 'submit', item })}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          <Send className="h-3.5 w-3.5" />
                          {item.status === CONTENT_STATUS.REJECTED ? 'Resubmit' : 'Submit'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmState({ isOpen: true, type: 'delete', item })}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={confirmState.type === 'delete' ? 'Delete Content' : 'Submit for Editorial Review'}
        message={
          confirmState.type === 'delete'
            ? `Are you sure you want to permanently delete "${confirmState.item?.title}"?`
            : `Submit "${confirmState.item?.title}" to editors for review? Once submitted, you cannot edit it unless an editor requests revisions.`
        }
        confirmLabel={confirmState.type === 'delete' ? 'Delete' : 'Submit Now'}
        variant={confirmState.type === 'delete' ? 'danger' : 'primary'}
        loading={actionLoading}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmState({ isOpen: false, type: null, item: null })}
      />
    </div>
  );
}
