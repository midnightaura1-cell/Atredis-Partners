package adapters

import "context"

// Summary is the public shape returned by chain summary endpoints.
// When upstream RPC/LCD calls fail, Available is false and Error is set.
type Summary struct {
	Chain             string         `json:"chain"`
	Network           string         `json:"network,omitempty"`
	Available         bool           `json:"available"`
	Error             string         `json:"error,omitempty"`
	BlockHeight       *int64         `json:"block_height,omitempty"`
	ConsensusModel    string         `json:"consensus_model,omitempty"`
	VerificationModel string         `json:"verification_model,omitempty"`
	DataSource        string         `json:"data_source,omitempty"`
	Extra             map[string]any `json:"extra,omitempty"`
}

// ChainAdapter fetches live chain state from a verified public endpoint only.
type ChainAdapter interface {
	Name() string
	Summary(ctx context.Context) Summary
}