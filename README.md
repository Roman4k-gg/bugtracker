# BugTracker (Go + React + PostgreSQL)

Компактная реализация системы отслеживания дефектов по макетам Figma (Э1–Э7) и диаграммам (МПО, диаграмма активности, диаграммы последовательности, СЦ-A..СЦ-F).

## Запуск

```bash
docker compose up --build
```

- Приложение: `http://localhost:3000`
- API Health: `http://localhost:8080/api/health`
- Демо-аккаунты (пароль `123456`, также есть кнопки быстрого входа на экране логина):
  - `chel3@team.ru` (`человек 3`) — **Руководитель**
  - `chel2@team.ru` (`человек 2`) — **Разработчик**
  - `chel1@team.ru` (`человек 1`) — **Тестировщик**

## Разделение на 3 человек

- **Backend (Go + PostgreSQL) — твоя часть** (`backend/`):
  - `internal/db/schema.sql` + `seed.sql` + `db.go` — схема PostgreSQL, автомиграция, демо-сид «Сайт биржи труда» и «PathWise».
  - `internal/domain/models.go` — сущности МПО и `SuggestPriority`.
  - `internal/repository/repo.go` — `BugRepository` (PostgreSQL через `pgxpool` + `pgx.CollectRows`).
  - `internal/service/service.go` — `BugService` (`CreateBug`, `GetBug`, `Triage`, `Take`, `SubmitFix` + проверка Git URL, `Verify`, `AddAttachment`, HMAC-авторизация).
  - `internal/controller/controller.go` + `cmd/server/main.go` — `BugController` и роутинг `net/http`.
- **Frontend 1 (React)** (`frontend/src/modules/workspace/`):
  - `Sidebar.jsx`, `LoginPage.jsx`, `ProjectsPage.jsx` (**Э1**), `VersionsPage.jsx` (**Э6**), `TeamPage.jsx` (**Э7**).
- **Frontend 2 (React)** (`frontend/src/modules/bugs/`):
  - `BugsListPage.jsx` (**Э2**), `KanbanPage.jsx` (**Э3**), `BugCreatePage.jsx` (**Э4**), `BugDetailPage.jsx` (**Э5**).
