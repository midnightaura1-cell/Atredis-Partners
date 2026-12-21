package solana_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"nexus.lab/adapters/internal/adapters/solana"
)

func TestSummary_success(t *testing.T) {
	t.Parallel()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"jsonrpc":"2.0","id":1,"result":305000000}`))
	}))
	defer srv.Close()

	a := &solana.Adapter{RPCURL: srv.URL, Client: srv.Client()}
	sum := a.Summary(context.Background())
	if !sum.Available {
		t.Fatalf("expected available, got %q", sum.Error)
	}
	if sum.BlockHeight == nil || *sum.BlockHeight != 305000000 {
		t.Fatalf("unexpected height %#v", sum.BlockHeight)
	}
}