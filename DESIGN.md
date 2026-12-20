# DESIGN.md — VeilIntent (Confidential Intents Treasury & Payroll Desk for BNB Chain)

## 1. Product Purpose & Visual Direction
VeilIntent is a confidential cross-chain treasury and payroll execution desk built for the **BNB Chain Privacy Hackathon — NEAR Intents (Confidential Intents Track)**.
- **Audience:** DAO treasury operators, privacy-conscious DeFi teams, AI agent operators, and hackathon judges evaluating technical depth on BNB Chain + NEAR Confidential Intents.
- **Visual identity:** Editorial financial engineering desk (warm neutral parchment, sharp ink typography, tabular numbers, terracotta primary action accent). Zero crypto-neon, zero purple gradients, zero glassmorphism.
- **UI/UX Reference Basis (`gu-hoacaido` + `tham-chieu-uiux.md`):**
  - Dashboard density, tabular hierarchy, and agentic policy controls informed by `boardui.com` and `affectui.com`.
  - Split-pane quote vs. privacy leak inspector and minimal surface framing informed by `horizonx.so`, `one.design`, `libraries.dev`, `inspora.design`, and `appllama.io`.
  - Strict token lock to `gu-hoacaido` Context B (warm neutral + terracotta).

## 2. Locked Design Tokens (`:root`)
- **Surfaces (90–95% neutral):**
  - `--bg-page: #F3F0EA` (warm parchment canvas)
  - `--bg-surface: #ECE9E2` (secondary panel / card surface)
  - `--bg-elevated: #FAF8F4` (active input / focused sheet, max 2 container layers)
- **Ink & Borders:**
  - `--ink-primary: #1F1E1D` (WCAG AAA ≥ 12:1 on `#F3F0EA`)
  - `--ink-secondary: #6B665E` (WCAG AA ≥ 5.2:1 on `#F3F0EA`)
  - `--border-hairline: #D8D4CC` (1px crisp structural dividers)
- **Single Primary Accent (< 3% of viewport):**
  - `--accent-primary: #B5562F` (terracotta, white text `#FFFFFF`, contrast ≥ 4.8:1)
  - `--accent-hover: #994624`
- **Semantic Status (always paired with explicit text label + icon):**
  - `--status-pass: #2A7349` (`PASS` / `CONFIDENTIAL` / `VERIFIED`)
  - `--status-warn: #8F5E12` (`REVIEW` / `PUBLIC RAIL` / `AUTH REQUIRED`)
  - `--status-fail: #C62828` (`BLOCKED` / `POLICY VIOLATION`)

## 3. Typography & Spacing Rhythm
- **Font families (max 2):**
  - UI & Headings: `'Be Vietnam Pro', 'Segoe UI', system-ui, sans-serif` (weights `400`, `600`)
  - Numbers, addresses, hashes, JSON payloads: `'JetBrains Mono', 'Cascadia Mono', monospace` (`font-variant-numeric: tabular-nums`)
- **Type scale:** `12 · 14 · 16 · 20 · 25 · 31 · 39 px`
- **Spacing scale:** `4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 px`
- **Border radius:** `6 px` (inputs, tags, buttons) / `10 px` (panels)
- **Hit targets:** Desktop `≥ 32 px` height; Touch/Mobile (`390 px`) `≥ 48 px` height.

## 4. Information Architecture (Left-to-Right / Top-to-Bottom)
1. **Top Status Rail (56 px):** Brand wordmark `VeilIntent`, live telemetry pills (1Click API Token Count, NEAR `intents.near` Mainnet Block, BSC Mainnet Block), and direct link to verifiable on-chain proof.
2. **Hero Summary (Conclusion First → Evidence → Action):**
   - Clear value proposition: execute BNB Chain cross-chain swaps and multi-recipient treasury payouts over NEAR Confidential Intents without leaking EOA clusters or strategy sizes.
   - Real live KPIs right-aligned with source + timestamp (`235 live 1Click assets`, `16 BSC assets`, `Live NEAR/BSC RPC`, `On-chain receipt proof`).
3. **Workspace Tabs (4 Focused Views):**
   - **Tab 1 — Quote & Privacy Comparator:** Live `1click.chaindefuser.com/v0/quote` solver execution + side-by-side Public Rail vs. Confidential Intents (`confidentiality: basic | advanced`, `CONFIDENTIAL_INTENTS` TEE shard) leak audit + optional in-memory Partner JWT for authenticated confidential quotes.
   - **Tab 2 — Confidential Treasury & Payroll Batch:** Multi-leg BSC → Cross-Chain payout planner with autonomous AI-agent policy guardrails (per-recipient cap, batch cap, allowed chains, slippage ceiling, mandatory confidentiality tier), live per-leg quoting, and deterministic SHA-256 selective-disclosure audit receipts.
   - **Tab 3 — Signed Intent & Smart Contract Verifier:** Exact `1Click` Confidential Intent JSON payload + NEP-413 signed intent structure + Solidity `VeilIntentReceiptRegistry.sol` commitment verifier + live on-chain transaction proof links (NEAR Testnet tx + NEAR Mainnet `intents.near` + BSC Mainnet/Testnet RPC).
   - **Tab 4 — Architecture & Threat Model:** Clean left-to-right SVG architecture diagram (Origin BSC → 1Click TEE Shield → NEAR Private Shard Solver Competition → Unlinked Destination Payout + Selective-Disclosure Receipt) with zero overlapping lines.

## 5. Quality & Unslop Audit Gates (P0 → P3)
- **P0 (Release Blockers):** Zero layout overflow at `1440×900` and `390×844`; zero console errors; all buttons/tabs/forms interactive; text contrast `≥ 4.5:1`.
- **P1 (Major):** Zero AI-slop gradients/neon/glassmorphism/emoji bullets; every color badge carries an explicit text label; touch targets `≥ 48 px` on mobile.
- **P2 (Layout):** Strict 12-column grid alignment; max 2 nested container layers; spacing strictly on `4/8/12/16/24/32/48/64` rhythm.
- **P3 (Polish):** Tabular right-aligned decimals, consistent currency/bps formatting, clean engineer-grade micro-copy (checked against `viet-tu-nhien`).
