# VeilIntent
- **Live Demo:** https://nguyenhuuthang1206-byte.github.io/veilintent/
- **Demo Video (1080p, narrated walkthrough):** [`veilintent-pitch-1080p.mp4`](veilintent-pitch-1080p.mp4) (85s, 1080p live 1Click API + payroll guardrails + on-chain proof walkthrough with local Kokoro TTS narration) · YouTube mirror: https://youtu.be/r-vBTjWgO7M
- **HackQuest Submission:** https://www.hackquest.io/projects/VeilIntent

Confidential cross-chain treasury and payroll desk for BNB Smart Chain, built on NEAR Confidential Intents (`1Click API` + TEE private shard) with deterministic policy guardrails and salted SHA-256 selective-disclosure receipts.

Built for the **BNB Chain Privacy Hackathon — NEAR Intents (Confidential Intents Track)**.

## Why VeilIntent Exists

Executing DAO payroll or treasury rebalances from a single BNB Smart Chain (BSC) wallet across public bridges leaks three sensitive signals immediately:

1. **Sender-to-recipient clustering:** Public bridge deposits and destination payouts link contributor addresses directly to the treasury EOA.
2. **Pre-execution MEV exposure:** Public intent orderflow and large rebalance sizes expose slippage budgets to searchers.
3. **All-or-nothing compliance:** Teams either publish every salary on-chain or lose verifiable audit receipts altogether.

VeilIntent addresses all three by combining NEAR Confidential Intents (`confidentiality: "basic" | "advanced"` and embedded `CONFIDENTIAL_INTENTS` balances) with a client-side policy engine and salted Merkle receipt verification.

## Core Capabilities

- **Live 1Click Quote & Privacy Comparator:** Fetches live cross-chain assets from `https://1click.chaindefuser.com/v0/tokens` (235 assets including 16 BSC assets such as BNB, USDT, USDC, and ASTER), requests live quotes from `POST /v0/quote`, and scores exposure across four concrete leakage vectors (public bridge vs. Confidential Intents TEE rail). Supports optional in-memory NEAR Intents Partner JWT (`Authorization: Bearer <token>`) to fire live authenticated confidential quotes while surfacing the live HTTP `401` guard and solver benchmark when unauthenticated.
- **Autonomous AI Agent & Treasury Policy Guardrails (`core/intents-engine.mjs`):** Validates multi-leg BSC-to-cross-chain payroll batches against per-leg USD caps, batch notional ceilings, destination chain allowlists, slippage limits (bps), duplicate-recipient split-evasion checks, and mandatory confidentiality tiers before any intent payload is generated.
- **Selective-Disclosure Receipts & Solidity Verifier (`contracts/VeilIntentReceiptRegistry.sol`):** Computes per-leg salted SHA-256 commitments and a deterministic batch Merkle root. Auditors can verify a single disclosed leg against the anchored commitment without seeing sibling recipients or total treasury payouts.
- **NEP-413 Intent Envelope Builder:** Outputs spec-aligned `intents.near` `token_diff` envelopes alongside `1Click /v0/quote` payloads.

## Verifiable On-Chain & Live API Proof

