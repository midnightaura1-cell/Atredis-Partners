package cosmos

import (
	"context"
	"encoding/json"
	"fmt"
	"strconv"

	"nexus.lab/adapters/internal/adapters"
)

// DefaultLCDBase is a public Cosmos Hub LCD (REST) base URL.
const DefaultLCDBase = "https://cosmos-rest.publicnode.com"

// Adapter reads latest block height from the Tendermint-backed LCD.
//
// Consensus / verification model (no cross-chain bridge):
//   - Tendermint BFT: fixed validator set reaches 2/3+ precommit on block headers.
//   - Application state is committed via ABCI; light clients verify with signed header
//     chains and merkle proofs against app hashes.
//   - IBC is a separate transport/verification protocol between Cosmos SDK chains;
//     this adapter only reports Cosmos Hub LCD data, not bridged assets.
type Adapter struct {
	LCDBase string
	Client  adapters.HTTPDoer
}

func (a *Adapter) Name() string { return "cosmos" }

func (a *Adapter) lcd() string {
	if a.LCDBase != "" {
		return a.LCDBase
	}
	return DefaultLCDBase
}

type latestBlockResponse struct {
	Block struct {
		Header struct {
			Height string `json:"height"`
		} `json:"header"`
	} `json:"block"`
}

func (a *Adapter) Summary(ctx context.Context) adapters.Summary {
	base := a.lcd()
	source := base + "/cosmos/base/tendermint/v1beta1/blocks/latest"

	body, _, err := adapters.Get(ctx, a.Client, source)
	if err != nil {
		return fail(source, err)
	}

	var parsed latestBlockResponse
	if err := json.Unmarshal(body, &parsed); err != nil {
		return fail(source, fmt.Errorf("decode LCD JSON: %w", err))
	}
	heightStr := parsed.Block.Header.Height
	if heightStr == "" {
		return fail(source, fmt.Errorf("missing block height in LCD response"))
	}
	height, err := strconv.ParseInt(heightStr, 10, 64)
	if err != nil {
		return fail(source, fmt.Errorf("parse height: %w", err))
	}

	return adapters.Summary{
		Chain:             "cosmos",
		Network:           "cosmoshub-4",
		Available:         true,
		BlockHeight:       &height,
		ConsensusModel:    "Tendermint BFT (CometBFT)",
		VerificationModel: "Light client: signed header chain + merkle proofs to app hash",
		DataSource:        source,
	}
}

func fail(source string, err error) adapters.Summary {
	return adapters.Summary{
		Chain:             "cosmos",
		Network:           "cosmoshub-4",
		Available:         false,
		Error:             err.Error(),
		ConsensusModel:    "Tendermint BFT (CometBFT)",
		VerificationModel: "Light client: signed header chain + merkle proofs to app hash",
		DataSource:        source,
	}
}