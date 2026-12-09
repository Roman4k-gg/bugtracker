package service

import (
	"testing"

	"bugtracker/internal/domain"

	"github.com/google/uuid"
)

func TestHelpersAndAuth(t *testing.T) {
	if domain.SuggestPriority(domain.SeverityCritical) != domain.PriorityUrgent {
		t.Fatal("critical should suggest urgent")
	}
	if domain.SuggestPriority(domain.SeverityMajor) != domain.PriorityMedium {
		t.Fatal("major should suggest medium")
	}
	if !IsHTTP("https://github.com/team/repo/commit/abc") || IsHTTP("not-a-url") {
		t.Fatal("url check failed")
	}
	s := &BugService{Secret: []byte("test")}
	uid := uuid.New()
	parsed, err := s.ParseToken(s.Sign(uid))
	if err != nil || parsed != uid {
		t.Fatalf("token mismatch: %v", err)
	}
}
