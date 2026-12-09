package controller

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"bugtracker/internal/domain"
	"bugtracker/internal/repository"
	"bugtracker/internal/service"

	"github.com/google/uuid"
)

type BugController struct {
	Repo *repository.BugRepository
	Svc  *service.BugService
}

func Reply(w http.ResponseWriter, code int, data any, err error) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if err != nil {
		code = 500
		errMap := map[error]int{
			service.ErrValidation:   400,
			service.ErrUnauthorized: 401,
			service.ErrForbidden:    403,
			service.ErrNotFound:     404,
			service.ErrConflict:     409,
		}
		for t, st := range errMap {
			if errors.Is(err, t) {
				code = st
			}
		}
		data = map[string]string{"error": err.Error()}
	}
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(data)
}

func decode(r *http.Request, dst any) error {
	if json.NewDecoder(r.Body).Decode(dst) != nil {
		return service.ErrValidation
	}
	return nil
}

func (c *BugController) pid(r *http.Request, uid uuid.UUID, lead bool) (uuid.UUID, error) {
	id, err := uuid.Parse(r.PathValue("projectID"))
	if err != nil {
		return uuid.Nil, service.ErrValidation
	}
	role, err := c.Repo.GetMemberRole(r.Context(), id, uid)
	if err != nil || (lead && role != domain.RoleLead) {
		return uuid.Nil, service.ErrForbidden
	}
	return id, nil
}

type bugOpFn[T any] func(context.Context, uuid.UUID, string, T) (*domain.BugReport, error)

func bugOp[T any](r *http.Request, uid uuid.UUID, fn bugOpFn[T]) (int, any, error) {
	var cmd T
	if decode(r, &cmd) != nil {
		return 0, nil, service.ErrValidation
	}
	b, err := fn(r.Context(), uid, r.PathValue("id"), cmd)
	return 200, b, err
}

func (c *BugController) AuthHandler(reg bool) func(*http.Request) (int, any, error) {
	return func(r *http.Request) (int, any, error) {
		var q struct {
			FullName string `json:"full_name"`
			Email    string `json:"email"`
			Password string `json:"password"`
		}
		if decode(r, &q) != nil {
			return 0, nil, service.ErrValidation
		}
		if reg {
			tok, u, err := c.Svc.Register(r.Context(), q.FullName, q.Email, q.Password)
			return 201, map[string]any{"token": tok, "user": u}, err
		}
		tok, u, err := c.Svc.Login(r.Context(), q.Email, q.Password)
		return 200, map[string]any{"token": tok, "user": u}, err
	}
}

func (c *BugController) Me(r *http.Request, uid uuid.UUID) (int, any, error) {
	u, err := c.Repo.FindUserByID(r.Context(), uid)
	return 200, u, err
}

func (c *BugController) ListProjects(r *http.Request, uid uuid.UUID) (int, any, error) {
	items, err := c.Repo.ListUserProjects(r.Context(), uid)
	return 200, items, err
}

func (c *BugController) CreateProject(r *http.Request, uid uuid.UUID) (int, any, error) {
	var p domain.Project
	u, err := c.Repo.FindUserByID(r.Context(), uid)
	if decode(r, &p) != nil || err != nil {
		return 0, nil, service.ErrValidation
	}
	p.Name = strings.TrimSpace(p.Name)
	p.Code = strings.ToUpper(strings.TrimSpace(p.Code))
	if p.Name == "" || p.Code == "" {
		return 0, nil, service.ErrValidation
	}
	p.ID, p.CreatedBy, p.MyRole = uuid.New(), uid, domain.RoleLead
	if p.Status == "" {
		p.Status = "active"
	}
	return 201, p, c.Repo.CreateProject(r.Context(), &p, u.Email)
}

func (c *BugController) GetProject(r *http.Request, uid uuid.UUID) (int, any, error) {
	pid, err := c.pid(r, uid, false)
	if err != nil {
		return 0, nil, err
	}
	p, err := c.Repo.GetProject(r.Context(), pid, uid)
	return 200, p, err
}

