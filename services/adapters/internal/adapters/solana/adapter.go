package solana

import (
	"context"
	"encoding/json"
	"fmt"

	"nexus.lab/adapters/internal/adapters"
)

// DefaultRPCURL is the public Solana mainnet-beta JSON-RPC cluster endpoint.
const DefaultRPCURL = "https://api.mainnet-beta.solana.com"

// Adapter uses Solana JSON-RPC (getBlockHeight).
//
// Consensus / verification model (no cross-chain bridge):
//   - Tower BFT: validators vote on slots with exponentially increasing lockouts.
//   - Proof of History provides a verifiable delay / ordering hash chain locally;
//     it is not a consensus mechanism on its own but orders entries before voting.
//   - Full nodes replay banks for correctness; this service only reads RPC height.
type Adapter struct {
	RPCURL string
	Client adapters.HTTPDoer
}

func (a *Adapter) Name() string { return "solana" }

func (a *Adapter) rpc() string {
	if a.RPCURL != "" {
		return a.RPCURL
	}
	return DefaultRPCURL
}

type jsonRPCRequest struct {
	JSONRPC string        `json:"jsonrpc"`
	ID      int           `json:"id"`
	Method  string        `json:"method"`
	Params  []any         `json:"params"`
}

type jsonRPCResponse struct {
	Result json.Number     `json:"result"`
	Error  *jsonRPCError   `json:"error,omitempty"`
}

type jsonRPCError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

func (a *Adapter) Summary(ctx context.Context) adapters.Summary {
	source := a.rpc()
	reqBody, _ := json.Marshal(jsonRPCRequest{
		JSONRPC: "2.0",
		ID:      1,
		Method:  "getBlockHeight",
		Params:  []any{},
	})

	body, _, err := adapters.PostJSON(ctx, a.Client, source, reqBody)
	if err != nil {
		return fail(source, err)
	}

	var resp jsonRPCResponse
	if err := json.Unmarshal(body, &resp); err != nil {
		return fail(source, fmt.Errorf("decode JSON-RPC: %w", err))
	}
	if resp.Error != nil {
		return fail(source, fmt.Errorf("JSON-RPC error %d: %s", resp.Error.Code, resp.Error.Message))
	}
	height, err := resp.Result.Int64()
	if err != nil {
		return fail(source, fmt.Errorf("parse block height: %w", err))
	}

	return adapters.Summary{
		Chain:             "solana",
		Network:           "mainnet-beta",
		Available:         true,
		BlockHeight:       &height,
		ConsensusModel:    "Tower BFT with Proof of History ordering",
		VerificationModel: "Replay of transactions against bank state; RPC does not substitute for replay",
		DataSource:        source,
	}
}

func fail(source string, err error) adapters.Summary {
	return adapters.Summary{
		Chain:             "solana",
		Network:           "mainnet-beta",
		Available:         false,
		Error:             err.Error(),
		ConsensusModel:    "Tower BFT with Proof of History ordering",
		VerificationModel: "Replay of transactions against bank state; RPC does not substitute for replay",
		DataSource:        source,
	}
}