import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../shared/api';
import {
  fmtDate,
  initials,
  PRIORITY_LABELS,
  PRIORITY_OPTIONS,
  SEVERITY_LABELS,
  STATUS_LABELS,
} from '../../shared/constants';
import Sidebar from '../workspace/Sidebar';

export const DEFAULT_FILTERS = {
  onlyOpen: true,
  status: '',
  priority: '',
  assignee_id: '',
  version_id: '',
  search: '',
};

export const loadFilters = (pid) => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(`bt_f_${pid}`) || '{}');
    return { ...DEFAULT_FILTERS, ...saved };
  } catch {
    return { ...DEFAULT_FILTERS };
  }
};

export default function BugsListPage({ user, onLogout }) {
  const { projectId } = useParams();
  const [project, setProject] = useState(null);
  const [bugs, setBugs] = useState([]);
  const [members, setMembers] = useState([]);
  const [versions, setVersions] = useState([]);
  const [filters, setFilters] = useState(() => loadFilters(projectId));
  const [err, setErr] = useState('');

  useEffect(() => {
    setFilters(loadFilters(projectId));
    Promise.all([
      api.getProject(projectId),
      api.listMembers(projectId),
      api.listVersions(projectId),
    ])
      .then(([p, m, v]) => {
        setProject(p);
        setMembers(m);
        setVersions(v);
      })
      .catch((ex) => setErr(ex.message));
  }, [projectId]);

  useEffect(() => {
    sessionStorage.setItem(`bt_f_${projectId}`, JSON.stringify(filters));
    api.listBugs(projectId, filters).then(setBugs).catch((ex) => setErr(ex.message));
  }, [projectId, filters]);

  const setF = (patch) => setFilters((prev) => ({ ...prev, ...patch }));
  const today = new Date().toISOString().slice(0, 10);
  const canCreate = project?.my_role === 'tester' || project?.my_role === 'lead';
  const devs = members.filter((m) => m.role === 'developer' && m.user_id);

  return (
    <div className="shell">
      <Sidebar user={user} onLogout={onLogout} project={project} />
      <div className="main">
        <div className="topbar">
          <div className="crumb">
            {project?.name} / <strong>Баги</strong>
          </div>
          {canCreate && (
            <Link className="btn btn-primary" to={`/projects/${projectId}/bugs/new`}>
              + Баг
            </Link>
          )}
        </div>

        <div className="content">
          <div className="page-head">
            <div>
              <h1>Баги</h1>
              <div className="sub">
                {project?.name} · {bugs.length} тикетов
              </div>
            </div>
            <div className="seg">
              <Link className="active" to={`/projects/${projectId}/bugs`}>Список</Link>
              <Link to={`/projects/${projectId}/kanban`}>Канбан</Link>
            </div>
          </div>
          {err && <div className="err-box">{err}</div>}

          <div className="between" style={{ marginBottom: 14 }}>
            <div className="pills">
              <button
                className={`pill ${
                  filters.onlyOpen && !filters.status && !filters.priority ? 'active' : ''
                }`}
                onClick={() => setFilters({ ...DEFAULT_FILTERS })}
              >
                Открытые
              </button>
              <button
                className={`pill ${filters.status === 'in_review' ? 'active' : ''}`}
                onClick={() =>
                  setF({
                    status: filters.status === 'in_review' ? '' : 'in_review',
                    onlyOpen: false,
                  })
                }
              >
                На проверке
              </button>
              <button
                className={`pill ${filters.status === 'in_progress' ? 'active' : ''}`}
                onClick={() =>
                  setF({
                    status: filters.status === 'in_progress' ? '' : 'in_progress',
                    onlyOpen: false,
                  })
                }
              >
                В работе
              </button>
              <button
                className={`pill ${filters.status === 'closed' ? 'active' : ''}`}
                onClick={() =>
                  setF({
                    status: filters.status === 'closed' ? '' : 'closed',
                    onlyOpen: false,
                  })
                }
              >
                Закрытые
              </button>
              <button
                className={`pill ${filters.priority === 'urgent' ? 'active' : ''}`}
                onClick={() =>
                  setF({ priority: filters.priority === 'urgent' ? '' : 'urgent' })
                }
              >
                Срочные
              </button>
              <select
                style={{ width: 'auto', padding: '4px 8px', fontSize: 12 }}
                value={filters.priority}
                onChange={(e) => setF({ priority: e.target.value })}
              >
                <option value="">Все приоритеты</option>
                {PRIORITY_OPTIONS.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
              <select
                style={{ width: 'auto', padding: '4px 8px', fontSize: 12 }}
                value={filters.assignee_id}
                onChange={(e) => setF({ assignee_id: e.target.value })}
              >
                <option value="">Ответственный</option>
                {devs.map((m) => (
                  <option key={m.user_id} value={m.user_id}>{m.full_name}</option>
                ))}
              </select>
              <select
                style={{ width: 'auto', padding: '4px 8px', fontSize: 12 }}
                value={filters.version_id}
                onChange={(e) => setF({ version_id: e.target.value })}
              >
                <option value="">Версия</option>
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>{v.number}</option>
                ))}
              </select>
            </div>
            <input
              style={{ width: 220 }}
              placeholder="ID или заголовок..."
              value={filters.search}
              onChange={(e) => setF({ search: e.target.value })}
            />
          </div>

          <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Заголовок</th>
                  <th>Статус</th>
                  <th>Приоритет</th>
                  <th>Серьёзность</th>
                  <th>Ответственный</th>
                  <th>Дедлайн</th>
                  <th>Версия</th>
                </tr>
              </thead>
              <tbody>
                {bugs.map((b) => {
                  const closed = b.status === 'closed' || b.status === 'rejected';
                  const overdue = b.deadline && b.deadline < today && !closed;
                  return (
                    <tr key={b.id}>
                      <td>
                        <Link to={`/bugs/${b.bug_key}`} style={{ color: 'var(--muted)' }}>
                          {b.bug_key}
                        </Link>
                      </td>
                      <td>
                        <Link
                          to={`/bugs/${b.bug_key}`}
                          style={{ color: 'var(--text)', fontWeight: 500 }}
                        >
                          {b.title}
                        </Link>
                      </td>
                      <td>
                        <span className={`badge st-${b.status}`}>
                          ● {STATUS_LABELS[b.status]}
                        </span>
                      </td>
                      <td>
                        <span className={`pr-${b.priority}`}>
                          <span className="dot" /> {PRIORITY_LABELS[b.priority]}
                        </span>
                      </td>
                      <td className="sub">{SEVERITY_LABELS[b.severity]}</td>
                      <td>
                        {b.assignee_name ? (
                          <span className="row" style={{ gap: 6 }}>
                            <span
                              className="avatar"
                              style={{ width: 20, height: 20, fontSize: 10 }}
                            >
                              {initials(b.assignee_name)}
                            </span>
                            {b.assignee_name}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td style={{ color: overdue ? 'var(--err)' : 'var(--muted)' }}>
                        {fmtDate(b.deadline)}
                      </td>
                      <td className="sub">{b.found_version_number}</td>
                    </tr>
                  );
                })}
                {bugs.length === 0 && (
                  <tr>
                    <td colSpan="8" className="sub">По текущим фильтрам багов нет</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
