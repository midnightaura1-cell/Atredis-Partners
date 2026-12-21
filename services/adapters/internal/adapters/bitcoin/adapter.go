package bitcoin

import (
	"context"
	"fmt"
	"strconv"
	"strings"

	"nexus.lab/adapters/internal/adapters"
)

// DefaultBlockstreamBase is the verified public Blockstream.info REST API (mainnet).
const DefaultBlockstreamBase = "https://blockstream.info/api"

// Adapter reads chain tip from Blockstream (or a compatible base URL).
//
// Consensus / verification model (no cross-chain bridge):
//   - Nakamoto Proof-of-Work: blocks are valid if they meet the difficulty target
//     and extend the chain with the most accumulated work.
//   - Full-node verification independently checks block headers, merkle roots,
//     and script rules; SPV clients verify merkle inclusion proofs against headers.
//   - This service only reports tip height/hash from a public indexer; it does not
//     re-validate blocks locally.
type Adapter struct {
	BaseURL string
	Client  adapters.HTTPDoer
}

func (a *Adapter) Name() string { return "bitcoin" }

func (a *Adapter) base() string {
	if a.BaseURL != "" {
		return strings.TrimRight(a.BaseURL, "/")
	}
	return DefaultBlockstreamBase
}

func (a *Adapter) Summary(ctx context.Context) adapters.Summary {
	base := a.base()
	source := base + "/blocks/tip/height"

	body, _, err := adapters.Get(ctx, a.Client, source)
	if err != nil {
		return adapters.Summary{
			Chain:             "bitcoin",
			Network:           "mainnet",
			Available:         false,
			Error:             err.Error(),
			ConsensusModel:    "Proof-of-Work (Nakamoto)",
			VerificationModel: "Full-node header & script validation; SPV via merkle proofs",
			DataSource:        source,
		}
	}

	heightStr := strings.TrimSpace(string(body))
	height, parseErr := strconv.ParseInt(heightStr, 10, 64)
	if parseErr != nil {
		return adapters.Summary{
			Chain:             "bitcoin",
			Network:           "mainnet",
			Available:         false,
			Error:             fmt.Sprintf("parse height: %v", parseErr),
			ConsensusModel:    "Proof-of-Work (Nakamoto)",
			VerificationModel: "Full-node header & script validation; SPV via merkle proofs",
			DataSource:        source,
		}
	}

	hashURL := base + "/blocks/tip/hash"
	hashBody, _, hashErr := adapters.Get(ctx, a.Client, hashURL)
	extra := map[string]any{}
	if hashErr == nil {
		extra["tip_hash"] = strings.TrimSpace(string(hashBody))
	}

	return adapters.Summary{
		Chain:             "bitcoin",
		Network:           "mainnet",
		Available:         true,
		BlockHeight:       &height,
		ConsensusModel:    "Proof-of-Work (Nakamoto)",
		VerificationModel: "Full-node header & script validation; SPV via merkle proofs",
		DataSource:        source,
		Extra:             extra,
	}
}