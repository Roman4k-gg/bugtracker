import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../shared/api';
import { PRIORITY_OPTIONS, SEVERITY_OPTIONS, suggestPriority } from '../../shared/constants';
import Sidebar from '../workspace/Sidebar';

export default function BugCreatePage({ user, onLogout }) {
  const { projectId } = useParams();
  const nav = useNavigate();
  const [project, setProject] = useState(null);
  const [swList, setSwList] = useState([]);
  const [versions, setVersions] = useState([]);
  const [softwareId, setSoftwareId] = useState('');
  const [foundVersionId, setFoundVersionId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [steps, setSteps] = useState('');
  const [expectedResult, setExpectedResult] = useState('');
  const [actualResult, setActualResult] = useState('');
  const [deadline, setDeadline] = useState('');
  const [severity, setSeverity] = useState('major');
  const [priority, setPriority] = useState(suggestPriority('major'));
  const [prioManual, setPrioManual] = useState(false);
  const [files, setFiles] = useState([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([
      api.getProject(projectId),
      api.listSoftware(projectId),
      api.listVersions(projectId),
    ])
      .then(([p, sw, vers]) => {
        setProject(p);
        setSwList(sw);
        setVersions(vers);
        if (sw.length) {
          setSoftwareId(sw[0].id);
          const v = vers.find((x) => x.software_id === sw[0].id);
          if (v) setFoundVersionId(v.id);
        }
      })
      .catch((ex) => setErr(ex.message));
  }, [projectId]);

  const swVers = versions.filter((v) => v.software_id === softwareId);

  function pickSeverity(val) {
    setSeverity(val);
    if (!prioManual) setPriority(suggestPriority(val));
  }

  async function submit(e) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const b = await api.createBug({
        project_id: projectId,
        software_id: softwareId,
        found_version_id: foundVersionId,
        title,
        description,
        steps,
        expected_result: expectedResult,
        actual_result: actualResult,
        severity,
        priority,
        deadline: deadline || null,
      });
      for (const f of files) {
        await api.uploadAttachment(b.bug_key, f);
      }
      nav(`/bugs/${b.bug_key}`);
    } catch (ex) {
      setErr(ex.message);
      setBusy(false);
    }
  }

  return (
    <div className="shell">
      <Sidebar user={user} onLogout={onLogout} project={project} />
      <div className="main">
        <div className="topbar">
          <div className="crumb">
            {project?.name} / Баги / <strong>Новый баг</strong>
          </div>
          <Link className="btn" to={`/projects/${projectId}/bugs`}>К списку</Link>
        </div>

        <div className="content">
          <div className="page-head">
            <div>
              <h1>Новый баг</h1>
              <div className="sub">
                Тикет получит статус «Новый» и уйдёт руководителю на триаж
              </div>
            </div>
          </div>
          {err && <div className="err-box">{err}</div>}

          <form onSubmit={submit} className="grid-split">
            <div>
              <div className="card">
                <div className="fg">
                  <label>Заголовок *</label>
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Например: не работает кнопка «Подтвердить заказ»"
                  />
                </div>
                <div className="fg">
                  <label>Описание *</label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Что происходит и при каких условиях"
                  />
                </div>
                <div className="fg">
                  <label>Шаги воспроизведения *</label>
                  <textarea
                    required
                    value={steps}
                    onChange={(e) => setSteps(e.target.value)}
                    placeholder={'1. Войти под студентом\n2. Добавить курс в корзину'}
                  />
                </div>
                <div className="grid-2">
                  <div className="fg">
                    <label>Ожидаемый результат *</label>
                    <input
                      value={expectedResult}
                      onChange={(e) => setExpectedResult(e.target.value)}
                      placeholder="Заказ подтверждается"
                    />
                  </div>
                  <div className="fg">
                    <label>Фактический результат *</label>
                    <input
                      value={actualResult}
                      onChange={(e) => setActualResult(e.target.value)}
                      placeholder="Кнопка не реагирует"
                    />
                  </div>
                </div>
                <label>Серьёзность *</label>
                <div className="pills">
                  {SEVERITY_OPTIONS.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      className={`pill ${severity === o.value ? 'active' : ''}`}
                      onClick={() => pickSeverity(o.value)}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="card">
                <div
                  className="grid-3"
                  style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: 12 }}
                >
                  <div>
                    <label>ПО *</label>
                    <select
                      required
                      value={softwareId}
                      onChange={(e) => {
                        setSoftwareId(e.target.value);
                        const v = versions.find((x) => x.software_id === e.target.value);
                        setFoundVersionId(v ? v.id : '');
                      }}
                    >
                      {swList.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label>Версия обнаружения *</label>
                    <select
                      required
                      value={foundVersionId}
                      onChange={(e) => setFoundVersionId(e.target.value)}
                    >
                      {swVers.map((v) => (
                        <option key={v.id} value={v.id}>{v.number}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label>Дедлайн</label>
                    <input
                      type="date"
                      value={deadline}
                      onChange={(e) => setDeadline(e.target.value)}
                    />
                  </div>
                </div>
                <label>Приоритет *</label>
                <div className="pills">
                  {PRIORITY_OPTIONS.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      className={`pill ${priority === o.value ? 'active' : ''}`}
                      onClick={() => {
                        setPriority(o.value);
                        setPrioManual(true);
                      }}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <Link className="btn" to={`/projects/${projectId}/bugs`}>Отмена</Link>
                <button className="btn btn-primary" disabled={busy}>
                  {busy ? 'Создание...' : 'Создать тикет'}
                </button>
              </div>
            </div>

            <div>
              <div className="card">
                <div className="nav-cap" style={{ margin: '0 0 10px' }}>ВЛОЖЕНИЯ</div>
                <label className="dropzone">
                  <div>Перетащите или выберите файлы</div>
                  <div className="sub">логи, скриншоты · до 25 МБ</div>
                  <input
                    type="file"
                    multiple
                    hidden
                    onChange={(e) => setFiles(Array.from(e.target.files || []))}
                  />
                </label>
                {files.length > 0 && (
                  <div style={{ marginTop: 10 }}>
                    {files.map((f, i) => (
                      <div key={i} className="sub">📎 {f.name}</div>
                    ))}
                  </div>
                )}
              </div>
              <div className="card">
                <div className="nav-cap" style={{ margin: '0 0 8px' }}>
                  КАК ОФОРМИТЬ ТИКЕТ
                </div>
                <div className="sub">
                  Заголовок — одно предложение о проблеме. Шаги — так, чтобы баг
                  повторил любой участник команды. Логи и скриншоты сокращают
                  время исправления.
                </div>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
