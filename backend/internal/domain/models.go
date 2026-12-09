package domain

import (
	"time"

	"github.com/google/uuid"
)

type (
	Role      string
	VerState  string
	Severity  string
	Priority  string
	BugStatus string
	LinkKind  string
)

const (
	RoleLead, RoleDeveloper, RoleTester           Role      = "lead", "developer", "tester"
	VerCandidate, VerReleased, VerArchived        VerState  = "candidate", "released", "archived"
	SeverityBlocker, SeverityCritical             Severity  = "blocker", "critical"
	SeverityMajor, SeverityMinor, SeverityTrivial Severity  = "major", "minor", "trivial"
	PriorityUrgent, PriorityHigh                  Priority  = "urgent", "high"
	PriorityMedium, PriorityLow                   Priority  = "medium", "low"
	StatusNew, StatusAssigned, StatusInProgress   BugStatus = "new", "assigned", "in_progress"
	StatusInReview, StatusClosed, StatusRejected  BugStatus = "in_review", "closed", "rejected"
	LinkCommit, LinkMR                            LinkKind  = "commit", "mr"
)

func SuggestPriority(s Severity) Priority {
	if s == SeverityBlocker || s == SeverityCritical {
		return PriorityUrgent
	}
	if s == SeverityMajor {
		return PriorityMedium
	}
	return PriorityLow
}

