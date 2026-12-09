import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { getToken, getUser } from './shared/api';

import LoginPage from './modules/workspace/LoginPage';
import ProjectsPage from './modules/workspace/ProjectsPage';
import VersionsPage from './modules/workspace/VersionsPage';
import TeamPage from './modules/workspace/TeamPage';

import BugsListPage from './modules/bugs/BugsListPage';
import KanbanPage from './modules/bugs/KanbanPage';
import BugCreatePage from './modules/bugs/BugCreatePage';
import BugDetailPage from './modules/bugs/BugDetailPage';

export default function App() {
  const [user, setUser] = useState(() => getUser());
  const logout = () => setUser(null);
  const guard = (el) =>
    getToken() && user ? el : <Navigate to="/login" replace />;

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage onLogin={setUser} />} />
        <Route
          path="/projects"
          element={guard(<ProjectsPage user={user} onLogout={logout} />)}
        />
        <Route
          path="/projects/:projectId/versions"
          element={guard(<VersionsPage user={user} onLogout={logout} />)}
        />
        <Route
          path="/projects/:projectId/team"
          element={guard(<TeamPage user={user} onLogout={logout} />)}
        />
        <Route
          path="/projects/:projectId/bugs"
          element={guard(<BugsListPage user={user} onLogout={logout} />)}
        />
        <Route
          path="/projects/:projectId/bugs/new"
          element={guard(<BugCreatePage user={user} onLogout={logout} />)}
        />
        <Route
          path="/projects/:projectId/kanban"
          element={guard(<KanbanPage user={user} onLogout={logout} />)}
        />
        <Route
          path="/bugs/:id"
          element={guard(<BugDetailPage user={user} onLogout={logout} />)}
        />
        <Route path="*" element={<Navigate to="/projects" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
