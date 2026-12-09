import { useEffect, useState } from 'react';
import { NavLink, useNavigate, useParams } from 'react-router-dom';
import { api, clearSession } from '../../shared/api';
import { initials, ROLE_LABELS } from '../../shared/constants';

export default function Sidebar({ user, onLogout, project }) {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [notifs, setNotifs] = useState([]);
  const [openNotif, setOpenNotif] = useState(false);

  const activeId =
    projectId || project?.id || sessionStorage.getItem('bt_proj') || projects[0]?.id;
  const active = project || projects.find((p) => p.id === activeId) || projects[0];
  if (active?.id) sessionStorage.setItem('bt_proj', active.id);

  useEffect(() => {
    api.listProjects().then(setProjects).catch(() => {});
    api.listNotifications().then(setNotifs).catch(() => {});
  }, [projectId]);

  const unread = notifs.filter((n) => !n.is_read).length;

  async function toggleNotif() {
    const next = !openNotif;
    setOpenNotif(next);
    if (next && unread > 0) {
      await api.readNotifications().catch(() => {});
      setNotifs((p) => p.map((n) => ({ ...n, is_read: true })));
    }
  }

  return (
    <aside className="sidebar">
      <div className="proj-box">
        <div className="proj-ico">{initials(active?.name || 'BT')}</div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {active?.name || 'Выберите проект'}
          </div>
          <div className="sub" style={{ marginTop: 0, fontSize: 11 }}>
            {active?.software_label || 'BugTracker'}
          </div>
        </div>
      </div>

      <div className="nav-cap">ПРОЕКТ</div>
      <nav className="nav">
        <NavLink to="/projects">Проекты</NavLink>
        {activeId && (
          <>
            <NavLink to={`/projects/${activeId}/bugs`}>Баги</NavLink>
            <NavLink to={`/projects/${activeId}/kanban`}>Канбан</NavLink>
            <NavLink to={`/projects/${activeId}/versions`}>Версии</NavLink>
            <NavLink to={`/projects/${activeId}/team`}>Команда</NavLink>
          </>
        )}
      </nav>

      <div className="user-foot">
        <div className="row" style={{ minWidth: 0 }}>
          <span className="avatar">{initials(user?.full_name)}</span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: 12 }}>{user?.full_name}</div>
            <div className="sub" style={{ marginTop: 0, fontSize: 11 }}>
              {ROLE_LABELS[active?.my_role] || user?.email}
            </div>
          </div>
        </div>
        <div className="row" style={{ gap: 4 }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={toggleNotif}
            title="Уведомления"
          >
            {unread > 0 ? `🔔 ${unread}` : '🔔'}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            title="Выйти"
            onClick={() => {
              clearSession();
              onLogout();
              navigate('/login');
            }}
          >
            ↪
          </button>
        </div>

        {openNotif && (
          <div className="popover">
            <div style={{ fontWeight: 600, marginBottom: 6 }}>Уведомления</div>
            {notifs.length === 0 ? (
              <div className="sub">Нет уведомлений</div>
            ) : (
              notifs.map((n) => (
                <div
                  key={n.id}
                  style={{
                    padding: '6px 0',
                    borderBottom: '1px solid var(--border)',
                    cursor: n.bug_id ? 'pointer' : 'default',
                  }}
                  onClick={() => {
                    setOpenNotif(false);
                    if (n.bug_id) navigate(`/bugs/${n.bug_id}`);
                  }}
                >
                  <div>{n.message}</div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
