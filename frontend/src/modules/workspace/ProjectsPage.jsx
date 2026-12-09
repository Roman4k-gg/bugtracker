import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../shared/api';
import { fmtDate } from '../../shared/constants';
import Sidebar from './Sidebar';

export default function ProjectsPage({ user, onLogout }) {
  const [projects, setProjects] = useState([]);
  const [tab, setTab] = useState('active');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDesc] = useState('');
  const [err, setErr] = useState('');

  async function load() {
    try {
      const list = await api.listProjects();
      setProjects(list);
      if (list.length && !selectedId) setSelectedId(list[0].id);
    } catch (ex) {
      setErr(ex.message);
    }
  }
  useEffect(() => {
    load();
  }, []);

  async function create(e) {
    e.preventDefault();
    setErr('');
    try {
      const p = await api.createProject({ name, code, description });
      setName('');
      setCode('');
      setDesc('');
      setShowForm(false);
      setSelectedId(p.id);
      await load();
    } catch (ex) {
      setErr(ex.message);
    }
  }

  const visible = projects.filter((p) => {
    const inTab = tab === 'archived' ? p.status === 'archived' : p.status !== 'archived';
    const q = search.trim().toLowerCase();
    const match = p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q);
    return inTab && (!q || match);
  });
  const activeProj = projects.find((p) => p.id === selectedId) || visible[0] || projects[0];
  const totalOpen = projects.reduce((s, p) => s + p.open_count, 0);

  return (
    <div className="shell">
      <Sidebar user={user} onLogout={onLogout} project={activeProj} />
      <div className="main">
        <div className="topbar">
          <div className="crumb">
            <strong>Проекты</strong>
          </div>
          <div className="row">
            <button className="btn btn-primary" onClick={() => setShowForm(!showForm)}>
              + Проект
            </button>
            <input
              style={{ width: 210 }}
              placeholder="Поиск по проектам..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="content">
          <div className="page-head">
            <div>
              <h1>Проекты</h1>
              <div className="sub">
                {projects.length} проектов · {activeProj?.members_count || 0} участников ·{' '}
                {totalOpen} открытых багов
              </div>
            </div>
            <div className="seg">
              <button
                className={tab === 'active' ? 'active' : ''}
                onClick={() => setTab('active')}
              >
                Активные
              </button>
              <button
                className={tab === 'archived' ? 'active' : ''}
                onClick={() => setTab('archived')}
              >
                Архив
              </button>
            </div>
          </div>

          {err && <div className="err-box">{err}</div>}

          {showForm && (
            <form className="card" onSubmit={create}>
              <div className="grid-2">
                <div className="fg">
                  <label>Название *</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Сайт биржи труда"
                  />
                </div>
                <div className="fg">
                  <label>Код *</label>
                  <input
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="JOB"
                  />
                </div>
              </div>
              <div className="fg">
                <label>Описание</label>
                <textarea value={description} onChange={(e) => setDesc(e.target.value)} />
              </div>
              <div className="row">
                <button className="btn btn-primary">Сохранить</button>
                <button type="button" className="btn" onClick={() => setShowForm(false)}>
                  Отмена
                </button>
              </div>
            </form>
          )}

          <div className="grid-3">
            {visible.map((p) => {
              const total = p.open_count + p.closed_count || 1;
              const pct = Math.round((p.closed_count / total) * 100);
              const isSel = activeProj?.id === p.id;
              const statusText =
                p.status === 'active'
                  ? 'Активный'
                  : p.status === 'draft'
                    ? 'Черновик'
                    : 'Архив';
              return (
                <div
                  key={p.id}
                  className="card"
                  style={{
                    borderColor: isSel ? 'var(--accent)' : undefined,
                    cursor: 'pointer',
                    marginBottom: 0,
                  }}
                  onClick={() => setSelectedId(p.id)}
                >
                  <div className="between">
                    <strong>{p.name}</strong>
                    <span className={`badge ${p.status === 'active' ? 'st-assigned' : 'st-new'}`}>
                      ● {statusText}
                    </span>
                  </div>
                  <div className="sub">ПО: {p.software_label}</div>
                  <div className="progress">
                    <div style={{ width: `${pct}%` }} />
                  </div>
                  <div className="between" style={{ fontSize: 12, marginBottom: 12 }}>
                    <span>Открыто <strong>{p.open_count}</strong></span>
                    <span>На проверке <strong>{p.review_count}</strong></span>
                    <span>Закрыто <strong>{p.closed_count}</strong></span>
                  </div>
                  <div className="between">
                    <div className="row" style={{ gap: 4 }}>
                      {Array.from({ length: Math.min(3, p.members_count || 1) }).map((_, i) => (
                        <span
                          key={i}
                          className="avatar"
                          style={{ width: 22, height: 22, fontSize: 10 }}
                        >
                          ч{i + 1}
                        </span>
                      ))}
                    </div>
                    <span className="sub">обновлён {fmtDate(p.updated_at)}</span>
                  </div>
                </div>
              );
            })}

            <div className="card card-dashed" onClick={() => setShowForm(true)}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 20, marginBottom: 4 }}>+</div>
                <div>Новый проект</div>
              </div>
            </div>
          </div>

          {activeProj && (
            <div className="card between">
              <div className="row" style={{ gap: 36 }}>
                <div>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>{activeProj.open_count}</div>
                  <div className="sub">открыто</div>
                </div>
                <div>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>{activeProj.review_count}</div>
                  <div className="sub">на проверке</div>
                </div>
                <div>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>{activeProj.closed_count}</div>
                  <div className="sub">закрыто всего</div>
                </div>
                <div>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>{activeProj.overdue_count}</div>
                  <div className="sub">просрочен</div>
                </div>
              </div>
              <div className="row">
                <Link className="btn" to={`/projects/${activeProj.id}/bugs`}>
                  Все баги проекта
                </Link>
                {(activeProj.my_role === 'tester' || activeProj.my_role === 'lead') && (
                  <Link className="btn btn-primary" to={`/projects/${activeProj.id}/bugs/new`}>
                    + Баг
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