type User struct {
	ID           uuid.UUID `json:"id" db:"id"`
	FullName     string    `json:"full_name" db:"full_name"`
	Email        string    `json:"email" db:"email"`
	PasswordHash string    `json:"-" db:"password_hash"`
}
type Project struct {
	ID            uuid.UUID `json:"id" db:"id"`
	Name          string    `json:"name" db:"name"`
	Code          string    `json:"code" db:"code"`
	Description   string    `json:"description" db:"description"`
	Status        string    `json:"status" db:"status"`
	CreatedBy     uuid.UUID `json:"-" db:"created_by"`
	MyRole        Role      `json:"my_role,omitempty" db:"my_role"`
	SoftwareLabel string    `json:"software_label,omitempty" db:"software_label"`
	OpenCount     int       `json:"open_count" db:"open_count"`
	ReviewCount   int       `json:"review_count" db:"review_count"`
	ClosedCount   int       `json:"closed_count" db:"closed_count"`
	OverdueCount  int       `json:"overdue_count" db:"overdue_count"`
	MembersCount  int       `json:"members_count" db:"members_count"`
	UpdatedAt     time.Time `json:"updated_at" db:"updated_at"`
}
type Member struct {
	ID           uuid.UUID  `json:"id" db:"id"`
	ProjectID    uuid.UUID  `json:"project_id" db:"project_id"`
	UserID       *uuid.UUID `json:"user_id,omitempty" db:"user_id"`
	FullName     string     `json:"full_name,omitempty" db:"full_name"`
	InvitedEmail string     `json:"invited_email" db:"invited_email"`
	Role         Role       `json:"role" db:"role"`
	InvitedAt    string     `json:"invited_at" db:"invited_at"`
	JoinedAt     *string    `json:"joined_at,omitempty" db:"joined_at"`
}
type Software struct {
	ID        uuid.UUID `json:"id" db:"id"`
	ProjectID uuid.UUID `json:"project_id" db:"project_id"`
	Name      string    `json:"name" db:"name"`
	RepoURL   string    `json:"repo_url" db:"repo_url"`
}
type Version struct {
	ID             uuid.UUID `json:"id" db:"id"`
	SoftwareID     uuid.UUID `json:"software_id" db:"software_id"`
	SoftwareName   string    `json:"software_name,omitempty" db:"software_name"`
	Number         string    `json:"number" db:"number"`
	BuiltAt        time.Time `json:"built_at" db:"built_at"`
	Status         VerState  `json:"status" db:"status"`
	FixedBugsCount int       `json:"fixed_bugs_count" db:"fixed_bugs_count"`
}
type BugReport struct {
	ID               uuid.UUID  `json:"id" db:"id"`
	BugKey           string     `json:"bug_key" db:"bug_key"`
	ProjectID        uuid.UUID  `json:"project_id" db:"project_id"`
	SoftwareID       uuid.UUID  `json:"software_id" db:"software_id"`
	SoftwareName     string     `json:"software_name,omitempty" db:"software_name"`
	FoundVersionID   uuid.UUID  `json:"found_version_id" db:"found_version_id"`
	FoundVersionNum  string     `json:"found_version_number,omitempty" db:"found_version_number"`
	TargetVersionID  *uuid.UUID `json:"target_version_id,omitempty" db:"target_version_id"`
	TargetVersionNum string     `json:"target_version_number,omitempty" db:"target_version_number"`
	ReporterID       uuid.UUID  `json:"reporter_id" db:"reporter_id"`
	ReporterName     string     `json:"reporter_name,omitempty" db:"reporter_name"`
	AssigneeID       *uuid.UUID `json:"assignee_id,omitempty" db:"assignee_id"`
	AssigneeName     string     `json:"assignee_name,omitempty" db:"assignee_name"`
	Title            string     `json:"title" db:"title"`
	Description      string     `json:"description" db:"description"`
	Steps            string     `json:"steps" db:"steps"`
	ExpectedResult   string     `json:"expected_result" db:"expected_result"`
	ActualResult     string     `json:"actual_result" db:"actual_result"`
	Severity         Severity   `json:"severity" db:"severity"`
	Priority         Priority   `json:"priority" db:"priority"`
	Status           BugStatus  `json:"status" db:"status"`
	Deadline         *string    `json:"deadline,omitempty" db:"deadline"`
	CreatedAt        time.Time  `json:"created_at" db:"created_at"`
}
type Comment struct {
	ID         uuid.UUID `json:"id" db:"id"`
	BugID      uuid.UUID `json:"bug_id" db:"bug_id"`
	AuthorID   uuid.UUID `json:"author_id" db:"author_id"`
	AuthorName string    `json:"author_name,omitempty" db:"author_name"`
	Text       string    `json:"text" db:"text"`
	CreatedAt  time.Time `json:"created_at" db:"created_at"`
}
type Attachment struct {
	ID          uuid.UUID `json:"id" db:"id"`
	BugID       uuid.UUID `json:"bug_id" db:"bug_id"`
	FileName    string    `json:"file_name" db:"file_name"`
	MimeType    string    `json:"mime_type" db:"mime_type"`
	Size        int64     `json:"size" db:"size"`
	StoragePath string    `json:"-" db:"storage_path"`
}
type CommitLink struct {
	ID       uuid.UUID `json:"id" db:"id"`
	BugID    uuid.UUID `json:"bug_id" db:"bug_id"`
	URL      string    `json:"url" db:"url"`
	Kind     LinkKind  `json:"kind" db:"kind"`
	Verified bool      `json:"verified" db:"verified"`
}
type BugHistory struct {
	ID        uuid.UUID `json:"id" db:"id"`
	BugID     uuid.UUID `json:"bug_id" db:"bug_id"`
	ActorID   uuid.UUID `json:"actor_id" db:"actor_id"`
	ActorName string    `json:"actor_name,omitempty" db:"actor_name"`
	Action    string    `json:"action" db:"action"`
	Details   string    `json:"details" db:"details"`
	CreatedAt time.Time `json:"created_at" db:"created_at"`
}
type Notification struct {
	ID        uuid.UUID  `json:"id" db:"id"`
	UserID    uuid.UUID  `json:"user_id" db:"user_id"`
	BugID     *uuid.UUID `json:"bug_id,omitempty" db:"bug_id"`
	Message   string     `json:"message" db:"message"`
	IsRead    bool       `json:"is_read" db:"is_read"`
	CreatedAt time.Time  `json:"created_at" db:"created_at"`
}
type BugDetail struct {
	Bug         BugReport    `json:"bug"`
	MyRole      Role         `json:"my_role"`
	Comments    []Comment    `json:"comments"`
	Attachments []Attachment `json:"attachments"`
	CommitLinks []CommitLink `json:"commit_links"`
	History     []BugHistory `json:"history"`
}
type BugFilter struct {
	ProjectID                                       uuid.UUID
	Status, Priority, AssigneeID, VersionID, Search string
	OnlyOpen                                        bool
}
