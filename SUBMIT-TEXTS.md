# Superteam submit texts — Long Tail, AI Agents track

**Project name and one-line pitch**
Saksi Pasar (Market Witness) — a Solana token research agent that investigates in visible steps and writes a sourced brief, including what it could not verify.

**What it does**
Give the agent a token name, symbol, or mint address. It identifies the token via CoinGecko search, pulls price/market cap/volume/rank from the CoinGecko API, reads top-pool liquidity, pool age, and 24h buy/sell flow from GeckoTerminal (CoinGecko's onchain product), then reads mint/freeze authority, supply, and top-10 holder concentration directly from Solana RPC. It synthesizes a structured brief — summary, positive signals, red flags, and an explicit not-verified section — with every claim tagged by source and a data-confidence score. The investigation trace is visible live, so readers can audit the agent's work. Bilingual (ID/EN), mobile-first, deep links, copyable brief, no wallet or API key needed to try it.

**Role of the CoinGecko API**
CoinGecko is the agent's market-data backbone: token identification (search), market data (coins/solana/contract), and onchain pool data via GeckoTerminal. Public endpoints keep the demo keyless for judges; the README documents the Analyst-plan upgrade path.

**How it uses Solana**
Solana RPC is the ground truth for contract risk: authority, supply, and holder concentration come from chain state via read-only calls with endpoint failover. The agent never requests a wallet connection or signature.

**Links**
- Live demo: _(add GitHub Pages URL)_
- Repo: _(add GitHub repo URL)_
- Demo video: _(add X post URL)_
