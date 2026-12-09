package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"strings"

	"bugtracker/internal/controller"
	"bugtracker/internal/db"
	"bugtracker/internal/repository"
	"bugtracker/internal/service"

	"github.com/google/uuid"
)

func main() {
	dsn := env("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/bugtracker?sslmode=disable")
	secret := env("JWT_SECRET", "dev-secret")
	port := env("PORT", "8080")
	uploads := env("UPLOAD_DIR", "./uploads")

	ctx := context.Background()
	pool, err := db.Connect(ctx, dsn)
	if err != nil {
		log.Fatal(err)
	}
	defer pool.Close()
	if db.Migrate(ctx, pool) != nil || db.SeedDemo(ctx, pool) != nil {
		log.Fatal("db init failed")
	}

	repo := &repository.BugRepository{Pool: pool}
	svc := &service.BugService{Repo: repo, Secret: []byte(secret), UploadDir: uploads}
	c := &controller.BugController{Repo: repo, Svc: svc}

	mux := http.NewServeMux()
	uidFrom := func(r *http.Request) (uuid.UUID, error) {
		t := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
		if t == "" {
			t = r.URL.Query().Get("token")
		}
		return svc.ParseToken(t)
	}
	pub := func(pat string, fn func(*http.Request) (int, any, error)) {
		mux.HandleFunc(pat, func(w http.ResponseWriter, r *http.Request) {
			k, d, e := fn(r)
			controller.Reply(w, k, d, e)
		})
	}
	auth := func(pat string, fn func(*http.Request, uuid.UUID) (int, any, error)) {
		mux.HandleFunc(pat, func(w http.ResponseWriter, r *http.Request) {
			uid, err := uidFrom(r)
			if err != nil {
				controller.Reply(w, 401, nil, err)
				return
			}
			k, d, e := fn(r, uid)
			controller.Reply(w, k, d, e)
		})
	}

	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(`{"status":"ok"}`))
	})
	mux.HandleFunc("GET /api/attachments/{id}", func(w http.ResponseWriter, r *http.Request) {
		uid, err := uidFrom(r)
		if err != nil {
			controller.Reply(w, 401, nil, err)
			return
		}
		c.DownloadAttachment(w, r, uid)
	})

	pub("POST /api/auth/register", c.AuthHandler(true))
	pub("POST /api/auth/login", c.AuthHandler(false))

	routes := map[string]func(*http.Request, uuid.UUID) (int, any, error){
		"GET /api/auth/me":                                   c.Me,
		"GET /api/projects":                                  c.ListProjects,
		"POST /api/projects":                                 c.CreateProject,
		"GET /api/projects/{projectID}":                      c.GetProject,
		"GET /api/projects/{projectID}/members":              c.Members,
		"POST /api/projects/{projectID}/members":             c.Members,
		"PATCH /api/projects/{projectID}/members/{memberID}": c.UpdateMemberRole,
		"GET /api/projects/{projectID}/software":             c.Software,
		"POST /api/projects/{projectID}/software":            c.Software,
		"GET /api/projects/{projectID}/versions":             c.Versions,
		"POST /api/projects/{projectID}/versions":            c.Versions,
		"PATCH /api/versions/{versionID}":                    c.UpdateVersionStatus,
		"POST /api/bugs":                                     c.CreateBug,
		"GET /api/bugs":                                      c.ListBugs,
		"GET /api/projects/{projectID}/bugs":                 c.ListBugs,
		"GET /api/bugs/{id}":                                 c.GetBug,
		"POST /api/bugs/{id}/triage":                         c.Triage,
		"POST /api/bugs/{id}/take":                           c.Take,
		"POST /api/bugs/{id}/fix":                            c.SubmitFix,
		"POST /api/bugs/{id}/verify":                         c.Verify,
		"POST /api/bugs/{id}/comments":                       c.AddComment,
		"POST /api/bugs/{id}/attachments":                    c.UploadAttachment,
		"GET /api/notifications":                             c.Notifications,
		"POST /api/notifications/read-all":                   c.Notifications,
	}
	for pat, fn := range routes {
		auth(pat, fn)
	}

	log.Fatal(http.ListenAndServe(":"+port, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET,POST,PATCH,OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type,Authorization")
		if r.Method == http.MethodOptions {
			w.WriteHeader(204)
			return
		}
		mux.ServeHTTP(w, r)
	})))
}

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}
