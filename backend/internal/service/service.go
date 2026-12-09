package service

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"bugtracker/internal/db"
	"bugtracker/internal/domain"
	"bugtracker/internal/repository"

	"github.com/google/uuid"
)

var (
	ErrValidation   = errors.New("validation error")
	ErrUnauthorized = errors.New("unauthorized")
	ErrForbidden    = errors.New("forbidden")
	ErrNotFound     = errors.New("not found")
	ErrConflict     = errors.New("conflict")
)

type BugService struct {
	Repo      *repository.BugRepository
	Secret    []byte
	UploadDir string
}

func (s *BugService) Register(
	ctx context.Context, name, email, pass string,
) (string, *domain.User, error) {
	name = strings.TrimSpace(name)
	email = strings.ToLower(strings.TrimSpace(email))
	if name == "" || !strings.Contains(email, "@") || len(pass) < 4 {
		return "", nil, ErrValidation
	}
	if _, err := s.Repo.FindUserByEmail(ctx, email); err == nil {
		return "", nil, ErrConflict
	}
	u := &domain.User{
		ID:           uuid.New(),
		FullName:     name,
		Email:        email,
		PasswordHash: db.HashPassword(pass),
	}
	return s.Sign(u.ID), u, s.Repo.CreateUser(ctx, u)
}

func (s *BugService) Login(
	ctx context.Context, email, pass string,
) (string, *domain.User, error) {
	clean := strings.ToLower(strings.TrimSpace(email))
	u, err := s.Repo.FindUserByEmail(ctx, clean)
	if err != nil || u.PasswordHash != db.HashPassword(pass) {
		return "", nil, ErrUnauthorized
	}
	return s.Sign(u.ID), u, nil
}

func (s *BugService) Sign(uid uuid.UUID) string {
	m := hmac.New(sha256.New, s.Secret)
	m.Write(uid[:])
	sig := base64.RawURLEncoding.EncodeToString(m.Sum(nil))
	return uid.String() + "." + sig
}

func (s *BugService) ParseToken(tok string) (uuid.UUID, error) {
	p1, p2, ok := strings.Cut(tok, ".")
	uid, e1 := uuid.Parse(p1)
	sig, e2 := base64.RawURLEncoding.DecodeString(p2)
	m := hmac.New(sha256.New, s.Secret)
	m.Write(uid[:])
	if !ok || e1 != nil || e2 != nil || !hmac.Equal(sig, m.Sum(nil)) {
		return uuid.Nil, ErrUnauthorized
	}
	return uid, nil
}

type TriageCmd struct {
	Confirmed  bool            `json:"confirmed"`
	AssigneeID *uuid.UUID      `json:"assignee_id"`
	Deadline   string          `json:"deadline"`
	Priority   domain.Priority `json:"priority"`
	Reason     string          `json:"reason"`
}

type FixLink struct {
	URL  string          `json:"url"`
	Kind domain.LinkKind `json:"kind"`
}

type SubmitFixCmd struct {
	TargetVersionID uuid.UUID `json:"target_version_id"`
	Links           []FixLink `json:"links"`
}

type VerifyCmd struct {
	Approved         bool       `json:"approved"`
	Reason           string     `json:"reason"`
	ReleaseVersionID *uuid.UUID `json:"release_version_id"`
}

func (s *BugService) load(
	ctx context.Context,
	uid uuid.UUID,
	key string,
	wantRole domain.Role,
	wantSt domain.BugStatus,
) (*domain.BugReport, domain.Role, error) {
	b, err := s.Repo.GetBug(ctx, key)
	if err != nil {
		return nil, "", ErrNotFound
	}
	r, err := s.Repo.GetMemberRole(ctx, b.ProjectID, uid)
	if err != nil || (wantRole != "" && r != wantRole) || (wantSt != "" && b.Status != wantSt) {
		return nil, "", ErrForbidden
	}
	return b, r, nil
}

