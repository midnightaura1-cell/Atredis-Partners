package api_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"nexus.lab/adapters/internal/adapters"
	"nexus.lab/adapters/internal/api"
)

type stubAdapter struct {
	name    string
	summary adapters.Summary
}

func (s *stubAdapter) Name() string { return s.name }
func (s *stubAdapter) Summary(ctx context.Context) adapters.Summary {
	return s.summary
}

func TestHealth(t *testing.T) {
	h := api.NewHandler([]adapters.ChainAdapter{
		&stubAdapter{name: "bitcoin", summary: adapters.Summary{Chain: "bitcoin", Available: true}},
	})
	ts := httptest.NewServer(h.Routes())
	defer ts.Close()

	resp, err := http.Get(ts.URL + "/health")
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status %d", resp.StatusCode)
	}
}

func TestOneChain_unavailable(t *testing.T) {
	h := api.NewHandler([]adapters.ChainAdapter{
		&stubAdapter{
			name: "ethereum",
			summary: adapters.Summary{
				Chain:     "ethereum",
				Available: false,
				Error:     "HTTP 503",
			},
		},
	})
	ts := httptest.NewServer(h.Routes())
	defer ts.Close()

	resp, err := http.Get(ts.URL + "/api/v1/chains/ethereum")
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusServiceUnavailable {
		t.Fatalf("status %d", resp.StatusCode)
	}
	var body adapters.Summary
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if body.Available {
		t.Fatal("expected available false")
	}
}