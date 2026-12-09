CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS projects (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'draft', 'archived')),
    created_by UUID NOT NULL REFERENCES users(id),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS members (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    invited_email TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('lead', 'developer', 'tester')),
    invited_at DATE NOT NULL DEFAULT CURRENT_DATE,
    joined_at DATE,
    UNIQUE (project_id, invited_email)
);

CREATE TABLE IF NOT EXISTS software (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    repo_url TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS versions (
    id UUID PRIMARY KEY,
    software_id UUID NOT NULL REFERENCES software(id) ON DELETE CASCADE,
    number TEXT NOT NULL,
    built_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    status TEXT NOT NULL CHECK (status IN ('candidate', 'released', 'archived'))
);

CREATE SEQUENCE IF NOT EXISTS bug_key_seq START 1043;

CREATE TABLE IF NOT EXISTS bugs (
    id UUID PRIMARY KEY,
    bug_key TEXT NOT NULL UNIQUE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    software_id UUID NOT NULL REFERENCES software(id),
    found_version_id UUID NOT NULL REFERENCES versions(id),
    target_version_id UUID REFERENCES versions(id),
    reporter_id UUID NOT NULL REFERENCES users(id),
    assignee_id UUID REFERENCES users(id),
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    steps TEXT NOT NULL,
    expected_result TEXT NOT NULL DEFAULT '',
    actual_result TEXT NOT NULL DEFAULT '',
    severity TEXT NOT NULL
        CHECK (severity IN ('blocker', 'critical', 'major', 'minor', 'trivial')),
    priority TEXT NOT NULL
        CHECK (priority IN ('urgent', 'high', 'medium', 'low')),
    status TEXT NOT NULL
        CHECK (status IN ('new', 'assigned', 'in_progress', 'in_review', 'closed', 'rejected')),
    deadline DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS comments (
    id UUID PRIMARY KEY,
    bug_id UUID NOT NULL REFERENCES bugs(id) ON DELETE CASCADE,
    author_id UUID NOT NULL REFERENCES users(id),
    text TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS attachments (
    id UUID PRIMARY KEY,
    bug_id UUID NOT NULL REFERENCES bugs(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size BIGINT NOT NULL,
    storage_path TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS commit_links (
    id UUID PRIMARY KEY,
    bug_id UUID NOT NULL REFERENCES bugs(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('commit', 'mr')),
    verified BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bug_history (
    id UUID PRIMARY KEY,
    bug_id UUID NOT NULL REFERENCES bugs(id) ON DELETE CASCADE,
    actor_id UUID NOT NULL REFERENCES users(id),
    action TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    bug_id UUID REFERENCES bugs(id) ON DELETE CASCADE,
    message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
