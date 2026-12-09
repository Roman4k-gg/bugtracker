package repository

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"bugtracker/internal/domain"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var ErrNotFound = errors.New("not found")

func qAll[T any](ctx context.Context, p *pgxpool.Pool, sql string, args ...any) ([]T, error) {
	rows, err := p.Query(ctx, sql, args...)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByNameLax[T])
}

func qOne[T any](ctx context.Context, p *pgxpool.Pool, sql string, args ...any) (*T, error) {
	rows, err := p.Query(ctx, sql, args...)
	if err != nil {
		return nil, err
	}
	v, err := pgx.CollectOneRow(rows, pgx.RowToStructByNameLax[T])
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	return &v, err
}

func exec(ctx context.Context, p *pgxpool.Pool, sql string, args ...any) error {
	_, err := p.Exec(ctx, sql, args...)
	return err
}

type BugRepository struct{ Pool *pgxpool.Pool }

func (r *BugRepository) CreateUser(ctx context.Context, u *domain.User) error {
	err := exec(ctx, r.Pool,
		`INSERT INTO users (id, full_name, email, password_hash) VALUES ($1, $2, $3, $4)`,
		u.ID, u.FullName, u.Email, u.PasswordHash,
	)
	if err != nil {
		return err
	}
	return exec(ctx, r.Pool,
		`UPDATE members SET user_id = $1, joined_at = CURRENT_DATE
		 WHERE LOWER(invited_email) = LOWER($2) AND user_id IS NULL`,
		u.ID, u.Email,
	)
}

func (r *BugRepository) FindUserByEmail(ctx context.Context, email string) (*domain.User, error) {
	return qOne[domain.User](ctx, r.Pool,
		`SELECT id, full_name, email, password_hash
		 FROM users WHERE LOWER(email) = LOWER($1)`, email,
	)
}

func (r *BugRepository) FindUserByID(ctx context.Context, id uuid.UUID) (*domain.User, error) {
	return qOne[domain.User](ctx, r.Pool,
		`SELECT id, full_name, email, password_hash FROM users WHERE id = $1`, id,
	)
}

const projectSQL = `
SELECT p.id, p.name, p.code, p.description, p.status, p.created_by, m.role AS my_role,
	COALESCE((
		SELECT s.name || COALESCE(' · ' || (
			SELECT v.number FROM versions v
			WHERE v.software_id = s.id ORDER BY v.built_at DESC LIMIT 1
		), '')
		FROM software s WHERE s.project_id = p.id ORDER BY s.created_at LIMIT 1
	), 'ПО не добавлено') AS software_label,
	(SELECT COUNT(*) FROM bugs b
	 WHERE b.project_id = p.id AND b.status NOT IN ('closed', 'rejected')) AS open_count,
	(SELECT COUNT(*) FROM bugs b
	 WHERE b.project_id = p.id AND b.status = 'in_review') AS review_count,
	(SELECT COUNT(*) FROM bugs b
	 WHERE b.project_id = p.id AND b.status = 'closed') AS closed_count,
	(SELECT COUNT(*) FROM bugs b
	 WHERE b.project_id = p.id AND b.status NOT IN ('closed', 'rejected')
	   AND b.deadline < CURRENT_DATE) AS overdue_count,
	(SELECT COUNT(*) FROM members m2 WHERE m2.project_id = p.id) AS members_count,
	p.updated_at
FROM projects p
JOIN members m ON m.project_id = p.id`

func (r *BugRepository) CreateProject(ctx context.Context, p *domain.Project, email string) error {
	err := exec(ctx, r.Pool,
		`INSERT INTO projects (id, name, code, description, status, created_by)
		 VALUES ($1, $2, $3, $4, $5, $6)`,
		p.ID, p.Name, p.Code, p.Description, p.Status, p.CreatedBy,
	)
	if err != nil {
		return err
	}
	return exec(ctx, r.Pool,
		`INSERT INTO members (id, project_id, user_id, invited_email, role, joined_at)
		 VALUES ($1, $2, $3, $4, 'lead', CURRENT_DATE)`,
		uuid.New(), p.ID, p.CreatedBy, email,
	)
}

func (r *BugRepository) ListUserProjects(ctx context.Context, uid uuid.UUID) ([]domain.Project, error) {
	return qAll[domain.Project](ctx, r.Pool,
		projectSQL+` WHERE m.user_id = $1 ORDER BY p.updated_at DESC`, uid,
	)
}

func (r *BugRepository) GetProject(ctx context.Context, pid, uid uuid.UUID) (*domain.Project, error) {
	return qOne[domain.Project](ctx, r.Pool,
		projectSQL+` WHERE p.id = $1 AND m.user_id = $2`, pid, uid,
	)
}

