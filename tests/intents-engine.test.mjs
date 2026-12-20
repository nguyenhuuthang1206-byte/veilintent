import test from "node:test";
import assert from "node:assert/strict";
import {
  toBaseUnits,
  buildConfidentialQuotePayload,
  analyzePrivacyLeak,
  evaluateBatchPolicy,
  computeReceiptCommitment,
  computeBatchMerkleRoot,
  verifyReceiptDisclosure,
  buildNep413IntentMessage,
  fetchOneClickTokens,
  requestOneClickQuote,
  fetchLiveChainTelemetry,
  DEFAULT_POLICY,
  SAMPLE_PAYROLL_BATCH,
  ONCHAIN_PROOF
} from "../core/intents-engine.mjs";

test("toBaseUnits converts decimal strings accurately without float loss", () => {
  assert.equal(toBaseUnits("1", 18), "1000000000000000000");
  assert.equal(toBaseUnits("100.25", 18), "100250000000000000000");
  assert.equal(toBaseUnits("0.005", 6), "5000");
  assert.throws(() => toBaseUnits("-5", 18));
  assert.throws(() => toBaseUnits("abc", 18));
});

test("buildConfidentialQuotePayload constructs valid basic, advanced, and embedded balance requests", () => {
  const basic = buildConfidentialQuotePayload({
    originAsset: "nep141:bnb-0x55d398326f99059ff775485246999027b3197955.omdep.near",
    destinationAsset: "nep141:bnb.omdep.near",
    amountBaseUnits: "100000000000000000000",
    refundTo: ONCHAIN_PROOF.bscEvmReferenceAddress,
    recipient: ONCHAIN_PROOF.bscEvmReferenceAddress,
    confidentiality: "basic",
    useEmbeddedBalance: false
  });
  assert.equal(basic.confidentiality, "basic");
  assert.equal(basic.depositType, "ORIGIN_CHAIN");
  assert.equal(basic.recipientType, "DESTINATION_CHAIN");

  const embedded = buildConfidentialQuotePayload({
    originAsset: "nep141:bnb.omdep.near",
    destinationAsset: "nep141:wrap.near",
    amountBaseUnits: "1000000000000000000",
    refundTo: "veilintent-bnb.testnet",
    recipient: "veilintent-bnb.testnet",
    confidentiality: "advanced",
    useEmbeddedBalance: true
  });
  assert.equal(embedded.confidentiality, "advanced");
  assert.equal(embedded.depositType, "CONFIDENTIAL_INTENTS");
  assert.equal(embedded.recipientType, "CONFIDENTIAL_INTENTS");
  assert.equal(embedded.refundType, "CONFIDENTIAL_INTENTS");

  const pub = buildConfidentialQuotePayload({
    originAsset: "nep141:bnb.omdep.near",
    destinationAsset: "nep141:wrap.near",
    amountBaseUnits: "1000000000000000000",
    refundTo: ONCHAIN_PROOF.bscEvmReferenceAddress,
    recipient: "veilintent-bnb.testnet",
    confidentiality: "none"
  });
  assert.equal("confidentiality" in pub, false);
});

test("analyzePrivacyLeak shows strict exposure reduction for Confidential Intents", () => {
  const pub = analyzePrivacyLeak({ notionalUsd: 5000, confidentiality: "none", legCount: 3 });
  const basic = analyzePrivacyLeak({ notionalUsd: 5000, confidentiality: "basic", legCount: 3 });
  const adv = analyzePrivacyLeak({ notionalUsd: 5000, confidentiality: "advanced", useEmbeddedBalance: true, legCount: 3 });

  assert.equal(pub.reductionPct, 0);
  assert.ok(basic.confidentialExposure < pub.publicExposure);
  assert.ok(adv.confidentialExposure < basic.confidentialExposure);
  assert.ok(adv.reductionPct >= 80);
});

test("evaluateBatchPolicy enforces caps, allowlists, slippage, confidentiality, and duplicate guards", () => {
  const ok = evaluateBatchPolicy(SAMPLE_PAYROLL_BATCH, DEFAULT_POLICY, "basic");
  assert.equal(ok.passed, true);
  assert.equal(ok.totalUsd, 7450);

  const noConf = evaluateBatchPolicy(SAMPLE_PAYROLL_BATCH, DEFAULT_POLICY, "none");
  assert.equal(noConf.passed, false);
  assert.ok(noConf.violations.some((v) => v.includes("Confidential Intents")));

  const overCap = evaluateBatchPolicy(
    [{ ...SAMPLE_PAYROLL_BATCH[0], amountUsd: 9500 }],
    DEFAULT_POLICY,
    "advanced"
  );
  assert.equal(overCap.passed, false);
  assert.ok(overCap.violations.some((v) => v.includes("per-leg cap")));

  const dupRecipient = evaluateBatchPolicy(
    [
      { ...SAMPLE_PAYROLL_BATCH[0], id: "L1" },
      { ...SAMPLE_PAYROLL_BATCH[0], id: "L2" }
    ],
    DEFAULT_POLICY,
    "basic"
  );
  assert.equal(dupRecipient.passed, false);
  assert.ok(dupRecipient.violations.some((v) => v.includes("Duplicate recipient")));
});

