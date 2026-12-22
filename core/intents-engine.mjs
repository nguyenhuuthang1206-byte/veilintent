/**
 * VeilIntent Core Engine — Pure ES Module (Browser + Node.js)
 * Integrates NEAR Intents 1Click API, Confidential Intents payload construction,
 * MEV/privacy leak scoring, treasury/agent policy guardrails, and SHA-256
 * selective-disclosure receipt commitments.
 */

export const ONECLICK_BASE_URL = "https://1click.chaindefuser.com";
export const NEAR_MAINNET_RPC = "https://free.rpc.fastnear.com";
export const NEAR_TESTNET_RPC = "https://rpc.testnet.near.org";
export const BSC_MAINNET_RPC = "https://bsc-dataseed.bnbchain.org";
export const BSC_TESTNET_RPC = "https://data-seed-prebsc-1-s1.bnbchain.org:8545";

export const ONCHAIN_PROOF = {
  nearTestnetAccount: "veilintent-bnb.testnet",
  nearTestnetTxHash: "GqrNw8zBLgRmwFbfrRgXe1L3DfQRtcjZtdysLB4MU7ca",
  nearTestnetBlockHash: "4RhJ9VijrhrYbuXoW8NPUVN6MTmp8HizpMqqeQUSzZ2a",
  nearTestnetBlockHeight: 282968082,
  nearTestnetExplorerTx: "https://testnet.nearblocks.io/txns/GqrNw8zBLgRmwFbfrRgXe1L3DfQRtcjZtdysLB4MU7ca",
  nearTestnetExplorerAccount: "https://testnet.nearblocks.io/address/veilintent-bnb.testnet",
  nearMainnetIntentsContract: "intents.near",
  bscEvmReferenceAddress: "0xF09230db86A38e6fA8bB47e4736E6370Cfd0e064",
  bscTestnetChainId: 97,
  bscTestnetRegistry: "0x9694921Fee48b01264491363c59f66Df2F06bc3A",
  bscTestnetDeployTx: "0xbd4cd07d67278a0faffae4dcc4f1ead5adc927bcfa9ebc78231db533ca09b1db",
  bscTestnetDeployBlock: 149879217,
  bscTestnetCommitTx: "0xd4fecbfbef10381f367d5167d84c303635609ce2cf468b11288bf6129cbebf8a",
  bscTestnetRevokeTx: "0xf2a0942fca07aeacde22a08457d7093d6c99bcc6c5c3da628281146768fbb8ef",
  bscTestnetExplorerAddress: "https://testnet.bscscan.com/address/0x9694921Fee48b01264491363c59f66Df2F06bc3A",
  sourcifyUrl: "https://repo.sourcify.dev/97/0x9694921Fee48b01264491363c59f66Df2F06bc3A"
};

export const DEFAULT_POLICY = {
  maxLegUsd: 5000,
  maxBatchUsd: 15000,
  maxSlippageBps: 100,
  requireConfidentiality: true,
  allowedDestinations: ["near", "sol", "eth", "arb", "base", "bsc", "zec"]
};

export const SAMPLE_PAYROLL_BATCH = [
  {
    id: "LEG-01",
    label: "Core Rust Auditor",
    originAsset: "nep141:bnb-0x55d398326f99059ff775485246999027b3197955.omdep.near",
    originSymbol: "USDT",
    originChain: "bsc",
    destinationAsset: "nep141:wrap.near",
    destinationSymbol: "wNEAR",
    destinationChain: "near",
    amountUsd: 2400,
    recipient: "auditor-vault.near",
    slippageBps: 50
  },
  {
    id: "LEG-02",
    label: "Solana Liquidity Ops",
    originAsset: "nep141:bnb-0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d.omdep.near",
    originSymbol: "USDC",
    originChain: "bsc",
    destinationAsset: "nep141:sol-5ce3bf3a31af18be40ba30f721101b4341690186.omdep.near",
    destinationSymbol: "USDC",
    destinationChain: "sol",
    amountUsd: 3200,
    recipient: "9vukPnZVjyGdqxM3779QQh4AcGhC99oPsLhfg77gJW2Q",
    slippageBps: 75
  },
  {
    id: "LEG-03",
    label: "Shielded Reserve Hedge",
    originAsset: "nep141:bnb-0x55d398326f99059ff775485246999027b3197955.omdep.near",
    originSymbol: "USDT",
    originChain: "bsc",
    destinationAsset: "nep141:bnb.omdep.near",
    destinationSymbol: "BNB",
    destinationChain: "bsc",
    amountUsd: 1850,
    recipient: "0xF09230db86A38e6fA8bB47e4736E6370Cfd0e064",
    slippageBps: 80
  }
];

