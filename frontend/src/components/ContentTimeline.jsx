import { History, ArrowRight } from 'lucide-react';
import { formatDateTime } from '../utils/formatters';

const ACTION_STYLES = {
  CREATED: 'bg-slate-100 text-slate-700',
  EDITED: 'bg-slate-100 text-slate-700',
  SUBMITTED: 'bg-blue-50 text-blue-700',
  RESUBMITTED: 'bg-indigo-50 text-indigo-700',
  PUBLISHED: 'bg-emerald-50 text-emerald-700',
  REJECTED: 'bg-rose-50 text-rose-700',
};

export default function ContentTimeline({ history = [] }) {
  if (!history || history.length === 0) {
    return null;
  }

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3.5">
        <History className="h-4 w-4 text-blue-600" />
        <h2 className="text-sm font-semibold text-slate-900">Workflow History</h2>
        <span className="ml-auto text-xs text-slate-400">{history.length} events</span>
      </div>

      <ol className="mt-4 space-y-4">
        {history.map((entry, idx) => (
          <li key={`${entry.action}-${entry.at}-${idx}`} className="flex items-start gap-3">
            <div className="mt-1 h-2.5 w-2.5 rounded-full bg-blue-600 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                    ACTION_STYLES[entry.action] || 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {entry.action}
                </span>
                {entry.fromStatus && entry.fromStatus !== entry.toStatus && (
                  <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                    {entry.fromStatus}
                    <ArrowRight className="h-3 w-3" />
                    <strong className="text-slate-700">{entry.toStatus}</strong>
                  </span>
                )}
                <span className="text-xs text-slate-400 ml-auto">
                  {formatDateTime(entry.at)}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                By <strong className="text-slate-800">{entry.performedBy?.name || 'System'}</strong>{' '}
                ({entry.performedBy?.role || 'SYSTEM'})
                {entry.remarks ? ` — ${entry.remarks}` : ''}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