| Artifact | Network | Reference |
| --- | --- | --- |
| NEAR Testnet Account & Funding Tx | NEAR Testnet | [`GqrNw8zBLgRmwFbfrRgXe1L3DfQRtcjZtdysLB4MU7ca`](https://testnet.nearblocks.io/txns/GqrNw8zBLgRmwFbfrRgXe1L3DfQRtcjZtdysLB4MU7ca) (Block `#282,968,082`, [`veilintent-bnb.testnet`](https://testnet.nearblocks.io/address/veilintent-bnb.testnet)) |
| NEAR Intents Verifier Contract | NEAR Mainnet | [`intents.near`](https://nearblocks.io/address/intents.near) queried live via `https://free.rpc.fastnear.com` |
| NEAR Intents 1Click API | Production | `GET https://1click.chaindefuser.com/v0/tokens` and `POST https://1click.chaindefuser.com/v0/quote` |
| BSC Mainnet RPC Telemetry | BNB Smart Chain | `eth_blockNumber` queried live via `https://bsc-dataseed.bnbchain.org` |
| Selective-Disclosure Registry (Verified) | BSC Testnet (`chainId 97`) | [`0x9694921Fee48b01264491363c59f66Df2F06bc3A`](https://testnet.bscscan.com/address/0x9694921Fee48b01264491363c59f66Df2F06bc3A) ([Deploy Tx](https://testnet.bscscan.com/tx/0xbd4cd07d67278a0faffae4dcc4f1ead5adc927bcfa9ebc78231db533ca09b1db), Block `#149,879,217`, [Sourcify Exact Match](https://repo.sourcify.dev/97/0x9694921Fee48b01264491363c59f66Df2F06bc3A)) |
| E2E Confidential Batch Commit & Revoke | BSC Testnet (`chainId 97`) | [Commit Tx](https://testnet.bscscan.com/tx/0xd4fecbfbef10381f367d5167d84c303635609ce2cf468b11288bf6129cbebf8a) (Block `#149,879,229`) &middot; [Revoke Tx](https://testnet.bscscan.com/tx/0xf2a0942fca07aeacde22a08457d7093d6c99bcc6c5c3da628281146768fbb8ef) (negative checks: public tier rejected, tampered leaf rejected, post-revoke rejected) |

## Repository Layout

- `index.html`, `styles.css`, `app.js` — Static web application (zero build step, runs directly on GitHub Pages).
- `core/intents-engine.mjs` — Pure ES module for 1Click payloads, privacy leak scoring, policy evaluation, NEP-413 envelopes, SHA-256 receipts, and live RPC/API calls.
- `contracts/VeilIntentReceiptRegistry.sol` — BSC smart contract anchoring confidential batch Merkle roots and verifying selective-disclosure proofs.
- `tests/intents-engine.test.mjs` — Automated unit and live integration test suite (`node --test`).
- `DESIGN.md` — Locked visual tokens, typography scale, layout architecture, and P0–P3 QA checklist.

## Run Locally & Verify

Requirements: Node.js 20+.

```bash
# 1. Run unit tests and live 1Click / NEAR / BSC RPC integration tests
npm test

# 2. Serve locally
npx serve .
# or: python -m http.server 8080
```

## Security, Threat Model & Real vs. Simulated Scope

See [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) for exposure vectors, anti-downgrade tier enforcement, duplicate-recipient split evasion protection, and TEE trust assumptions.

| Component | Status | Verification |
| --- | --- | --- |
| NEAR Intents `1Click /v0/tokens` & `/v0/quote` | **Live API** (public quotes live; confidential quotes support in-memory Partner JWT) | `tests/intents-engine.test.mjs` |
| NEAR Testnet account & funding tx (`veilintent-bnb.testnet`) | **Live On-Chain** | Block `#282,968,082` |
| Policy guardrails, NEP-413 envelope & salted Merkle receipts | **Real** | `core/intents-engine.mjs` |
| `VeilIntentReceiptRegistry.sol` (Keccak-256 + SHA-256 selective disclosure) | **Live & Verified on BSC Testnet** (`solc 0.8.24`, `exact_match` on Sourcify) | [`0x9694921F...06bc3A`](https://testnet.bscscan.com/address/0x9694921Fee48b01264491363c59f66Df2F06bc3A), [`deployments/bsc-testnet.json`](deployments/bsc-testnet.json) |
| BSC Testnet (`chainId 97`) E2E flow (`commitBatch`, selective disclosure, `revokeBatch`, 3 negative checks) | **Live On-Chain** | [Commit Tx](https://testnet.bscscan.com/tx/0xd4fecbfbef10381f367d5167d84c303635609ce2cf468b11288bf6129cbebf8a), [Revoke Tx](https://testnet.bscscan.com/tx/0xf2a0942fca07aeacde22a08457d7093d6c99bcc6c5c3da628281146768fbb8ef) |

- No private keys, seed phrases, or JWTs are ever stored in `localStorage`, cookies, or source control.
- An optional Partner JWT entered in the UI stays strictly in memory for the active browser tab.
- Selective-disclosure salts are generated per leg so sibling payouts cannot be inferred from the anchored Merkle root.

## License

MIT