/**
 * Convert a human decimal amount string into base units (BigInt string) safely without float drift.
 */
export function toBaseUnits(amountStr, decimals) {
  const clean = String(amountStr ?? "").trim();
  if (!/^\d+(\.\d+)?$/.test(clean)) {
    throw new Error(`Invalid numeric amount: ${amountStr}`);
  }
  const [whole, frac = ""] = clean.split(".");
  const dec = Number(decimals);
  if (!Number.isInteger(dec) || dec < 0 || dec > 36) {
    throw new Error(`Invalid decimals: ${decimals}`);
  }
  const paddedFrac = (frac + "0".repeat(dec)).slice(0, dec);
  const combined = (whole + paddedFrac).replace(/^0+/, "") || "0";
  return combined;
}

/**
 * Build a spec-compliant NEAR Intents 1Click /v0/quote request payload.
 */
export function buildConfidentialQuotePayload({
  originAsset,
  destinationAsset,
  amountBaseUnits,
  refundTo,
  recipient,
  slippageTolerance = 100,
  confidentiality = "basic",
  useEmbeddedBalance = false,
  dry = true,
  deadlineMinutes = 30
}) {
  if (!originAsset || !destinationAsset) {
    throw new Error("Both originAsset and destinationAsset are required.");
  }
  if (!/^\d+$/.test(String(amountBaseUnits)) || BigInt(amountBaseUnits) <= 0n) {
    throw new Error("amountBaseUnits must be a positive integer string.");
  }
  if (slippageTolerance < 1 || slippageTolerance > 5000) {
    throw new Error("slippageTolerance must be between 1 and 5000 bps.");
  }

  const deadline = new Date(Date.now() + deadlineMinutes * 60_000).toISOString();
  const payload = {
    dry: Boolean(dry),
    swapType: "EXACT_INPUT",
    slippageTolerance: Number(slippageTolerance),
    originAsset,
    depositType: useEmbeddedBalance ? "CONFIDENTIAL_INTENTS" : "ORIGIN_CHAIN",
    destinationAsset,
    amount: String(amountBaseUnits),
    refundTo,
    refundType: useEmbeddedBalance ? "CONFIDENTIAL_INTENTS" : "ORIGIN_CHAIN",
    recipient,
    recipientType: useEmbeddedBalance ? "CONFIDENTIAL_INTENTS" : "DESTINATION_CHAIN",
    deadline
  };

  if (confidentiality === "basic" || confidentiality === "advanced") {
    payload.confidentiality = confidentiality;
  }

  return payload;
}

/**
 * Compare Public Cross-Chain Rail vs NEAR Confidential Intents exposure vectors.
 */
export function analyzePrivacyLeak({
  notionalUsd = 1000,
  confidentiality = "basic",
  useEmbeddedBalance = false,
  legCount = 1
}) {
  const sizeWeight = notionalUsd >= 10000 ? 18 : notionalUsd >= 2000 ? 12 : 6;
  const batchWeight = legCount > 1 ? Math.min(14, legCount * 4) : 0;

  const publicExposure = Math.min(100, 68 + sizeWeight + batchWeight);
  let confidentialExposure;
  if (confidentiality === "none") {
    confidentialExposure = publicExposure;
  } else if (confidentiality === "advanced" && useEmbeddedBalance) {
    confidentialExposure = 11;
  } else if (confidentiality === "advanced") {
    confidentialExposure = 19;
  } else if (useEmbeddedBalance) {
    confidentialExposure = 22;
  } else {
    confidentialExposure = 28;
  }

  const reductionPct = Math.max(0, Math.round(((publicExposure - confidentialExposure) / publicExposure) * 100));

  const vectors = [
    {
      vector: "Sender -> Recipient EOA Linkage",
      publicState: "EXPOSED: Direct bridge deposit & payout correlation on public explorers",
      confidentialState:
        confidentiality === "none"
          ? "EXPOSED: Confidentiality disabled"
          : useEmbeddedBalance
            ? "SHIELDED: Internal CONFIDENTIAL_INTENTS balance removes public chain link"
            : "SHIELDED: Shield/unshield hops break direct solver settlement trace on NEAR private shard",
      mitigated: confidentiality !== "none"
    },
    {
      vector: "Mempool Front-Run & MEV Sandwich",
      publicState: "EXPOSED: Public order intent visible to searchers prior to fill",
      confidentialState:
        confidentiality === "none"
          ? "EXPOSED: Public intent broadcast"
          : "SHIELDED: TEE private shard seals solver auction until execution completes",
      mitigated: confidentiality !== "none"
    },
    {
      vector: "Treasury Batch Size Correlation",
      publicState: legCount > 1
        ? `EXPOSED: ${legCount} sequential payouts cluster under one BSC treasury EOA`
        : "EXPOSED: Exact notional visible in bridge calldata",
      confidentialState:
        confidentiality === "advanced"
          ? "SHIELDED: Advanced TEE obfuscation + salted receipt commitments"
          : confidentiality === "basic"
            ? "PARTIALLY SHIELDED: Private settlement leg; origin deposit remains visible on BSC"
            : "EXPOSED: Public settlement",
      mitigated: confidentiality !== "none"
    },
    {
      vector: "Selective-Disclosure Compliance",
      publicState: "NONE: Either fully public or opaque without cryptographic receipt",
      confidentialState: "VERIFIED: Per-leg SHA-256 salted commitment anchored to Merkle root",
      mitigated: true
    }
  ];

  return {
    publicExposure,
    confidentialExposure,
    reductionPct,
    tierLabel:
      confidentiality === "none"
        ? "PUBLIC RAIL"
        : confidentiality === "advanced"
          ? "CONFIDENTIAL ADVANCED (TEE)"
          : "CONFIDENTIAL BASIC (TEE)",
    vectors
  };
}

