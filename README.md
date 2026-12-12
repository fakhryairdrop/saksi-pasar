# Saksi Pasar (Market Witness)

A Solana token **research agent** built for the Superteam × CoinGecko **Long Tail**
hackathon, **AI Agents** track.

Give the agent a token name, symbol, or mint address. It investigates in visible
steps and writes a structured brief — summary, positive signals, red flags, and an
explicit **not-verified** section — where **every claim is tagged with its data
source**, plus a data-confidence score that rates the evidence, not the token.

**Live demo:** https://fakhryairdrop.github.io/saksi-pasar/
**Repo:** https://github.com/fakhryairdrop/saksi-pasar
**Demo video:** https://x.com/0xHumanID/status/2131670814927777839

![Agent brief with source tags](assets/screenshot-brief.png)
![Mobile view](assets/screenshot-mobile.png)

## How the agent works

1. **Identify** — name/symbol is matched via CoinGecko `search`, then the Solana
   mint is resolved from the coin's platforms; a mint address is used as-is.
2. **Market** — price, market cap, 24h volume, 24h change, global rank from the
   CoinGecko API (`coins/solana/contract/{mint}`).
3. **Onchain** — top-pool liquidity, pool age, and 24h buy/sell flow from
   **GeckoTerminal**, CoinGecko's onchain product (public endpoints, no key).
4. **Contract** — mint/freeze authority, supply, and top-10 holder concentration
   read directly from Solana RPC (`getAccountInfo`, `getTokenLargestAccounts`),
   read-only, with endpoint failover.
5. **Synthesis** — claims are split into summary / positives / red flags /
   not-verified. Data that cannot be read is named as unverified, never guessed.
   The confidence score combines source coverage (60%) with the share of risk
   checks passed (40%).

The investigation trace is shown live in the UI, so a reader can audit exactly
what the agent did and where each number came from.

## Design choices

- **No wallet, no signing, no funds, no API key in the browser.** Judges can run
  it with zero setup.
- **Honesty over coverage:** unreadable signals (RPC limits, missing pools) go to
  "Not verified" instead of being silently dropped or invented. Team identity,
  liquidity lock/burn, and wallet-cluster analysis are declared out of scope.
- **Bilingual ID/EN**, mobile-first, preset tokens (BONK/WIF/JUP/USDC),
  deep links (`?token=BONK` or `?token=<mint>`), one-click copyable brief.
- **Labeled sample fallback** (`?demo=1`, or automatically if every live source
  fails) so the UI never shows fake-live data.

## Run locally

```bash
python3 -m http.server 8000
# open http://localhost:8000  (add ?demo=1 for the labeled sample)
```

Static site, no build step: `index.html`, `styles.css`, `app.js`.

## CoinGecko API role

CoinGecko is the agent's market-data backbone: token identification (`search`),
identity/price/market-cap/volume/rank (`coins/solana/contract`), and onchain pool
data via GeckoTerminal. The public endpoints are used so the demo runs keyless;
`.env.example` documents the Analyst-plan upgrade path (higher rate limits,
keyed onchain endpoints) for production. No key is committed to this repo.

## Solana role

Solana RPC is the agent's ground truth for contract risk: mint/freeze authority,
supply, and holder concentration are read from chain state, not from an indexer.
Everything is read-only — the agent never asks for a wallet.

## Limits

Research aid, not financial advice. The confidence score rates data completeness
and consistency, not price prospects. Public RPC holder data can rate-limit; the
brief says so when it happens.
