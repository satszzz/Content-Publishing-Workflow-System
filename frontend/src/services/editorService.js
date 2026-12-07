import api from './api';

export async function getEditorSubmissions() {
  const { data } = await api.get('/editor/submissions');
  return data;
}

export async function getEditorContent(status = '') {
  const params = status && status !== 'ALL' ? { status } : {};
  const { data } = await api.get('/editor/content', { params });
  return data;
}

export async function publishContent(id) {
  const { data } = await api.patch(`/editor/content/${id}/publish`);
  return data;
}

export async function rejectContent(id, rejectionReason) {
  const { data } = await api.patch(`/editor/content/${id}/reject`, { rejectionReason });
  return data;
}

export async function getAuditLogs(entityType = '') {
  const params = entityType && entityType !== 'ALL' ? { entityType } : {};
  const { data } = await api.get('/editor/audit-logs', { params });
  return data;
}

export async function getWorkflowConfig() {
  const { data } = await api.get('/editor/config');
  return data;
}

export async function updateWorkflowConfig(payload) {
  const { data } = await api.put('/editor/config', payload);
  return data;
}