test("selective-disclosure receipt commitments and Merkle root detect tampering", async () => {
  const leg1 = {
    batchId: "VI-2026-1220-01",
    legId: "LEG-01",
    recipient: "auditor-vault.near",
    destinationAsset: "nep141:wrap.near",
    amountUsd: 2400,
    salt: "salt-9f2a1c"
  };
  const leg2 = {
    batchId: "VI-2026-1220-01",
    legId: "LEG-02",
    recipient: "9vukPnZVjyGdqxM3779QQh4AcGhC99oPsLhfg77gJW2Q",
    destinationAsset: "nep141:sol-usdc",
    amountUsd: 3200,
    salt: "salt-4b8e7d"
  };

  const c1 = await computeReceiptCommitment(leg1);
  const c2 = await computeReceiptCommitment(leg2);
  assert.match(c1, /^0x[0-9a-f]{64}$/);
  assert.notEqual(c1, c2);

  const root = await computeBatchMerkleRoot([c1, c2]);
  assert.match(root, /^0x[0-9a-f]{64}$/);

  const validCheck = await verifyReceiptDisclosure(leg1, c1);
  assert.equal(validCheck.valid, true);

  const tamperedCheck = await verifyReceiptDisclosure({ ...leg1, amountUsd: 2401 }, c1);
  assert.equal(tamperedCheck.valid, false);
});

test("buildNep413IntentMessage builds valid intents.near token_diff envelope", () => {
  const msg = buildNep413IntentMessage({
    signerId: ONCHAIN_PROOF.nearTestnetAccount,
    originAsset: "nep141:bnb-0x55d398326f99059ff775485246999027b3197955.omdep.near",
    amountInBaseUnits: "100000000000000000000",
    destinationAsset: "nep141:bnb.omdep.near",
    minAmountOutBaseUnits: "220000000000000000",
    confidentiality: "advanced"
  });
  assert.equal(msg.standard, "nep413");
  assert.equal(msg.verifying_contract, "intents.near");
  assert.equal(msg.confidentiality_rail, "CONFIDENTIAL_INTENTS_ADVANCED");
  assert.equal(msg.intents[0].intent, "token_diff");
});

test("live integration: 1Click API tokens, public quote, confidential auth guard, and NEAR/BSC RPCs", async () => {
  const tokens = await fetchOneClickTokens();
  assert.ok(Array.isArray(tokens) && tokens.length >= 100, "Expected >= 100 live 1Click tokens");
  const bscTokens = tokens.filter((t) => String(t.blockchain).toLowerCase() === "bsc");
  assert.ok(bscTokens.length >= 5, "Expected >= 5 live BSC tokens on 1Click");

  const pubPayload = buildConfidentialQuotePayload({
    originAsset: "nep141:bnb-0x55d398326f99059ff775485246999027b3197955.omdep.near",
    destinationAsset: "nep141:bnb.omdep.near",
    amountBaseUnits: toBaseUnits("100", 18),
    refundTo: ONCHAIN_PROOF.bscEvmReferenceAddress,
    recipient: ONCHAIN_PROOF.bscEvmReferenceAddress,
    confidentiality: "none",
    dry: true
  });
  const pubRes = await requestOneClickQuote(pubPayload);
  assert.equal(pubRes.ok, true, `Expected live 1Click dry quote 201, got ${pubRes.status}`);
  assert.ok(Number(pubRes.body?.quote?.amountOutFormatted) > 0);

  const confPayload = buildConfidentialQuotePayload({
    originAsset: "nep141:bnb-0x55d398326f99059ff775485246999027b3197955.omdep.near",
    destinationAsset: "nep141:bnb.omdep.near",
    amountBaseUnits: toBaseUnits("100", 18),
    refundTo: ONCHAIN_PROOF.bscEvmReferenceAddress,
    recipient: ONCHAIN_PROOF.bscEvmReferenceAddress,
    confidentiality: "basic",
    dry: true
  });
  const confRes = await requestOneClickQuote(confPayload);
  assert.equal(confRes.status, 401, "Unauthenticated confidential quote should return 401 auth guard");

  const telemetry = await fetchLiveChainTelemetry();
  assert.ok(telemetry.nearMainnetBlock > 200_000_000, "NEAR Mainnet RPC should return live block");
  assert.ok(telemetry.nearTestnetBlock > 200_000_000, "NEAR Testnet RPC should return live block");
  assert.ok(telemetry.bscMainnetBlock > 100_000_000, "BSC Mainnet RPC should return live block");
});