func (r *BugRepository) GetMemberRole(ctx context.Context, pid, uid uuid.UUID) (domain.Role, error) {
	var role domain.Role
	err := r.Pool.QueryRow(ctx,
		`SELECT role FROM members WHERE project_id = $1 AND user_id = $2`, pid, uid,
	).Scan(&role)
	if err != nil {
		return "", ErrNotFound
	}
	return role, nil
}

func (r *BugRepository) AddMember(ctx context.Context, m *domain.Member) error {
	var uid *uuid.UUID
	var ex uuid.UUID
	err := r.Pool.QueryRow(ctx,
		`SELECT id FROM users WHERE LOWER(email) = LOWER($1)`, m.InvitedEmail,
	).Scan(&ex)
	if err == nil {
		uid = &ex
	}
	return exec(ctx, r.Pool,
		`INSERT INTO members (id, project_id, user_id, invited_email, role, invited_at, joined_at)
		 VALUES ($1, $2, $3, $4, $5, CURRENT_DATE,
		   CASE WHEN $3 IS NOT NULL THEN CURRENT_DATE ELSE NULL END)
		 ON CONFLICT (project_id, invited_email) DO UPDATE SET role = EXCLUDED.role`,
		m.ID, m.ProjectID, uid, m.InvitedEmail, m.Role,
	)
}

func (r *BugRepository) UpdateMemberRole(ctx context.Context, pid, mid uuid.UUID, role domain.Role) error {
	return exec(ctx, r.Pool,
		`UPDATE members SET role = $3 WHERE id = $1 AND project_id = $2`,
		mid, pid, role,
	)
}

func (r *BugRepository) ListMembers(ctx context.Context, pid uuid.UUID) ([]domain.Member, error) {
	return qAll[domain.Member](ctx, r.Pool,
		`SELECT m.id, m.project_id, m.user_id, COALESCE(u.full_name, '') AS full_name,
		        m.invited_email, m.role, m.invited_at::text, m.joined_at::text
		 FROM members m
		 LEFT JOIN users u ON u.id = m.user_id
		 WHERE m.project_id = $1
		 ORDER BY m.invited_at DESC`, pid,
	)
}

func (r *BugRepository) CreateSoftware(ctx context.Context, s *domain.Software) error {
	return exec(ctx, r.Pool,
		`INSERT INTO software (id, project_id, name, repo_url) VALUES ($1, $2, $3, $4)`,
		s.ID, s.ProjectID, s.Name, s.RepoURL,
	)
}

func (r *BugRepository) ListSoftware(ctx context.Context, pid uuid.UUID) ([]domain.Software, error) {
	return qAll[domain.Software](ctx, r.Pool,
		`SELECT id, project_id, name, repo_url
		 FROM software WHERE project_id = $1 ORDER BY created_at`, pid,
	)
}

func (r *BugRepository) CreateVersion(ctx context.Context, v *domain.Version) error {
	return exec(ctx, r.Pool,
		`INSERT INTO versions (id, software_id, number, built_at, status)
		 VALUES ($1, $2, $3, $4, $5)`,
		v.ID, v.SoftwareID, v.Number, v.BuiltAt, v.Status,
	)
}

func (r *BugRepository) ListVersions(ctx context.Context, pid uuid.UUID) ([]domain.Version, error) {
	return qAll[domain.Version](ctx, r.Pool,
		`SELECT v.id, v.software_id, s.name AS software_name, v.number, v.built_at, v.status,
		        (SELECT COUNT(*) FROM bugs b
		         WHERE b.target_version_id = v.id
		           AND b.status IN ('in_review', 'closed')) AS fixed_bugs_count
		 FROM versions v
		 JOIN software s ON s.id = v.software_id
		 WHERE s.project_id = $1
		 ORDER BY v.built_at DESC`, pid,
	)
}

func (r *BugRepository) GetVersionProjectID(ctx context.Context, vid uuid.UUID) (uuid.UUID, uuid.UUID, error) {
	var pid, sid uuid.UUID
	err := r.Pool.QueryRow(ctx,
		`SELECT s.project_id, v.software_id
		 FROM versions v JOIN software s ON s.id = v.software_id
		 WHERE v.id = $1`, vid,
	).Scan(&pid, &sid)
	if err != nil {
		return uuid.Nil, uuid.Nil, ErrNotFound
	}
	return pid, sid, nil
}

func (r *BugRepository) UpdateVersionStatus(ctx context.Context, vid uuid.UUID, st domain.VerState) error {
	return exec(ctx, r.Pool, `UPDATE versions SET status = $2 WHERE id = $1`, vid, st)
}

