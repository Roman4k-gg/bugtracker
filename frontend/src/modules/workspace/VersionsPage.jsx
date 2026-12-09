import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../shared/api';
import { VERSION_STATUS_LABELS } from '../../shared/constants';
import Sidebar from './Sidebar';

export default function VersionsPage({ user, onLogout }) {
  const { projectId } = useParams();
  const [project, setProject] = useState(null);
  const [swList, setSwList] = useState([]);
  const [versions, setVersions] = useState([]);
  const [bugs, setBugs] = useState([]);
  const [mode, setMode] = useState('');
  const [swName, setSwName] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [verSwId, setVerSwId] = useState('');
  const [verNum, setVerNum] = useState('');
  const [verDate, setVerDate] = useState(new Date().toISOString().slice(0, 10));
  const [verSt, setVerSt] = useState('candidate');
  const [err, setErr] = useState('');

  async function load() {
    try {
      const [p, sw, vers, bgs] = await Promise.all([
        api.getProject(projectId),
        api.listSoftware(projectId),
        api.listVersions(projectId),
        api.listBugs(projectId, {}),
      ]);
      setProject(p);
      setSwList(sw);
      setVersions(vers);
      setBugs(bgs);
      if (sw.length && !verSwId) setVerSwId(sw[0].id);
    } catch (ex) {
      setErr(ex.message);
    }
  }
  useEffect(() => {
    load();
  }, [projectId]);

  const isLead = project?.my_role === 'lead';
  const cand = versions.find((v) => v.status === 'candidate');
  const candBugs = cand ? bugs.filter((b) => b.target_version_id === cand.id) : [];

  async function addSw(e) {
    e.preventDefault();
    setErr('');
    try {
      const created = await api.addSoftware(projectId, { name: swName, repo_url: repoUrl });
      setSwName('');
      setRepoUrl('');
      setVerSwId(created.id);
      setMode('');
      await load();
    } catch (ex) {
      setErr(ex.message);
    }
  }

  async function addVer(e) {
    e.preventDefault();
    setErr('');
    try {
      await api.addVersion(projectId, {
        software_id: verSwId,
        number: verNum,
        built_at: verDate,
        status: verSt,
      });
      setVerNum('');
      setMode('');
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
            {project?.name} / <strong>Версии</strong>
          </div>
          {isLead && (
            <div className="row">
              <button className="btn" onClick={() => setMode(mode === 'sw' ? '' : 'sw')}>
                + ПО
              </button>
              <button
                className="btn btn-primary"
                onClick={() => setMode(mode === 'ver' ? '' : 'ver')}
              >
                + Версия
              </button>
            </div>
          )}
        </div>

        <div className="content">
          <div className="page-head">
            <div>
              <h1>Версии</h1>
              <div className="sub">
                ПО проекта и релизы: где баги обнаружены и где исправлены
              </div>
            </div>
          </div>
          {err && <div className="err-box">{err}</div>}

          {mode === 'sw' && (
            <form className="card" onSubmit={addSw}>
              <div className="grid-2">
                <div className="fg">
                  <label>Название ПО *</label>
                  <input
                    required
                    value={swName}
                    onChange={(e) => setSwName(e.target.value)}
                    placeholder="web-портал"
                  />
                </div>
                <div className="fg">
                  <label>URL репозитория *</label>
                  <input
                    type="url"
                    required
                    value={repoUrl}
                    onChange={(e) => setRepoUrl(e.target.value)}
                    placeholder="https://github.com/team/repo"
                  />
                </div>
              </div>
              <button className="btn btn-primary">Добавить ПО</button>
            </form>
          )}

          {mode === 'ver' && (
            <form className="card" onSubmit={addVer}>
              <div className="grid-2">
                <div className="fg">
                  <label>ПО *</label>
                  <select required value={verSwId} onChange={(e) => setVerSwId(e.target.value)}>
                    {swList.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div className="fg">
                  <label>Номер (SemVer) *</label>
                  <input
                    required
                    value={verNum}
                    onChange={(e) => setVerNum(e.target.value)}
                    placeholder="v1.2.0"
                  />
                </div>
                <div className="fg">
                  <label>Дата сборки</label>
                  <input
                    type="date"
                    value={verDate}
                    onChange={(e) => setVerDate(e.target.value)}
                  />
                </div>
                <div className="fg">
                  <label>Статус</label>
                  <select value={verSt} onChange={(e) => setVerSt(e.target.value)}>
                    <option value="candidate">Кандидат</option>
                    <option value="released">Выпущена</option>
                    <option value="archived">Архив</option>
                  </select>
                </div>
              </div>
              <button className="btn btn-primary">Добавить версию</button>
            </form>
          )}

          <div className="grid-split">
            <div>
              {swList.map((sw) => {
                const swVers = versions.filter((v) => v.software_id === sw.id);
                return (
                  <div className="card" key={sw.id}>
                    <div className="between" style={{ marginBottom: 14 }}>
                      <div className="row">
                        <div className="proj-ico">{sw.name.slice(0, 3).toUpperCase()}</div>
                        <div>
                          <strong>{sw.name}</strong>
                          <div className="sub">
                            {sw.repo_url} · {swVers.length} версий
                          </div>
                        </div>
                      </div>
                      <a className="btn" href={sw.repo_url} target="_blank" rel="noreferrer">
                        Открыть репозиторий
                      </a>
                    </div>
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Версия</th>
                          <th>Статус</th>
                          <th>Дата / Сборка</th>
                          <th>Исправлено багов</th>
                        </tr>
                      </thead>
                      <tbody>
                        {swVers.map((v) => (
                          <tr key={v.id}>
                            <td><strong>{v.number}</strong></td>
                            <td>
                              {isLead ? (
                                <select
                                  style={{ width: 'auto', padding: '3px 8px' }}
                                  value={v.status}
                                  onChange={(e) =>
                                    api.updateVersionStatus(v.id, e.target.value)
                                      .then(load)
                                      .catch((ex) => setErr(ex.message))
                                  }
                                >
                                  <option value="candidate">● кандидат</option>
                                  <option value="released">● выпущена</option>
                                  <option value="archived">● архив</option>
                                </select>
                              ) : (
                                <span
                                  className={`badge ${
                                    v.status === 'released' ? 'st-closed' : 'st-in_review'
                                  }`}
                                >
                                  ● {VERSION_STATUS_LABELS[v.status]}
                                </span>
                              )}
                            </td>
                            <td>{new Date(v.built_at).toLocaleDateString()}</td>
                            <td>{v.fixed_bugs_count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })}
            </div>

            <div>
              <div className="card">
                <div className="nav-cap" style={{ margin: '0 0 10px' }}>
                  ВОЙДЁТ В {cand ? cand.number.toUpperCase() : 'КАНДИДАТ'}
                </div>
                {candBugs.length === 0 ? (
                  <div className="sub">Пока нет багов на этот релиз</div>
                ) : (
                  candBugs.map((b) => (
                    <div key={b.id} style={{ marginBottom: 8 }}>
                      <Link to={`/bugs/${b.bug_key}`}>
                        <strong>{b.bug_key}</strong>
                      </Link>{' '}
                      <span className="sub">{b.title}</span>
                    </div>
                  ))
                )}
              </div>
              <div className="card">
                <div className="nav-cap" style={{ margin: '0 0 8px' }}>ПРАВИЛО ПРОЦЕССА</div>
                <div className="sub">
                  Разработчик указывает версию-кандидат при отправке исправления;
                  тестировщик закрывает баг только после проверки на этой сборке.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