func (c *BugController) Members(r *http.Request, uid uuid.UUID) (int, any, error) {
	pid, err := c.pid(r, uid, r.Method == http.MethodPost)
	if err != nil {
		return 0, nil, err
	}
	if r.Method == http.MethodGet {
		items, err := c.Repo.ListMembers(r.Context(), pid)
		return 200, items, err
	}
	var q struct {
		Email string      `json:"email"`
		Role  domain.Role `json:"role"`
	}
	if decode(r, &q) != nil {
		return 0, nil, service.ErrValidation
	}
	m := domain.Member{
		ID:           uuid.New(),
		ProjectID:    pid,
		InvitedEmail: strings.ToLower(strings.TrimSpace(q.Email)),
		Role:         q.Role,
		InvitedAt:    time.Now().Format("2006-01-02"),
	}
	return 201, m, c.Repo.AddMember(r.Context(), &m)
}

func (c *BugController) UpdateMemberRole(r *http.Request, uid uuid.UUID) (int, any, error) {
	pid, err := c.pid(r, uid, true)
	mid, e2 := uuid.Parse(r.PathValue("memberID"))
	var q struct {
		Role domain.Role `json:"role"`
	}
	if err != nil || e2 != nil || decode(r, &q) != nil {
		return 0, nil, service.ErrValidation
	}
	err = c.Repo.UpdateMemberRole(r.Context(), pid, mid, q.Role)
	return 200, map[string]string{"status": "ok"}, err
}

func (c *BugController) Software(r *http.Request, uid uuid.UUID) (int, any, error) {
	pid, err := c.pid(r, uid, r.Method == http.MethodPost)
	if err != nil {
		return 0, nil, err
	}
	if r.Method == http.MethodGet {
		items, err := c.Repo.ListSoftware(r.Context(), pid)
		return 200, items, err
	}
	var sw domain.Software
	if decode(r, &sw) != nil || strings.TrimSpace(sw.Name) == "" || !service.IsHTTP(sw.RepoURL) {
		return 0, nil, service.ErrValidation
	}
	sw.ID, sw.ProjectID = uuid.New(), pid
	return 201, sw, c.Repo.CreateSoftware(r.Context(), &sw)
}

func (c *BugController) Versions(r *http.Request, uid uuid.UUID) (int, any, error) {
	pid, err := c.pid(r, uid, r.Method == http.MethodPost)
	if err != nil {
		return 0, nil, err
	}
	if r.Method == http.MethodGet {
		items, err := c.Repo.ListVersions(r.Context(), pid)
		return 200, items, err
	}
	var q struct {
		SoftwareID uuid.UUID       `json:"software_id"`
		Number     string          `json:"number"`
		BuiltAt    string          `json:"built_at"`
		Status     domain.VerState `json:"status"`
	}
	if decode(r, &q) != nil {
		return 0, nil, service.ErrValidation
	}
	t, e2 := time.Parse("2006-01-02", q.BuiltAt)
	if e2 != nil {
		t = time.Now()
	}
	if q.Status == "" {
		q.Status = domain.VerCandidate
	}
	v := domain.Version{
		ID: uuid.New(), SoftwareID: q.SoftwareID,
		Number: strings.TrimSpace(q.Number), BuiltAt: t, Status: q.Status,
	}
	return 201, v, c.Repo.CreateVersion(r.Context(), &v)
}

func (c *BugController) UpdateVersionStatus(r *http.Request, uid uuid.UUID) (int, any, error) {
	vid, err := uuid.Parse(r.PathValue("versionID"))
	var q struct {
		Status domain.VerState `json:"status"`
	}
	if err != nil || decode(r, &q) != nil {
		return 0, nil, service.ErrValidation
	}
	pid, _, err := c.Repo.GetVersionProjectID(r.Context(), vid)
	role, e2 := c.Repo.GetMemberRole(r.Context(), pid, uid)
	if err != nil || e2 != nil || role != domain.RoleLead {
		return 0, nil, service.ErrForbidden
	}
	return 200, map[string]string{"status": "ok"}, c.Repo.UpdateVersionStatus(r.Context(), vid, q.Status)
}

func (c *BugController) CreateBug(r *http.Request, uid uuid.UUID) (int, any, error) {
	var b domain.BugReport
	if decode(r, &b) != nil {
		return 0, nil, service.ErrValidation
	}
	out, err := c.Svc.CreateBug(r.Context(), uid, b)
	return 201, out, err
}