func (s *BugService) save(
	ctx context.Context,
	b *domain.BugReport,
	uid uuid.UUID,
	act, det string,
	to ...uuid.UUID,
) (*domain.BugReport, error) {
	if err := s.Repo.UpdateBug(ctx, b); err != nil {
		return nil, err
	}
	_ = s.Repo.AddHistory(ctx, &domain.BugHistory{
		ID: uuid.New(), BugID: b.ID, ActorID: uid, Action: act, Details: det,
	})
	for _, u := range to {
		if u != uuid.Nil && u != uid {
			_ = s.Repo.AddNotification(ctx, &domain.Notification{
				ID: uuid.New(), UserID: u, BugID: &b.ID, Message: b.BugKey + ": " + act,
			})
		}
	}
	return s.Repo.GetBug(ctx, b.ID.String())
}

func (s *BugService) CreateBug(
	ctx context.Context, uid uuid.UUID, b domain.BugReport,
) (*domain.BugReport, error) {
	r, err := s.Repo.GetMemberRole(ctx, b.ProjectID, uid)
	if err != nil || (r != domain.RoleTester && r != domain.RoleLead) {
		return nil, ErrForbidden
	}
	if strings.TrimSpace(b.Title) == "" || strings.TrimSpace(b.Steps) == "" {
		return nil, ErrValidation
	}
	pid, sid, err := s.Repo.GetVersionProjectID(ctx, b.FoundVersionID)
	if err != nil || pid != b.ProjectID || sid != b.SoftwareID {
		return nil, ErrValidation
	}
	if b.Severity == "" {
		b.Severity = domain.SeverityMajor
	}
	if b.Priority == "" {
		b.Priority = domain.SuggestPriority(b.Severity)
	}
	b.ID, b.ReporterID, b.Status = uuid.New(), uid, domain.StatusNew
	if err := s.Repo.CreateBug(ctx, &b); err != nil {
		return nil, err
	}
	leads, _ := s.Repo.ListProjectUsersByRole(ctx, b.ProjectID, domain.RoleLead)
	return s.save(ctx, &b, uid, "создан", b.Title, leads...)
}

func (s *BugService) GetBug(
	ctx context.Context, uid uuid.UUID, key string,
) (*domain.BugDetail, error) {
	b, role, err := s.load(ctx, uid, key, "", "")
	if err != nil {
		return nil, err
	}
	cm, _ := s.Repo.ListComments(ctx, b.ID)
	att, _ := s.Repo.ListAttachments(ctx, b.ID)
	lnk, _ := s.Repo.ListCommitLinks(ctx, b.ID)
	hist, _ := s.Repo.ListHistory(ctx, b.ID)
	return &domain.BugDetail{
		Bug: *b, MyRole: role, Comments: cm,
		Attachments: att, CommitLinks: lnk, History: hist,
	}, nil
}

func (s *BugService) Triage(
	ctx context.Context, uid uuid.UUID, key string, cmd TriageCmd,
) (*domain.BugReport, error) {
	b, _, err := s.load(ctx, uid, key, domain.RoleLead, domain.StatusNew)
	if err != nil {
		return nil, err
	}
	if !cmd.Confirmed {
		b.Status = domain.StatusRejected
		return s.save(ctx, b, uid, "отклонён", cmd.Reason, b.ReporterID)
	}
	if cmd.AssigneeID == nil || cmd.Deadline == "" {
		return nil, ErrValidation
	}
	r, err := s.Repo.GetMemberRole(ctx, b.ProjectID, *cmd.AssigneeID)
	if err != nil || r != domain.RoleDeveloper {
		return nil, ErrValidation
	}
	if cmd.Priority != "" {
		b.Priority = cmd.Priority
	}
	b.AssigneeID = cmd.AssigneeID
	b.Deadline = &cmd.Deadline
	b.Status = domain.StatusAssigned
	return s.save(ctx, b, uid, "назначен", "срок "+cmd.Deadline, *cmd.AssigneeID)
}

func (s *BugService) Take(
	ctx context.Context, uid uuid.UUID, key string,
) (*domain.BugReport, error) {
	b, _, err := s.load(ctx, uid, key, "", domain.StatusAssigned)
	if err != nil || b.AssigneeID == nil || *b.AssigneeID != uid {
		return nil, ErrForbidden
	}
	b.Status = domain.StatusInProgress
	return s.save(ctx, b, uid, "в работе", "взят разработчиком")
}

