package cosmos_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"nexus.lab/adapters/internal/adapters/cosmos"
)

func TestSummary_success(t *testing.T) {
	t.Parallel()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/cosmos/base/tendermint/v1beta1/blocks/latest" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"block":{"header":{"height":"23456789"}}}`))
	}))
	defer srv.Close()

	a := &cosmos.Adapter{LCDBase: srv.URL, Client: srv.Client()}
	sum := a.Summary(context.Background())
	if !sum.Available {
		t.Fatalf("expected available, got %q", sum.Error)
	}
	if sum.BlockHeight == nil || *sum.BlockHeight != 23456789 {
		t.Fatalf("unexpected height %#v", sum.BlockHeight)
	}
}