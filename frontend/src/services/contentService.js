import api from './api';

export async function createContent(payload) {
  const { data } = await api.post('/content', payload);
  return data;
}

export async function getMyContent(status = '') {
  const params = status && status !== 'ALL' ? { status } : {};
  const { data } = await api.get('/content/my', { params });
  return data;
}

export async function getContentById(id) {
  const { data } = await api.get(`/content/${id}`);
  return data;
}

export async function updateContent(id, payload) {
  const { data } = await api.put(`/content/${id}`, payload);
  return data;
}

export async function deleteContent(id) {
  const { data } = await api.delete(`/content/${id}`);
  return data;
}

export async function submitContent(id) {
  const { data } = await api.patch(`/content/${id}/submit`);
  return data;
}