func (s *BugService) SubmitFix(
	ctx context.Context, uid uuid.UUID, key string, cmd SubmitFixCmd,
) (*domain.BugReport, error) {
	b, _, err := s.load(ctx, uid, key, "", domain.StatusInProgress)
	if err != nil || b.AssigneeID == nil || *b.AssigneeID != uid {
		return nil, ErrForbidden
	}
	pid, _, err := s.Repo.GetVersionProjectID(ctx, cmd.TargetVersionID)
	if err != nil || pid != b.ProjectID || len(cmd.Links) == 0 {
		return nil, ErrValidation
	}
	var links []domain.CommitLink
	for _, in := range cmd.Links {
		if !IsHTTP(in.URL) {
			return nil, ErrValidation
		}
		k := in.Kind
		if k == "" {
			k = domain.LinkCommit
		}
		links = append(links, domain.CommitLink{
			ID:       uuid.New(),
			BugID:    b.ID,
			URL:      strings.TrimSpace(in.URL),
			Kind:     k,
			Verified: checkGitURL(ctx, in.URL),
		})
	}
	if err := s.Repo.AddCommitLinks(ctx, links); err != nil {
		return nil, err
	}
	b.TargetVersionID = &cmd.TargetVersionID
	b.Status = domain.StatusInReview
	return s.save(ctx, b, uid, "на проверке", "исправление отправлено", b.ReporterID)
}

func (s *BugService) Verify(
	ctx context.Context, uid uuid.UUID, key string, cmd VerifyCmd,
) (*domain.BugReport, error) {
	b, _, err := s.load(ctx, uid, key, domain.RoleTester, domain.StatusInReview)
	if err != nil {
		return nil, err
	}
	if cmd.Approved {
		if cmd.ReleaseVersionID != nil {
			b.TargetVersionID = cmd.ReleaseVersionID
		}
		b.Status = domain.StatusClosed
		return s.save(ctx, b, uid, "закрыт", "подтверждено")
	}
	if strings.TrimSpace(cmd.Reason) == "" {
		return nil, ErrValidation
	}
	b.Status = domain.StatusInProgress
	_ = s.Repo.AddComment(ctx, &domain.Comment{
		ID: uuid.New(), BugID: b.ID, AuthorID: uid, Text: "Возврат: " + cmd.Reason,
	})
	var to uuid.UUID
	if b.AssigneeID != nil {
		to = *b.AssigneeID
	}
	return s.save(ctx, b, uid, "в работе", cmd.Reason, to)
}

func (s *BugService) AddAttachment(
	ctx context.Context, uid uuid.UUID, key, name, mime string, size int64, body io.Reader,
) (*domain.Attachment, error) {
	b, _, err := s.load(ctx, uid, key, "", "")
	if err != nil {
		return nil, err
	}
	_ = os.MkdirAll(s.UploadDir, 0o755)
	id := uuid.New()
	dst := filepath.Join(s.UploadDir, id.String())
	data, err := io.ReadAll(body)
	if err != nil || os.WriteFile(dst, data, 0o644) != nil {
		return nil, ErrValidation
	}
	if size == 0 {
		size = int64(len(data))
	}
	a := &domain.Attachment{
		ID: id, BugID: b.ID, FileName: filepath.Base(name),
		MimeType: mime, Size: size, StoragePath: dst,
	}
	return a, s.Repo.AddAttachment(ctx, a)
}

func (s *BugService) GetAttachment(
	ctx context.Context, uid, attID uuid.UUID,
) (*domain.Attachment, error) {
	a, err := s.Repo.GetAttachment(ctx, attID)
	if err != nil {
		return nil, ErrNotFound
	}
	_, _, err = s.load(ctx, uid, a.BugID.String(), "", "")
	return a, err
}

func IsHTTP(raw string) bool {
	u, err := url.ParseRequestURI(strings.TrimSpace(raw))
	return err == nil && (u.Scheme == "http" || u.Scheme == "https") && u.Host != ""
}

func checkGitURL(ctx context.Context, raw string) bool {
	c, cancel := context.WithTimeout(ctx, 1500*time.Millisecond)
	defer cancel()
	req, _ := http.NewRequestWithContext(c, http.MethodHead, raw, nil)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return false
	}
	_ = resp.Body.Close()
	return resp.StatusCode < 400
}
