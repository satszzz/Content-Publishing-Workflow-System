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