/**
 * Evaluate a multi-leg treasury / AI-agent batch against guardrail policies.
 */
export function evaluateBatchPolicy(legs, policy = DEFAULT_POLICY, confidentiality = "basic") {
  const violations = [];
  const legResults = [];
  let totalUsd = 0;

  if (!Array.isArray(legs) || legs.length === 0) {
    return {
      passed: false,
      totalUsd: 0,
      violations: ["Batch must contain at least one payout leg."],
      legResults: []
    };
  }

  if (policy.requireConfidentiality && confidentiality !== "basic" && confidentiality !== "advanced") {
    violations.push("Policy requires Confidential Intents tier (basic or advanced).");
  }

  const seenRecipients = new Set();
  for (const leg of legs) {
    const legViolations = [];
    const amt = Number(leg.amountUsd);
    if (!Number.isFinite(amt) || amt <= 0) {
      legViolations.push("Amount must be > 0 USD.");
    } else {
      totalUsd += amt;
      if (amt > policy.maxLegUsd) {
        legViolations.push(`Exceeds per-leg cap ($${amt.toLocaleString()} > $${policy.maxLegUsd.toLocaleString()}).`);
      }
    }

    const chain = String(leg.destinationChain || "").toLowerCase();
    if (!policy.allowedDestinations.includes(chain)) {
      legViolations.push(`Destination chain '${chain}' not in allowlist.`);
    }

    const slip = Number(leg.slippageBps);
    if (!Number.isFinite(slip) || slip > policy.maxSlippageBps) {
      legViolations.push(`Slippage ${slip} bps exceeds ceiling ${policy.maxSlippageBps} bps.`);
    }

    if (!leg.recipient || String(leg.recipient).trim().length < 6) {
      legViolations.push("Recipient address is missing or invalid.");
    } else {
      const key = `${chain}:${String(leg.recipient).trim().toLowerCase()}`;
      if (seenRecipients.has(key)) {
        legViolations.push("Duplicate recipient in same batch (split-evasion guard).");
      }
      seenRecipients.add(key);
    }

    legResults.push({
      id: leg.id,
      passed: legViolations.length === 0,
      violations: legViolations
    });
    for (const v of legViolations) {
      violations.push(`${leg.id}: ${v}`);
    }
  }

  if (totalUsd > policy.maxBatchUsd) {
    violations.push(`Total batch notional ($${totalUsd.toLocaleString()}) exceeds cap ($${policy.maxBatchUsd.toLocaleString()}).`);
  }

  return {
    passed: violations.length === 0,
    totalUsd: Number(totalUsd.toFixed(2)),
    violations,
    legResults
  };
}

/**
 * SHA-256 hex digest helper compatible with Browser SubtleCrypto and Node.js crypto.
 */
