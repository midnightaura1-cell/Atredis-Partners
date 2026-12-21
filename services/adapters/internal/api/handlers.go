package api

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"

	"nexus.lab/adapters/internal/adapters"
)

const requestTimeout = 20 * time.Second

// Handler serves NEXUS SECURITY LAB multichain summary HTTP endpoints.
type Handler struct {
	adapters map[string]adapters.ChainAdapter
	order    []string
}

// NewHandler wires chain adapters into HTTP handlers.
func NewHandler(list []adapters.ChainAdapter) *Handler {
	byName := ByName(list)
	order := make([]string, 0, len(list))
	for _, a := range list {
		order = append(order, a.Name())
	}
	return &Handler{adapters: byName, order: order}
}

func (h *Handler) Routes() chi.Router {
	r := chi.NewRouter()
	r.Get("/health", h.health)
	r.Route("/api/v1", func(r chi.Router) {
		r.Get("/chains", h.allChains)
		r.Get("/chains/{chain}", h.oneChain)
	})
	return r
}

type healthResponse struct {
	Status  string `json:"status"`
	Service string `json:"service"`
}

func (h *Handler) health(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, healthResponse{Status: "ok", Service: "nexus-multichain-adapters"})
}

type chainsResponse struct {
	Chains []adapters.Summary `json:"chains"`
}

func (h *Handler) allChains(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), requestTimeout)
	defer cancel()

	summaries := make([]adapters.Summary, 0, len(h.order))
	for _, name := range h.order {
		summaries = append(summaries, h.adapters[name].Summary(ctx))
	}
	writeJSON(w, http.StatusOK, chainsResponse{Chains: summaries})
}

func (h *Handler) oneChain(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), requestTimeout)
	defer cancel()

	name := strings.ToLower(chi.URLParam(r, "chain"))
	adapter, ok := h.adapters[name]
	if !ok {
		writeJSON(w, http.StatusNotFound, map[string]any{
			"error":     "unknown chain",
			"available": false,
			"chain":     name,
		})
		return
	}
	summary := adapter.Summary(ctx)
	status := http.StatusOK
	if !summary.Available {
		status = http.StatusServiceUnavailable
	}
	writeJSON(w, status, summary)
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}