package api

import (
	"nexus.lab/adapters/internal/adapters"
	"nexus.lab/adapters/internal/adapters/bitcoin"
	"nexus.lab/adapters/internal/adapters/cosmos"
	"nexus.lab/adapters/internal/adapters/ethereum"
	"nexus.lab/adapters/internal/adapters/solana"
)

// Config overrides default public RPC/LCD endpoints (tests and deployments).
type Config struct {
	BitcoinBlockstreamBase string
	EthereumRPCURL         string
	SolanaRPCURL           string
	CosmosLCDBase          string
	HTTPClient             adapters.HTTPDoer
}

// NewRegistry builds independent chain adapters. There is no shared universal bridge type.
func NewRegistry(cfg Config) []adapters.ChainAdapter {
	client := cfg.HTTPClient
	return []adapters.ChainAdapter{
		&bitcoin.Adapter{BaseURL: cfg.BitcoinBlockstreamBase, Client: client},
		&ethereum.Adapter{RPCURL: cfg.EthereumRPCURL, Client: client},
		&solana.Adapter{RPCURL: cfg.SolanaRPCURL, Client: client},
		&cosmos.Adapter{LCDBase: cfg.CosmosLCDBase, Client: client},
	}
}

// ByName indexes adapters by chain name.
func ByName(list []adapters.ChainAdapter) map[string]adapters.ChainAdapter {
	out := make(map[string]adapters.ChainAdapter, len(list))
	for _, a := range list {
		out[a.Name()] = a
	}
	return out
}