func (c *BugController) ListBugs(r *http.Request, uid uuid.UUID) (int, any, error) {
	pidStr := r.PathValue("projectID")
	if pidStr == "" {
		pidStr = r.URL.Query().Get("project_id")
	}
	pid, err := uuid.Parse(pidStr)
	if err != nil {
		return 0, nil, service.ErrValidation
	}
	if _, err := c.Repo.GetMemberRole(r.Context(), pid, uid); err != nil {
		return 0, nil, service.ErrForbidden
	}
	q := r.URL.Query()
	items, err := c.Repo.ListBugs(r.Context(), domain.BugFilter{
		ProjectID:  pid,
		Status:     q.Get("status"),
		Priority:   q.Get("priority"),
		AssigneeID: q.Get("assignee_id"),
		VersionID:  q.Get("version_id"),
		Search:     q.Get("search"),
		OnlyOpen:   q.Get("only_open") == "true",
	})
	return 200, items, err
}

func (c *BugController) GetBug(r *http.Request, uid uuid.UUID) (int, any, error) {
	d, err := c.Svc.GetBug(r.Context(), uid, r.PathValue("id"))
	return 200, d, err
}
func (c *BugController) Triage(r *http.Request, uid uuid.UUID) (int, any, error) {
	return bugOp(r, uid, c.Svc.Triage)
}
func (c *BugController) SubmitFix(r *http.Request, uid uuid.UUID) (int, any, error) {
	return bugOp(r, uid, c.Svc.SubmitFix)
}
func (c *BugController) Verify(r *http.Request, uid uuid.UUID) (int, any, error) {
	return bugOp(r, uid, c.Svc.Verify)
}
func (c *BugController) Take(r *http.Request, uid uuid.UUID) (int, any, error) {
	b, err := c.Svc.Take(r.Context(), uid, r.PathValue("id"))
	return 200, b, err
}

func (c *BugController) AddComment(r *http.Request, uid uuid.UUID) (int, any, error) {
	var q struct {
		Text string `json:"text"`
	}
	b, err := c.Repo.GetBug(r.Context(), r.PathValue("id"))
	if decode(r, &q) != nil || err != nil {
		return 0, nil, service.ErrNotFound
	}
	_, roleErr := c.Repo.GetMemberRole(r.Context(), b.ProjectID, uid)
	if roleErr != nil || strings.TrimSpace(q.Text) == "" {
		return 0, nil, service.ErrValidation
	}
	cm := domain.Comment{
		ID: uuid.New(), BugID: b.ID, AuthorID: uid, Text: strings.TrimSpace(q.Text),
	}
	return 201, cm, c.Repo.AddComment(r.Context(), &cm)
}

func (c *BugController) UploadAttachment(r *http.Request, uid uuid.UUID) (int, any, error) {
	if r.ParseMultipartForm(25<<20) != nil {
		return 0, nil, service.ErrValidation
	}
	file, hdr, err := r.FormFile("file")
	if err != nil {
		return 0, nil, service.ErrValidation
	}
	defer file.Close()
	a, err := c.Svc.AddAttachment(
		r.Context(), uid, r.PathValue("id"),
		hdr.Filename, hdr.Header.Get("Content-Type"), hdr.Size, file,
	)
	return 201, a, err
}

func (c *BugController) DownloadAttachment(w http.ResponseWriter, r *http.Request, uid uuid.UUID) {
	id, err := uuid.Parse(r.PathValue("id"))
	a, e2 := c.Svc.GetAttachment(r.Context(), uid, id)
	if err != nil || e2 != nil {
		Reply(w, 404, nil, service.ErrNotFound)
		return
	}
	w.Header().Set("Content-Type", a.MimeType)
	w.Header().Set("Content-Disposition", fmt.Sprintf(`inline; filename="%s"`, a.FileName))
	http.ServeFile(w, r, a.StoragePath)
}

func (c *BugController) Notifications(r *http.Request, uid uuid.UUID) (int, any, error) {
	if r.Method == http.MethodPost {
		return 200, map[string]string{"status": "ok"}, c.Repo.MarkNotificationsRead(r.Context(), uid)
	}
	items, err := c.Repo.ListNotifications(r.Context(), uid)
	return 200, items, err
}
