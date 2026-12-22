# VeilIntent — Threat Model & Privacy Boundaries

## 1. Exposure Matrix: Public Bridge vs. NEAR Confidential Intents + VeilIntent

| Signal | Public Cross-Chain Bridge | VeilIntent (NEAR Confidential Intents + Registry) |
|---|---|---|
| Treasury EOA ↔ Recipient clustering | **Exposed** on-chain | **Shielded** inside NEAR Confidential Intents TEE private shard (`BasicTEE` / `AdvancedTEE`) |
| Individual contributor salaries | **Exposed** per transfer | **Hidden** on BSC; only salted Merkle root + `policyHash` anchored in `VeilIntentReceiptRegistry.sol` |
| Pre-execution swap / rebalance size | **Exposed** to MEV searchers | **Sealed** inside TEE solver auction until execution completes |
| Selective compliance audit | All-or-nothing | **Per-leg selective disclosure**: auditor verifies 1 disclosed leg via `verifySelectiveDisclosure` / `verifySelectiveDisclosureSha256` without seeing sibling legs |

## 2. Threat Vectors & Mitigations

1. **Public Tier Downgrade Attack:**
   - *Risk:* A misconfigured bot or compromised frontend submits a `Public` (non-confidential) batch to the on-chain registry.
   - *Mitigation:* `VeilIntentReceiptRegistry.commitBatch` strictly rejects `ConfidentialityTier.Public` (`ConfidentialTierRequired()`), and `evaluateBatchPolicy` blocks non-confidential payloads client-side.
2. **Duplicate-Recipient Split Evasion:**
   - *Risk:* An autonomous AI agent attempts to bypass a per-leg USD cap by splitting one recipient's payout into multiple smaller legs.
   - *Mitigation:* `evaluateBatchPolicy` tracks `seenRecipients` and flags duplicate addresses before intent generation.
3. **Merkle Root Rainbow / Sibling Inference:**
   - *Risk:* If leaf commitments only hash `(recipient, amount)`, an observer who guesses a salary range could brute-force the leaf.
   - *Mitigation:* Each leg uses an independent high-entropy `salt` (`computeReceiptCommitment`), making brute-force infeasible and preventing sibling inference from Merkle proofs.
4. **Unauthorized or Duplicate Revocation:**
   - *Risk:* Non-operator revoking an active batch or replaying `revokeBatch`.
   - *Mitigation:* `revokeBatch` enforces `msg.sender == batch.operator` (`UnauthorizedOperator`) and rejects already-revoked batches (`BatchAlreadyRevoked`).
5. **Partner JWT / Secret Leakage:**
   - *Risk:* Storing NEAR Intents Partner JWTs in `localStorage` or Git.
   - *Mitigation:* Optional JWTs remain strictly in volatile tab memory; no keys or secrets are written to storage or repo.

## 3. Known Limitations & Honest Scope

- **Confidential Quote Authentication:** Live `1Click /v0/quote` calls with `confidentiality: "basic" | "advanced"` require a NEAR Intents Partner JWT (`HTTP 401` when unauthenticated). The app surfaces live public quotes + the real `401` guard and lets reviewers paste a JWT in-memory if they hold one.
- **TEE Trust Assumption:** NEAR Confidential Intents relies on TEE hardware attestation for private orderflow sealing; VeilIntent adds client-side policy guardrails and on-chain Merkle commitments on top rather than replacing TEE trust.
- **BSC Testnet Deployment Status:** `VeilIntentReceiptRegistry.sol` is deployed and verified (`exact_match` on Sourcify) on BSC Testnet (`chainId 97`) at [`0x9694921Fee48b01264491363c59f66Df2F06bc3A`](https://testnet.bscscan.com/address/0x9694921Fee48b01264491363c59f66Df2F06bc3A) (Block `#149,879,217`), with live on-chain E2E commit ([`0xd4fecb...ebf8a`](https://testnet.bscscan.com/tx/0xd4fecbfbef10381f367d5167d84c303635609ce2cf468b11288bf6129cbebf8a)) and revoke ([`0xf2a094...bb8ef`](https://testnet.bscscan.com/tx/0xf2a0942fca07aeacde22a08457d7093d6c99bcc6c5c3da628281146768fbb8ef)) proofs recorded in `deployments/bsc-testnet.json`.