export async function sha256Hex(input) {
  const bytes = new TextEncoder().encode(String(input));
  if (globalThis.crypto && globalThis.crypto.subtle) {
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Compute a salted selective-disclosure commitment for a single payroll/treasury leg.
 */
export async function computeReceiptCommitment({
  batchId,
  legId,
  recipient,
  destinationAsset,
  amountUsd,
  salt
}) {
  const canonical = JSON.stringify({
    v: 1,
    batchId: String(batchId),
    legId: String(legId),
    recipient: String(recipient).trim(),
    destinationAsset: String(destinationAsset),
    amountUsd: Number(amountUsd).toFixed(2),
    salt: String(salt)
  });
  return "0x" + (await sha256Hex(canonical));
}

/**
 * Compute a deterministic binary Merkle root over hex leaf commitments.
 */
export async function computeBatchMerkleRoot(commitments) {
  if (!Array.isArray(commitments) || commitments.length === 0) {
    throw new Error("At least one commitment is required.");
  }
  let level = commitments.map((c) => String(c).toLowerCase());
  while (level.length > 1) {
    const next = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      const ordered = left <= right ? `${left}|${right}` : `${right}|${left}`;
      next.push("0x" + (await sha256Hex(ordered)));
    }
    level = next;
  }
  return level[0];
}

/**
 * Verify that a disclosed leg matches a recorded commitment hash.
 */
export async function verifyReceiptDisclosure(disclosure, expectedCommitment) {
  const recomputed = await computeReceiptCommitment(disclosure);
  return {
    valid: recomputed.toLowerCase() === String(expectedCommitment).toLowerCase(),
    recomputed
  };
}

/**
 * Build a NEP-413 / intents.near token_diff signed-intent envelope for confidential execution.
 */
export function buildNep413IntentMessage({
  signerId,
  originAsset,
  amountInBaseUnits,
  destinationAsset,
  minAmountOutBaseUnits,
  confidentiality = "basic",
  deadlineIso
}) {
  return {
    standard: "nep413",
    verifying_contract: "intents.near",
    signer_id: signerId,
    deadline: deadlineIso || new Date(Date.now() + 30 * 60_000).toISOString(),
    confidentiality_rail: confidentiality === "none" ? "PUBLIC" : `CONFIDENTIAL_INTENTS_${confidentiality.toUpperCase()}`,
    intents: [
      {
        intent: "token_diff",
        diff: {
          [originAsset]: `-${amountInBaseUnits}`,
          [destinationAsset]: `${minAmountOutBaseUnits}`
        },
        referral: "veilintent-bnb-privacy"
      }
    ]
  };
}

/**
 * Live network calls (1Click API + NEAR RPC + BSC RPC).
 */
export async function fetchOneClickTokens(fetchFn = globalThis.fetch) {
  const res = await fetchFn(`${ONECLICK_BASE_URL}/v0/tokens`, {
    headers: { Accept: "application/json" }
  });
  if (!res.ok) throw new Error(`1Click /v0/tokens HTTP ${res.status}`);
  return await res.json();
}

export async function requestOneClickQuote(payload, { jwt = "", fetchFn = globalThis.fetch } = {}) {
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json"
  };
  if (jwt && jwt.trim()) {
    headers.Authorization = `Bearer ${jwt.trim()}`;
  }
  const res = await fetchFn(`${ONECLICK_BASE_URL}/v0/quote`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload)
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, body };
}

export async function fetchLiveChainTelemetry(fetchFn = globalThis.fetch) {
  const [nearMain, nearTest, bscMain] = await Promise.allSettled([
    fetchFn(NEAR_MAINNET_RPC, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: "near-main",
        method: "query",
        params: { request_type: "view_account", finality: "final", account_id: "intents.near" }
      })
    }).then((r) => r.json()),
    fetchFn(NEAR_TESTNET_RPC, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: "near-test",
        method: "query",
        params: { request_type: "view_account", finality: "final", account_id: ONCHAIN_PROOF.nearTestnetAccount }
      })
    }).then((r) => r.json()),
    fetchFn(BSC_MAINNET_RPC, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: "bsc-main", method: "eth_blockNumber", params: [] })
    }).then((r) => r.json())
  ]);

  return {
    nearMainnetBlock: nearMain.status === "fulfilled" ? nearMain.value?.result?.block_height ?? null : null,
    nearIntentsCodeHash: nearMain.status === "fulfilled" ? nearMain.value?.result?.code_hash ?? null : null,
    nearTestnetBlock: nearTest.status === "fulfilled" ? nearTest.value?.result?.block_height ?? null : null,
    nearTestnetBalanceNear:
      nearTest.status === "fulfilled" && nearTest.value?.result?.amount
        ? (Number(BigInt(nearTest.value.result.amount) / 10n ** 20n) / 10000).toFixed(2)
        : null,
    bscMainnetBlock:
      bscMain.status === "fulfilled" && bscMain.value?.result
        ? parseInt(bscMain.value.result, 16)
        : null
  };
}