const bugSQL = `
SELECT b.id, b.bug_key, b.project_id, b.software_id, s.name AS software_name,
	b.found_version_id, fv.number AS found_version_number,
	b.target_version_id, COALESCE(tv.number, '') AS target_version_number,
	b.reporter_id, rep.full_name AS reporter_name,
	b.assignee_id, COALESCE(asg.full_name, '') AS assignee_name,
	b.title, b.description, b.steps, b.expected_result, b.actual_result,
	b.severity, b.priority, b.status, b.deadline::text, b.created_at
FROM bugs b
JOIN software s ON s.id = b.software_id
JOIN versions fv ON fv.id = b.found_version_id
LEFT JOIN versions tv ON tv.id = b.target_version_id
JOIN users rep ON rep.id = b.reporter_id
LEFT JOIN users asg ON asg.id = b.assignee_id`

func (r *BugRepository) CreateBug(ctx context.Context, b *domain.BugReport) error {
	return r.Pool.QueryRow(ctx,
		`INSERT INTO bugs (
			id, bug_key, project_id, software_id, found_version_id, target_version_id,
			reporter_id, assignee_id, title, description, steps,
			expected_result, actual_result, severity, priority, status, deadline
		) VALUES (
			$1, 'BUG-' || nextval('bug_key_seq'), $2, $3, $4, $5,
			$6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16
		) RETURNING bug_key, created_at`,
		b.ID, b.ProjectID, b.SoftwareID, b.FoundVersionID, b.TargetVersionID,
		b.ReporterID, b.AssigneeID, b.Title, b.Description, b.Steps,
		b.ExpectedResult, b.ActualResult, b.Severity, b.Priority, b.Status, b.Deadline,
	).Scan(&b.BugKey, &b.CreatedAt)
}

func (r *BugRepository) GetBug(ctx context.Context, k string) (*domain.BugReport, error) {
	if id, err := uuid.Parse(k); err == nil {
		return qOne[domain.BugReport](ctx, r.Pool, bugSQL+` WHERE b.id = $1`, id)
	}
	if k = strings.ToUpper(strings.TrimSpace(k)); !strings.HasPrefix(k, "BUG-") {
		k = "BUG-" + k
	}
	return qOne[domain.BugReport](ctx, r.Pool, bugSQL+` WHERE UPPER(b.bug_key) = $1`, k)
}

func (r *BugRepository) ListBugs(ctx context.Context, f domain.BugFilter) ([]domain.BugReport, error) {
	w, args := []string{"b.project_id = $1"}, []any{f.ProjectID}
	add := func(cond string, v any) {
		args = append(args, v)
		w = append(w, fmt.Sprintf(cond, len(args)))
	}
	if f.OnlyOpen && f.Status == "" {
		w = append(w, "b.status NOT IN ('closed', 'rejected')")
	}
	if f.Status != "" {
		add("b.status = $%d", f.Status)
	}
	if f.Priority != "" {
		add("b.priority = $%d", f.Priority)
	}
	if uid, err := uuid.Parse(f.AssigneeID); err == nil {
		add("b.assignee_id = $%d", uid)
	}
	if vid, err := uuid.Parse(f.VersionID); err == nil {
		args = append(args, vid)
		w = append(w, fmt.Sprintf("(b.found_version_id = $%d OR b.target_version_id = $%d)", len(args), len(args)))
	}
	if s := strings.TrimSpace(f.Search); s != "" {
		args = append(args, "%"+s+"%")
		w = append(w, fmt.Sprintf("(b.bug_key ILIKE $%d OR b.title ILIKE $%d)", len(args), len(args)))
	}
	sql := bugSQL + ` WHERE ` + strings.Join(w, " AND ") + ` ORDER BY b.created_at DESC`
	return qAll[domain.BugReport](ctx, r.Pool, sql, args...)
}

func (r *BugRepository) UpdateBug(ctx context.Context, b *domain.BugReport) error {
	return exec(ctx, r.Pool,
		`UPDATE bugs
		 SET status = $2, assignee_id = $3, target_version_id = $4,
		     priority = $5, deadline = $6, updated_at = now()
		 WHERE id = $1`,
		b.ID, b.Status, b.AssigneeID, b.TargetVersionID, b.Priority, b.Deadline,
	)
}

func (r *BugRepository) AddComment(ctx context.Context, c *domain.Comment) error {
	return r.Pool.QueryRow(ctx,
		`INSERT INTO comments (id, bug_id, author_id, text)
		 VALUES ($1, $2, $3, $4) RETURNING created_at`,
		c.ID, c.BugID, c.AuthorID, c.Text,
	).Scan(&c.CreatedAt)
}

