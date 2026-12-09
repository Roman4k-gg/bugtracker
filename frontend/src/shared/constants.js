export const ROLE_LABELS = { lead: 'Руководитель', developer: 'Разработчик', tester: 'Тестировщик' };

export const STATUS_LABELS = {
  new: 'Новый', assigned: 'Назначен', in_progress: 'В работе',
  in_review: 'На проверке', closed: 'Закрыт', rejected: 'Отклонён',
};

export const KANBAN_STATUSES = ['new', 'assigned', 'in_progress', 'in_review', 'closed'];

export const SEVERITY_OPTIONS = [
  { value: 'blocker', label: 'Блокирующий' },
  { value: 'critical', label: 'Критичный' },
  { value: 'major', label: 'Существенный' },
  { value: 'minor', label: 'Незначительный' },
  { value: 'trivial', label: 'Тривиальный' },
];
export const SEVERITY_LABELS = Object.fromEntries(SEVERITY_OPTIONS.map((o) => [o.value, o.label]));

export const PRIORITY_OPTIONS = [
  { value: 'urgent', label: 'Срочный' },
  { value: 'high', label: 'Высокий' },
  { value: 'medium', label: 'Средний' },
  { value: 'low', label: 'Низкий' },
];
export const PRIORITY_LABELS = Object.fromEntries(PRIORITY_OPTIONS.map((o) => [o.value, o.label]));

export const VERSION_STATUS_LABELS = { candidate: 'кандидат', released: 'выпущена', archived: 'архив' };

export function suggestPriority(sev) {
  if (sev === 'blocker' || sev === 'critical') return 'urgent';
  if (sev === 'major') return 'medium';
  return 'low';
}

export function initials(name = '') {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toLowerCase();
  return name.slice(0, 2).toLowerCase() || '??';
}

export function fmtDate(d) {
  if (!d) return '—';
  const s = String(d).slice(0, 10);
  const [y, m, day] = s.split('-');
  return y && m && day ? `${day}.${m}` : s;
}
