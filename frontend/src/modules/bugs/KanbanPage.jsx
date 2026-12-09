import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../shared/api';
import {
  fmtDate,
  initials,
  KANBAN_STATUSES,
  PRIORITY_LABELS,
  STATUS_LABELS,
} from '../../shared/constants';
import Sidebar from '../workspace/Sidebar';
import { loadFilters } from './BugsListPage';

export default function KanbanPage({ user, onLogout }) {
  const { projectId } = useParams();
  const [project, setProject] = useState(null);
  const [bugs, setBugs] = useState([]);
  const [filters, setFilters] = useState(() => loadFilters(projectId));
  const [err, setErr] = useState('');

  useEffect(() => {
    setFilters(loadFilters(projectId));
    api.getProject(projectId).then(setProject).catch((ex) => setErr(ex.message));
  }, [projectId]);

  useEffect(() => {
    sessionStorage.setItem(`bt_f_${projectId}`, JSON.stringify(filters));
    api
      .listBugs(projectId, { ...filters, onlyOpen: false })
      .then(setBugs)
      .catch((ex) => setErr(ex.message));
  }, [projectId, filters]);

  const canCreate = project?.my_role === 'tester' || project?.my_role === 'lead';

  return (
    <div className="shell">
      <Sidebar user={user} onLogout={onLogout} project={project} />
      <div className="main">
        <div className="topbar">
          <div className="crumb">
            {project?.name} / <strong>Канбан</strong>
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
              <h1>Канбан</h1>
              <div className="sub">
                {project?.name} · доска по статусам жизненного цикла
              </div>
            </div>
            <div className="row">
              <input
                style={{ width: 200 }}
                placeholder="Поиск..."
                value={filters.search}
                onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
              />
              <div className="seg">
                <Link to={`/projects/${projectId}/bugs`}>Список</Link>
                <Link className="active" to={`/projects/${projectId}/kanban`}>Канбан</Link>
              </div>
            </div>
          </div>
          {err && <div className="err-box">{err}</div>}

          <div className="kanban">
            {KANBAN_STATUSES.map((st) => {
              const items = bugs.filter((b) => b.status === st);
              return (
                <div className="k-col" key={st}>
                  <div className="k-head">
                    <span className={`badge st-${st}`}>● {STATUS_LABELS[st]}</span>
                    <span className="sub">
                      {items.length}
                      {canCreate && (
                        <Link
                          to={`/projects/${projectId}/bugs/new`}
                          style={{ marginLeft: 6 }}
                        >
                          +
                        </Link>
                      )}
                    </span>
                  </div>
                  {items.map((b) => (
                    <Link key={b.id} to={`/bugs/${b.bug_key}`} className="k-card">
                      <div className="between" style={{ marginBottom: 6, fontSize: 11 }}>
                        <span className="sub">{b.bug_key}</span>
                        <span className={`pr-${b.priority}`}>
                          <span className="dot" /> {PRIORITY_LABELS[b.priority]}
                        </span>
                      </div>
                      <div style={{ fontWeight: 500, marginBottom: 10 }}>{b.title}</div>
                      <div className="between" style={{ fontSize: 11, color: 'var(--muted)' }}>
                        <span>
                          {b.assignee_name ? (
                            <span
                              className="avatar"
                              style={{ width: 20, height: 20, fontSize: 10 }}
                            >
                              {initials(b.assignee_name)}
                            </span>
                          ) : (
                            'не назначен'
                          )}
                        </span>
                        <span>{fmtDate(b.deadline)}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
