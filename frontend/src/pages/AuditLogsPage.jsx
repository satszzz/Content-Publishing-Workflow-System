import { useCallback, useEffect, useState } from 'react';
import { ShieldAlert, Settings, Save } from 'lucide-react';
import { getAuditLogs, getWorkflowConfig, updateWorkflowConfig } from '../services/editorService';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage, formatDateTime } from '../utils/formatters';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';

const ENTITY_FILTERS = ['ALL', 'CONTENT', 'AUTH', 'USER', 'CONFIG'];

export default function AuditLogsPage() {
  const toast = useToast();
  const [logs, setLogs] = useState([]);
  const [entityFilter, setEntityFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);

  const [maxDrafts, setMaxDrafts] = useState(50);
  const [minReasonLen, setMinReasonLen] = useState(3);
  const [savingConfig, setSavingConfig] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [logsRes, cfgRes] = await Promise.all([
        getAuditLogs(entityFilter),
        getWorkflowConfig(),
      ]);
      setLogs(logsRes.items || []);
      if (cfgRes.config) {
        setMaxDrafts(cfgRes.config.maxDraftsPerAuthor);
        setMinReasonLen(cfgRes.config.minRejectionReasonLength);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load audit logs and settings.'));
    } finally {
      setLoading(false);
    }
  }, [entityFilter, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleSaveConfig(e) {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const res = await updateWorkflowConfig({
        maxDraftsPerAuthor: Number(maxDrafts),
        minRejectionReasonLength: Number(minReasonLen),
      });
      setMaxDrafts(res.config.maxDraftsPerAuthor);
      setMinReasonLen(res.config.minRejectionReasonLength);
      toast.success('Workflow rules updated.');
      await loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update workflow settings.'));
    } finally {
      setSavingConfig(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Audit Trail & Workflow Rules
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Append-only security & publishing audit log alongside live workflow configuration.
        </p>
      </div>

      {/* Workflow Config Card */}
      <form
        onSubmit={handleSaveConfig}
        className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Settings className="h-4 w-4 text-blue-600" />
          Workflow Configuration
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-600">
              Max Drafts per Author
            </label>
            <input
              type="number"
              min={1}
              max={1000}
              value={maxDrafts}
              onChange={(e) => setMaxDrafts(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">
              Min Rejection Reason Length
            </label>
            <input
              type="number"
              min={3}
              max={500}
              value={minReasonLen}
              onChange={(e) => setMinReasonLen(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <button
              type="submit"
              disabled={savingConfig}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {savingConfig ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </div>
      </form>

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-2">
        {ENTITY_FILTERS.map((filterKey) => (
          <button
            key={filterKey}
            type="button"
            onClick={() => setEntityFilter(filterKey)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              entityFilter === filterKey
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {filterKey}
          </button>
        ))}
      </div>

      {/* Audit Log Table */}
      {loading ? (
        <LoadingSpinner label="Loading append-only audit logs..." />
      ) : logs.length === 0 ? (
        <EmptyState
          title="No audit events found"
          description="Authentication, publishing, and immutability-block events appear here automatically."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log._id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                      {formatDateTime(log.at)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold ${
                          log.action === 'IMMUTABILITY_BLOCKED' || log.action === 'LOGIN_FAILED'
                            ? 'bg-rose-50 text-rose-700'
                            : log.action === 'CONTENT_PUBLISHED'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        {log.action === 'IMMUTABILITY_BLOCKED' && (
                          <ShieldAlert className="h-3 w-3" />
                        )}
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {log.actor?.email || 'SYSTEM'}{' '}
                      <span className="text-slate-400">({log.actor?.role})</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-600">
                      {log.entityType}: {log.entityId}
                    </td>
                    <td className="px-4 py-3 text-slate-500 max-w-xs truncate">
                      {log.details ? JSON.stringify(log.details) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
