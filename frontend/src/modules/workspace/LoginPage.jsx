import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, setSession } from '../../shared/api';

const DEMOS = [
  { label: 'человек 3 · Руководитель', email: 'chel3@team.ru' },
  { label: 'человек 2 · Разработчик', email: 'chel2@team.ru' },
  { label: 'человек 1 · Тестировщик', email: 'chel1@team.ru' },
];

export default function LoginPage({ onLogin }) {
  const nav = useNavigate();
  const [reg, setReg] = useState(false);
  const [full_name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPass] = useState('');
  const [err, setErr] = useState('');

  async function submit(e) {
    e.preventDefault();
    setErr('');
    try {
      const res = reg
        ? await api.register({ full_name, email, password })
        : await api.login({ email, password });
      setSession(res.token, res.user);
      onLogin(res.user);
      nav('/projects');
    } catch (ex) {
      setErr(ex.message);
    }
  }

  async function quick(mail) {
    setErr('');
    try {
      const res = await api.login({ email: mail, password: '123456' });
      setSession(res.token, res.user);
      onLogin(res.user);
      nav('/projects');
    } catch (ex) {
      setErr(ex.message);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="card">
        <h2 style={{ margin: '0 0 4px' }}>BugTracker</h2>
        <div className="sub" style={{ marginBottom: 14 }}>
          Система отслеживания дефектов ПО
        </div>
        <div className="seg" style={{ marginBottom: 14 }}>
          <button
            type="button"
            className={!reg ? 'active' : ''}
            onClick={() => setReg(false)}
          >
            Вход
          </button>
          <button
            type="button"
            className={reg ? 'active' : ''}
            onClick={() => setReg(true)}
          >
            Регистрация
          </button>
        </div>
        {err && <div className="err-box">{err}</div>}
        <form onSubmit={submit}>
          {reg && (
            <div className="fg">
              <label>ФИО</label>
              <input required value={full_name} onChange={(e) => setName(e.target.value)} />
            </div>
          )}
          <div className="fg">
            <label>Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="fg">
            <label>Пароль</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPass(e.target.value)}
            />
          </div>
          <button className="btn btn-primary" style={{ width: '100%' }}>
            {reg ? 'Создать аккаунт' : 'Войти'}
          </button>
        </form>
        <div className="sub" style={{ margin: '16px 0 8px' }}>
          Быстрый вход (пароль 123456):
        </div>
        <div className="row">
          {DEMOS.map((d) => (
            <button
              key={d.email}
              type="button"
              className="btn btn-sm"
              onClick={() => quick(d.email)}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
