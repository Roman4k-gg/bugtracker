const BASE = import.meta.env.VITE_API_URL || '/api';

export const getToken = () => localStorage.getItem('bt_token') || '';

export const getUser = () => {
  try {
    return JSON.parse(localStorage.getItem('bt_user') || 'null');
  } catch {
    return null;
  }
};

export const setSession = (tok, user) => {
  localStorage.setItem('bt_token', tok);
  localStorage.setItem('bt_user', JSON.stringify(user));
};

export const clearSession = () => {
  localStorage.removeItem('bt_token');
  localStorage.removeItem('bt_user');
};

async function req(path, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (getToken()) headers.Authorization = `Bearer ${getToken()}`;
  if (!(opts.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${BASE}${path}`, { ...opts, headers });
  if (res.status === 401 && !path.startsWith('/auth/')) {
    clearSession();
    window.location.href = '/login';
    throw new Error('Требуется вход');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Ошибка ${res.status}`);
  return data;
}

const post = (url, body) =>
  req(url, { method: 'POST', body: body ? JSON.stringify(body) : undefined });

export const api = {
  login: (b) => post('/auth/login', b),
  register: (b) => post('/auth/register', b),
  listProjects: () => req('/projects'),
  createProject: (b) => post('/projects', b),
  getProject: (id) => req(`/projects/${id}`),
  listMembers: (pid) => req(`/projects/${pid}/members`),
  inviteMember: (pid, b) => post(`/projects/${pid}/members`, b),
  updateMemberRole: (pid, mid, role) =>
    req(`/projects/${pid}/members/${mid}`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
  listSoftware: (pid) => req(`/projects/${pid}/software`),
  addSoftware: (pid, b) => post(`/projects/${pid}/software`, b),
  listVersions: (pid) => req(`/projects/${pid}/versions`),
  addVersion: (pid, b) => post(`/projects/${pid}/versions`, b),
  updateVersionStatus: (vid, status) =>
    req(`/versions/${vid}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  listNotifications: () => req('/notifications'),
  readNotifications: () => post('/notifications/read-all'),
  listBugs: (pid, f = {}) => {
    const q = new URLSearchParams();
    if (f.onlyOpen) q.set('only_open', 'true');
    if (f.status) q.set('status', f.status);
    if (f.priority) q.set('priority', f.priority);
    if (f.assignee_id) q.set('assignee_id', f.assignee_id);
    if (f.version_id) q.set('version_id', f.version_id);
    if (f.search) q.set('search', f.search);
    return req(`/projects/${pid}/bugs?${q}`);
  },
  createBug: (b) => post('/bugs', b),
  getBug: (id) => req(`/bugs/${id}`),
  triageBug: (id, b) => post(`/bugs/${id}/triage`, b),
  takeBug: (id) => post(`/bugs/${id}/take`),
  submitFix: (id, b) => post(`/bugs/${id}/fix`, b),
  verifyBug: (id, b) => post(`/bugs/${id}/verify`, b),
  addComment: (id, text) => post(`/bugs/${id}/comments`, { text }),
  uploadAttachment: (id, file) => {
    const fd = new FormData();
    fd.append('file', file);
    return req(`/bugs/${id}/attachments`, { method: 'POST', body: fd });
  },
  attachmentUrl: (id) =>
    `${BASE}/attachments/${id}?token=${encodeURIComponent(getToken())}`,
};
