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

export default function BugDetailPage({ user, onLogout }) {
  const { id } = useParams();
  const [detail, setDetail] = useState(null);
  const [project, setProject] = useState(null);
  const [members, setMembers] = useState([]);
  const [versions, setVersions] = useState([]);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState('');

  const [assigneeId, setAssigneeId] = useState('');
  const [deadline, setDeadline] = useState(() =>
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [priority, setPriority] = useState('medium');
  const [rejectReason, setRejectReason] = useState('');
  const [targetVersionId, setTargetVersionId] = useState('');
  const [links, setLinks] = useState([{ url: '', kind: 'commit' }]);
  const [returnReason, setReturnReason] = useState('');
  const [comment, setComment] = useState('');

  async function load() {
    setErr('');
    try {
      const d = await api.getBug(id);
      setDetail(d);
      setPriority(d.bug.priority);
      const [p, m, v] = await Promise.all([
        api.getProject(d.bug.project_id),
        api.listMembers(d.bug.project_id),
        api.listVersions(d.bug.project_id),
      ]);
      setProject(p);
      setMembers(m);
      setVersions(v);
      const dev = m.find((x) => x.role === 'developer' && x.user_id);
      setAssigneeId(dev ? dev.user_id : '');
      const cand = v.find((x) => x.status === 'candidate') || v[0];
      setTargetVersionId(d.bug.target_version_id || (cand ? cand.id : ''));
    } catch (ex) {
      setErr(ex.message);
    }
  }
  useEffect(() => {
    load();
  }, [id]);

  async function run(fn) {
    setErr('');
    try {
      await fn();
      await load();
    } catch (ex) {
      setErr(ex.message);
    }
  }

  if (!detail) {
    return (
      <div className="shell">
        <Sidebar user={user} onLogout={onLogout} project={project} />
        <div className="content">
          {err ? <div className="err-box">{err}</div> : 'Загрузка...'}
        </div>
      </div>
    );
  }

  const { bug, my_role, comments, attachments, commit_links, history } = detail;
  const devs = members.filter((m) => m.role === 'developer' && m.user_id);
  const isDev = my_role === 'developer' && bug.assignee_id === user?.id;
  const steps = bug.steps
    .split('\n')
    .map((s) => s.replace(/^\d+[.)]\s*/, '').trim())
    .filter(Boolean);

  function copyUrl() {
    navigator.clipboard?.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="shell">
      <Sidebar user={user} onLogout={onLogout} project={project} />
      <div className="main">
        <div className="topbar">
          <div className="crumb">
            {project?.name} / Баги / <strong>{bug.bug_key}</strong>
          </div>
          <div className="row">
            <Link className="btn" to={`/projects/${bug.project_id}/bugs`}>К списку</Link>
            <button className="btn" onClick={copyUrl}>
              {copied ? 'Скопировано ✓' : 'Скопировать ссылку'}
            </button>
          </div>
        </div>

        <div className="content">
          {err && <div className="err-box">{err}</div>}
          <div className="grid-split">
            <div>
              <div className="card">
                <div className="row" style={{ marginBottom: 10 }}>
                  <span className="sub" style={{ marginTop: 0 }}>{bug.bug_key}</span>
                  <span className={`badge st-${bug.status}`}>
                    ● {STATUS_LABELS[bug.status]}
                  </span>
                  <span className={`pr-${bug.priority}`}>
                    <span className="dot" /> {PRIORITY_LABELS[bug.priority]}
                  </span>
                  <span className="sub" style={{ marginTop: 0 }}>
                    {SEVERITY_LABELS[bug.severity]}
                  </span>
                </div>
                <h2 style={{ margin: '0 0 16px' }}>{bug.title}</h2>

                {bug.description && (
                  <>
                    <div className="nav-cap" style={{ margin: '0 0 6px' }}>ОПИСАНИЕ</div>
                    <p style={{ marginTop: 0 }}>{bug.description}</p>
                  </>
                )}

                <div className="nav-cap" style={{ margin: '14px 0 8px' }}>
                  ШАГИ ВОСПРОИЗВЕДЕНИЯ
                </div>
                {steps.map((st, i) => (
                  <div key={i} className="step-row">
                    <span className="step-num">{i + 1}</span>
                    <span>{st}</span>
                  </div>
                ))}

                <div className="grid-2" style={{ margin: '16px 0' }}>
                  <div className="res-ok">
                    <div className="nav-cap" style={{ margin: '0 0 4px', color: '#4ade80' }}>
                      ОЖИДАЕМЫЙ РЕЗУЛЬТАТ
                    </div>
                    <div>{bug.expected_result || '—'}</div>
                  </div>
                  <div className="res-err">
                    <div className="nav-cap" style={{ margin: '0 0 4px', color: '#f87171' }}>
                      ФАКТИЧЕСКИЙ РЕЗУЛЬТАТ
                    </div>
                    <div>{bug.actual_result || '—'}</div>
                  </div>
                </div>

                <div
                  className="grid-2"
                  style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}
                >
                  <div>
                    <div className="between" style={{ marginBottom: 6 }}>
                      <span className="nav-cap" style={{ margin: 0 }}>ВЛОЖЕНИЯ</span>
                      <label className="btn btn-sm" style={{ margin: 0, cursor: 'pointer' }}>
                        + файл
                        <input
                          type="file"
                          hidden
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) run(() => api.uploadAttachment(bug.bug_key, f));
                          }}
                        />
                      </label>
                    </div>
                    <div className="row">
                      {attachments.length === 0 ? (
                        <span className="sub">Нет файлов</span>
                      ) : (
                        attachments.map((a) => (
                          <a
                            key={a.id}
                            className="btn btn-sm"
                            href={api.attachmentUrl(a.id)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {a.file_name}
                          </a>
                        ))
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="nav-cap" style={{ margin: '0 0 6px' }}>КОММИТЫ / MR</div>
                    {commit_links.length === 0 ? (
                      <span className="sub">Ссылок нет</span>
                    ) : (
                      commit_links.map((l) => (
                        <div key={l.id} style={{ fontSize: 12, marginBottom: 4 }}>
                          <a href={l.url} target="_blank" rel="noreferrer">
                            {l.kind.toUpperCase()} ·{' '}
                            {l.url.replace(/^https?:\/\//, '').slice(0, 38)}
                          </a>{' '}
                          <span className="sub">{l.verified ? '✓' : '•'}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="nav-cap" style={{ margin: '0 0 12px' }}>
                  КОММЕНТАРИИ · {comments.length}
                </div>
                {comments.map((c) => (
                  <div
                    key={c.id}
                    className="row"
                    style={{ alignItems: 'flex-start', marginBottom: 12 }}
                  >
                    <span className="avatar">{initials(c.author_name)}</span>
                    <div>
                      <strong>{c.author_name}</strong>{' '}
                      <span className="sub">{new Date(c.created_at).toLocaleString()}</span>
                      <div>{c.text}</div>
                    </div>
                  </div>
                ))}
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Комментарий... Ctrl + Enter — отправить"
                  onKeyDown={(e) => {
                    if (e.ctrlKey && e.key === 'Enter' && comment.trim()) {
                      run(async () => {
                        await api.addComment(bug.bug_key, comment);
                        setComment('');
                      });
                    }
                  }}
                />
              </div>
            </div>

            <div>
              <div className="card">
                <div className="nav-cap" style={{ margin: '0 0 10px' }}>
                  ДЕЙСТВИЯ ПО СТАТУСУ
                </div>

                {my_role === 'lead' && bug.status === 'new' && (
                  <div style={{ marginBottom: 12 }}>
                    <div className="fg">
                      <label>Разработчик</label>
                      <select
                        value={assigneeId}
                        onChange={(e) => setAssigneeId(e.target.value)}
                      >
                        {devs.map((d) => (
                          <option key={d.user_id} value={d.user_id}>{d.full_name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="fg">
                      <label>Дедлайн</label>
                      <input
                        type="date"
                        value={deadline}
                        onChange={(e) => setDeadline(e.target.value)}
                      />
                    </div>
                    <div className="fg">
                      <label>Приоритет</label>
                      <select value={priority} onChange={(e) => setPriority(e.target.value)}>
                        {PRIORITY_OPTIONS.map((p) => (
                          <option key={p.value} value={p.value}>{p.label}</option>
                        ))}
                      </select>
                    </div>
                    <button
                      className="btn btn-primary"
                      style={{ width: '100%', marginBottom: 8 }}
                      onClick={() =>
                        run(() =>
                          api.triageBug(bug.bug_key, {
                            confirmed: true,
                            assignee_id: assigneeId,
                            deadline,
                            priority,
                          })
                        )
                      }
                    >
                      Подтвердить и назначить
                    </button>
                    <input
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Причина отклонения"
                      style={{ marginBottom: 6 }}
                    />
                    <button
                      className="btn btn-danger"
                      style={{ width: '100%' }}
                      onClick={() =>
                        run(() =>
                          api.triageBug(bug.bug_key, {
                            confirmed: false,
                            reason: rejectReason,
                          })
                        )
                      }
                    >
                      Отклонить
                    </button>
                  </div>
                )}

                {isDev && bug.status === 'assigned' && (
                  <button
                    className="btn btn-primary"
                    style={{ width: '100%', marginBottom: 12 }}
                    onClick={() => run(() => api.takeBug(bug.bug_key))}
                  >
                    Взять в работу
                  </button>
                )}

                {isDev && bug.status === 'in_progress' && (
                  <div style={{ marginBottom: 12 }}>
                    <div className="fg">
                      <label>Версия-кандидат</label>
                      <select
                        value={targetVersionId}
                        onChange={(e) => setTargetVersionId(e.target.value)}
                      >
                        {versions.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.number} ({v.status})
                          </option>
                        ))}
                      </select>
                    </div>
                    {links.map((l, i) => (
                      <div key={i} className="row" style={{ marginBottom: 6 }}>
                        <select
                          style={{ width: 82 }}
                          value={l.kind}
                          onChange={(e) =>
                            setLinks((p) =>
                              p.map((x, j) => (j === i ? { ...x, kind: e.target.value } : x))
                            )
                          }
                        >
                          <option value="commit">Commit</option>
                          <option value="mr">MR</option>
                        </select>
                        <input
                          style={{ flex: 1 }}
                          placeholder="https://github.com/..."
                          value={l.url}
                          onChange={(e) =>
                            setLinks((p) =>
                              p.map((x, j) => (j === i ? { ...x, url: e.target.value } : x))
                            )
                          }
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ marginBottom: 8 }}
                      onClick={() => setLinks((p) => [...p, { url: '', kind: 'commit' }])}
                    >
                      + Ссылка
                    </button>
                    <button
                      className="btn btn-primary"
                      style={{ width: '100%' }}
                      onClick={() =>
                        run(() =>
                          api.submitFix(bug.bug_key, {
                            target_version_id: targetVersionId,
                            links: links.filter((l) => l.url.trim()),
                          })
                        )
                      }
                    >
                      Отправить на проверку
                    </button>
                  </div>
                )}

                {my_role === 'tester' && bug.status === 'in_review' && (
                  <div style={{ marginBottom: 12 }}>
                    <button
                      className="btn btn-primary"
                      style={{ width: '100%', marginBottom: 8 }}
                      onClick={() =>
                        run(() => api.verifyBug(bug.bug_key, { approved: true }))
                      }
                    >
                      Закрыть баг
                    </button>
                    <input
                      value={returnReason}
                      onChange={(e) => setReturnReason(e.target.value)}
                      placeholder="Причина возврата..."
                      style={{ marginBottom: 6 }}
                    />
                    <button
                      className="btn"
                      style={{ width: '100%' }}
                      onClick={() =>
                        run(() =>
                          api.verifyBug(bug.bug_key, {
                            approved: false,
                            reason: returnReason,
                          })
                        )
                      }
                    >
                      Вернуть на доработку
                    </button>
                  </div>
                )}

                <div className="kv">
                  <span className="sub">Ответственный</span>
                  <span>{bug.assignee_name || '—'}</span>
                </div>
                <div className="kv">
                  <span className="sub">Дедлайн</span>
                  <span style={{ color: 'var(--err)' }}>{fmtDate(bug.deadline)}</span>
                </div>
                <div className="kv">
                  <span className="sub">Серьёзность</span>
                  <span>{SEVERITY_LABELS[bug.severity]}</span>
                </div>
                <div className="kv">
                  <span className="sub">Приоритет</span>
                  <span>{PRIORITY_LABELS[bug.priority]}</span>
                </div>
                <div className="kv">
                  <span className="sub">Обнаружен в</span>
                  <span>{bug.found_version_number}</span>
                </div>
                <div className="kv">
                  <span className="sub">Исправлен в</span>
                  <span>{bug.target_version_number || '—'}</span>
                </div>
              </div>

              <div className="card">
                <div className="nav-cap" style={{ margin: '0 0 10px' }}>ИСТОРИЯ</div>
                {history.map((h) => (
                  <div key={h.id} style={{ marginBottom: 10 }}>
                    <div style={{ fontWeight: 600, fontSize: 12 }}>
                      {fmtDate(h.created_at)}
                    </div>
                    <div className="sub" style={{ marginTop: 0 }}>
                      {h.action} — {h.details || h.actor_name}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