func (r *BugRepository) ListComments(ctx context.Context, id uuid.UUID) ([]domain.Comment, error) {
	return qAll[domain.Comment](ctx, r.Pool,
		`SELECT c.id, c.bug_id, c.author_id, u.full_name AS author_name, c.text, c.created_at
		 FROM comments c JOIN users u ON u.id = c.author_id
		 WHERE c.bug_id = $1 ORDER BY c.created_at`, id,
	)
}

func (r *BugRepository) AddAttachment(ctx context.Context, a *domain.Attachment) error {
	return exec(ctx, r.Pool,
		`INSERT INTO attachments (id, bug_id, file_name, mime_type, size, storage_path)
		 VALUES ($1, $2, $3, $4, $5, $6)`,
		a.ID, a.BugID, a.FileName, a.MimeType, a.Size, a.StoragePath,
	)
}

func (r *BugRepository) GetAttachment(ctx context.Context, id uuid.UUID) (*domain.Attachment, error) {
	return qOne[domain.Attachment](ctx, r.Pool,
		`SELECT id, bug_id, file_name, mime_type, size, storage_path
		 FROM attachments WHERE id = $1`, id,
	)
}

func (r *BugRepository) ListAttachments(ctx context.Context, id uuid.UUID) ([]domain.Attachment, error) {
	return qAll[domain.Attachment](ctx, r.Pool,
		`SELECT id, bug_id, file_name, mime_type, size, storage_path
		 FROM attachments WHERE bug_id = $1 ORDER BY created_at`, id,
	)
}

func (r *BugRepository) AddCommitLinks(ctx context.Context, links []domain.CommitLink) error {
	for _, l := range links {
		err := exec(ctx, r.Pool,
			`INSERT INTO commit_links (id, bug_id, url, kind, verified) VALUES ($1, $2, $3, $4, $5)`,
			l.ID, l.BugID, l.URL, l.Kind, l.Verified,
		)
		if err != nil {
			return err
		}
	}
	return nil
}

func (r *BugRepository) ListCommitLinks(ctx context.Context, id uuid.UUID) ([]domain.CommitLink, error) {
	return qAll[domain.CommitLink](ctx, r.Pool,
		`SELECT id, bug_id, url, kind, verified
		 FROM commit_links WHERE bug_id = $1 ORDER BY created_at`, id,
	)
}

func (r *BugRepository) AddHistory(ctx context.Context, h *domain.BugHistory) error {
	return exec(ctx, r.Pool,
		`INSERT INTO bug_history (id, bug_id, actor_id, action, details)
		 VALUES ($1, $2, $3, $4, $5)`,
		h.ID, h.BugID, h.ActorID, h.Action, h.Details,
	)
}

func (r *BugRepository) ListHistory(ctx context.Context, id uuid.UUID) ([]domain.BugHistory, error) {
	return qAll[domain.BugHistory](ctx, r.Pool,
		`SELECT h.id, h.bug_id, h.actor_id, u.full_name AS actor_name,
		        h.action, h.details, h.created_at
		 FROM bug_history h JOIN users u ON u.id = h.actor_id
		 WHERE h.bug_id = $1 ORDER BY h.created_at DESC`, id,
	)
}

func (r *BugRepository) ListProjectUsersByRole(ctx context.Context, pid uuid.UUID, role domain.Role) ([]uuid.UUID, error) {
	rows, err := r.Pool.Query(ctx,
		`SELECT user_id FROM members
		 WHERE project_id = $1 AND role = $2 AND user_id IS NOT NULL`, pid, role,
	)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
}

func (r *BugRepository) AddNotification(ctx context.Context, n *domain.Notification) error {
	return exec(ctx, r.Pool,
		`INSERT INTO notifications (id, user_id, bug_id, message) VALUES ($1, $2, $3, $4)`,
		n.ID, n.UserID, n.BugID, n.Message,
	)
}

func (r *BugRepository) ListNotifications(ctx context.Context, uid uuid.UUID) ([]domain.Notification, error) {
	return qAll[domain.Notification](ctx, r.Pool,
		`SELECT id, user_id, bug_id, message, is_read, created_at
		 FROM notifications WHERE user_id = $1
		 ORDER BY created_at DESC LIMIT 30`, uid,
	)
}

func (r *BugRepository) MarkNotificationsRead(ctx context.Context, uid uuid.UUID) error {
	return exec(ctx, r.Pool, `UPDATE notifications SET is_read = true WHERE user_id = $1`, uid)
}
