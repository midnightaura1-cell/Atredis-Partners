package main

import (
	"log"
	"net/http"
	"os"
	"time"

	"nexus.lab/adapters/internal/api"
)

func main() {
	addr := envOr("LISTEN_ADDR", ":8080")

	cfg := api.Config{
		BitcoinBlockstreamBase: os.Getenv("BITCOIN_BLOCKSTREAM_BASE"),
		EthereumRPCURL:         os.Getenv("ETHEREUM_RPC_URL"),
		SolanaRPCURL:           os.Getenv("SOLANA_RPC_URL"),
		CosmosLCDBase:          os.Getenv("COSMOS_LCD_BASE"),
	}

	handler := api.NewHandler(api.NewRegistry(cfg))
	srv := &http.Server{
		Addr:              addr,
		Handler:           handler.Routes(),
		ReadHeaderTimeout: 5 * time.Second,
	}

	log.Printf("NEXUS SECURITY LAB multichain adapters listening on %s", addr)
	if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatal(err)
	}
}

func envOr(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}