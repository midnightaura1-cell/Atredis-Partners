package bitcoin_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"nexus.lab/adapters/internal/adapters/bitcoin"
)

func TestSummary_success(t *testing.T) {
	t.Parallel()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/blocks/tip/height":
			_, _ = w.Write([]byte("876543"))
		case "/api/blocks/tip/hash":
			_, _ = w.Write([]byte("abc000"))
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	a := &bitcoin.Adapter{BaseURL: srv.URL + "/api", Client: srv.Client()}
	sum := a.Summary(context.Background())
	if !sum.Available {
		t.Fatalf("expected available, got error %q", sum.Error)
	}
	if sum.BlockHeight == nil || *sum.BlockHeight != 876543 {
		t.Fatalf("unexpected height %#v", sum.BlockHeight)
	}
	if sum.Extra["tip_hash"] != "abc000" {
		t.Fatalf("unexpected tip_hash %#v", sum.Extra["tip_hash"])
	}
}

func TestSummary_upstreamError(t *testing.T) {
	t.Parallel()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "fail", http.StatusBadGateway)
	}))
	defer srv.Close()

	a := &bitcoin.Adapter{BaseURL: srv.URL, Client: srv.Client()}
	sum := a.Summary(context.Background())
	if sum.Available {
		t.Fatal("expected unavailable")
	}
	if sum.Error == "" {
		t.Fatal("expected error message")
	}
}