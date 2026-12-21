package ethereum

import (
	"context"
	"encoding/json"
	"fmt"
	"math/big"
	"strings"

	"nexus.lab/adapters/internal/adapters"
)

// DefaultJSONRPCURL is a public Ethereum mainnet JSON-RPC endpoint (PublicNode).
const DefaultJSONRPCURL = "https://ethereum.publicnode.com"

// Adapter calls a standard eth_* JSON-RPC endpoint.
//
// Consensus / verification model (no cross-chain bridge):
//   - Proof-of-Stake via Gasper: LMD-GHOST fork choice plus Casper FFG finality.
//   - Validators attest to blocks; justified/finalized checkpoints constrain reorgs.
//   - Execution-layer clients verify block validity, state transitions, and receipts;
//     light clients rely on sync committee proofs (post-merge).
//   - This service only queries eth_blockNumber; it does not execute or prove state.
type Adapter struct {
	RPCURL string
	Client adapters.HTTPDoer
}

func (a *Adapter) Name() string { return "ethereum" }

func (a *Adapter) rpc() string {
	if a.RPCURL != "" {
		return a.RPCURL
	}
	return DefaultJSONRPCURL
}

type jsonRPCRequest struct {
	JSONRPC string        `json:"jsonrpc"`
	Method  string        `json:"method"`
	Params  []any         `json:"params"`
	ID      int           `json:"id"`
}

type jsonRPCResponse struct {
	Result string          `json:"result"`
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
		Method:  "eth_blockNumber",
		Params:  []any{},
		ID:      1,
	})

	body, _, err := adapters.PostJSON(ctx, a.Client, source, reqBody)
	if err != nil {
		return unavailable(source, err)
	}

	var resp jsonRPCResponse
	if err := json.Unmarshal(body, &resp); err != nil {
		return unavailable(source, fmt.Errorf("decode JSON-RPC: %w", err))
	}
	if resp.Error != nil {
		return unavailable(source, fmt.Errorf("JSON-RPC error %d: %s", resp.Error.Code, resp.Error.Message))
	}
	height, err := hexToInt64(resp.Result)
	if err != nil {
		return unavailable(source, err)
	}

	return adapters.Summary{
		Chain:             "ethereum",
		Network:           "mainnet",
		Available:         true,
		BlockHeight:       &height,
		ConsensusModel:    "Proof-of-Stake (Gasper: LMD-GHOST + Casper FFG)",
		VerificationModel: "Execution-layer full validation; light client via sync committee",
		DataSource:        source,
	}
}

func unavailable(source string, err error) adapters.Summary {
	return adapters.Summary{
		Chain:             "ethereum",
		Network:           "mainnet",
		Available:         false,
		Error:             err.Error(),
		ConsensusModel:    "Proof-of-Stake (Gasper: LMD-GHOST + Casper FFG)",
		VerificationModel: "Execution-layer full validation; light client via sync committee",
		DataSource:        source,
	}
}

func hexToInt64(hex string) (int64, error) {
	hex = strings.TrimSpace(hex)
	hex = strings.TrimPrefix(hex, "0x")
	if hex == "" {
		return 0, fmt.Errorf("empty hex block number")
	}
	n := new(big.Int)
	if _, ok := n.SetString(hex, 16); !ok {
		return 0, fmt.Errorf("invalid hex block number %q", hex)
	}
	if !n.IsInt64() {
		return 0, fmt.Errorf("block number overflows int64")
	}
	return n.Int64(), nil
}