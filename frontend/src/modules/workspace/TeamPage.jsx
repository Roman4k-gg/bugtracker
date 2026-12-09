import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../../shared/api';
import { initials, ROLE_LABELS } from '../../shared/constants';
import Sidebar from './Sidebar';

export default function TeamPage({ user, onLogout }) {
  const { projectId } = useParams();
  const [project, setProject] = useState(null);
  const [members, setMembers] = useState([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('developer');
  const [showDates, setShowDates] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [err, setErr] = useState('');

  async function load() {
    try {
      const [p, m] = await Promise.all([
        api.getProject(projectId),
        api.listMembers(projectId),
      ]);
      setProject(p);
      setMembers(m);
    } catch (ex) {
      setErr(ex.message);
    }
  }
  useEffect(() => {
    load();
  }, [projectId]);

  const isLead = project?.my_role === 'lead';

  async function invite(e) {
    e.preventDefault();
    setErr('');
    try {
      await api.inviteMember(projectId, { email, role });
      setEmail('');
      await load();
    } catch (ex) {
      setErr(ex.message);
    }
  }

  return (
    <div className="shell">
      <Sidebar user={user} onLogout={onLogout} project={project} />
      <div className="main">
        <div className="topbar">
          <div className="crumb">
            {project?.name} / <strong>Команда</strong>
          </div>
          <button className="btn" onClick={() => setShowDates(!showDates)}>
            История приглашений
          </button>
        </div>

        <div className="content">
          <div className="page-head">
            <div>
              <h1>Команда</h1>
              <div className="sub">
                {members.length} участника · роли действуют в рамках проекта
              </div>
            </div>
          </div>
          {err && <div className="err-box">{err}</div>}

          <div className="grid-split">
            <div>
              <div className="card">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Участник</th>
                      <th>Роль</th>
                      <th>В проекте</th>
                      {showDates && <th>Приглашён</th>}
                      {isLead && <th />}
                    </tr>
                  </thead>
                  <tbody>
                    {members.map((m) => {
                      const badgeCls =
                        m.role === 'lead'
                          ? 'st-in_progress'
                          : m.role === 'developer'
                            ? 'st-closed'
                            : 'st-assigned';
                      return (
                        <tr key={m.id}>
                          <td>
                            <div className="row">
                              <span className="avatar">
                                {initials(m.full_name || m.invited_email)}
                              </span>
                              <div>
                                <strong>{m.full_name || 'Ожидает входа'}</strong>
                                <div className="sub" style={{ marginTop: 0 }}>
                                  {m.invited_email}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td>
                            {editingId === m.id ? (
                              <select
                                value={m.role}
                                style={{ width: 'auto', padding: '3px 8px' }}
                                onChange={(e) =>
                                  api.updateMemberRole(projectId, m.id, e.target.value)
                                    .then(() => {
                                      setEditingId('');
                                      load();
                                    })
                                    .catch((ex) => setErr(ex.message))
                                }
                              >
                                <option value="lead">Руководитель</option>
                                <option value="developer">Разработчик</option>
                                <option value="tester">Тестировщик</option>
                              </select>
                            ) : (
                              <span className={`badge ${badgeCls}`}>
                                ● {ROLE_LABELS[m.role]}
                              </span>
                            )}
                          </td>
                          <td className="sub">{m.joined_at || 'приглашён'}</td>
                          {showDates && <td className="sub">{m.invited_at}</td>}
                          {isLead && (
                            <td>
                              <button
                                className="btn btn-sm"
                                onClick={() =>
                                  setEditingId(editingId === m.id ? '' : m.id)
                                }
                              >
                                Изменить
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {isLead && (
                <form className="card" onSubmit={invite}>
                  <div className="nav-cap" style={{ margin: '0 0 10px' }}>
                    ПРИГЛАСИТЬ УЧАСТНИКА
                  </div>
                  <div className="row" style={{ alignItems: 'flex-end' }}>
                    <div style={{ flex: 2 }}>
                      <label>E-mail</label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@university.ru"
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      <label>Роль</label>
                      <select value={role} onChange={(e) => setRole(e.target.value)}>
                        <option value="developer">Разработчик</option>
                        <option value="tester">Тестировщик</option>
                        <option value="lead">Руководитель</option>
                      </select>
                    </div>
                    <button className="btn btn-primary">Пригласить</button>
                  </div>
                </form>
              )}
            </div>

            <div>
              <div className="card">
                <div className="nav-cap" style={{ margin: '0 0 10px' }}>РОЛИ</div>
                <p>
                  <strong style={{ color: '#818cf8' }}>Руководитель</strong>
                  <br />
                  <span className="sub">
                    проект, ПО и версии, приглашения, триаж, дедлайны
                  </span>
                </p>
                <p>
                  <strong style={{ color: '#4ade80' }}>Разработчик</strong>
                  <br />
                  <span className="sub">
                    берёт баги, исправляет, прикладывает коммиты и версию
                  </span>
                </p>
                <p style={{ marginBottom: 0 }}>
                  <strong style={{ color: '#60a5fa' }}>Тестировщик</strong>
                  <br />
                  <span className="sub">
                    заводит тикеты, проверяет исправления, закрывает баги
                  </span>
                </p>
              </div>
              <div className="card">
                <div className="nav-cap" style={{ margin: '0 0 8px' }}>УВЕДОМЛЕНИЯ</div>
                <div className="kv">
                  <span>Назначение</span>
                  <span className="sub">в системе</span>
                </div>
                <div className="kv">
                  <span>Смена статуса</span>
                  <span className="sub">в системе</span>
                </div>
                <div className="kv">
                  <span>Возврат на доработку</span>
                  <span className="sub">в системе</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
