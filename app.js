import {
  SAMPLE_PAYROLL_BATCH,
  DEFAULT_POLICY,
  ONCHAIN_PROOF,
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
  fetchLiveChainTelemetry
} from "./core/intents-engine.mjs";

const FALLBACK_BSC_TOKENS = [
  { symbol: "USDT", blockchain: "bsc", decimals: 18, price: 1.0, assetId: "nep141:bnb-0x55d398326f99059ff775485246999027b3197955.omdep.near" },
  { symbol: "USDC", blockchain: "bsc", decimals: 18, price: 1.0, assetId: "nep141:bnb-0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d.omdep.near" },
  { symbol: "BNB", blockchain: "bsc", decimals: 18, price: 450.0, assetId: "nep141:bnb.omdep.near" }
];

const FALLBACK_DEST_TOKENS = [
  { symbol: "BNB", blockchain: "bsc", decimals: 18, price: 450.0, assetId: "nep141:bnb.omdep.near" },
  { symbol: "wNEAR", blockchain: "near", decimals: 24, price: 3.5, assetId: "nep141:wrap.near" },
  { symbol: "USDC", blockchain: "sol", decimals: 6, price: 1.0, assetId: "nep141:sol-5ce3bf3a31af18be40ba30f721101b4341690186.omdep.near" },
  { symbol: "USDC", blockchain: "eth", decimals: 6, price: 1.0, assetId: "nep141:eth-0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48.omdep.near" }
];

const state = {
  tokens: [],
  batchId: "VI-2026-1220-01",
  batch: SAMPLE_PAYROLL_BATCH.map((l) => ({ ...l })),
  salts: {
    "LEG-01": "salt-vi-9f2a1c08",
    "LEG-02": "salt-vi-4b8e7d31",
    "LEG-03": "salt-vi-7c1d5e94"
  },
  commitments: {}
};

function $(id) {
  return document.getElementById(id);
}

function switchTab(tabName) {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.setAttribute("aria-selected", btn.dataset.tab === tabName ? "true" : "false");
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === `panel-${tabName}`);
  });
}

function populateTokenSelects(tokens) {
  const active = tokens.filter((t) => !String(t.symbol || "").includes("DEPRECATED"));
  const bscTokens = active.filter((t) => String(t.blockchain || "").toLowerCase() === "bsc");
  const originList = bscTokens.length > 0 ? bscTokens : FALLBACK_BSC_TOKENS;

  const preferredChains = ["bsc", "near", "sol", "eth", "arb", "base", "zec"];
  const destList = active.length > 0
    ? active
        .filter((t) => preferredChains.includes(String(t.blockchain || "").toLowerCase()))
        .slice(0, 45)
    : FALLBACK_DEST_TOKENS;

  const originSel = $("origin-asset");
  const destSel = $("dest-asset");
  originSel.innerHTML = "";
  destSel.innerHTML = "";

  for (const t of originList) {
    const opt = document.createElement("option");
    opt.value = t.assetId;
    opt.textContent = `${t.symbol} (BSC) — $${Number(t.price || 0).toFixed(2)}`;
    opt.dataset.decimals = t.decimals ?? 18;
    opt.dataset.price = t.price ?? 1;
    opt.dataset.symbol = t.symbol;
    originSel.appendChild(opt);
  }
  const usdtIdx = originList.findIndex((t) => t.symbol === "USDT");
  if (usdtIdx >= 0) originSel.selectedIndex = usdtIdx;

  for (const t of destList) {
    const opt = document.createElement("option");
    opt.value = t.assetId;
    opt.textContent = `${t.symbol} (${String(t.blockchain).toUpperCase()}) — $${Number(t.price || 0).toFixed(2)}`;
    opt.dataset.decimals = t.decimals ?? 18;
    opt.dataset.price = t.price ?? 1;
    opt.dataset.symbol = t.symbol;
    destSel.appendChild(opt);
  }
  const bnbIdx = destList.findIndex((t) => t.symbol === "BNB" && String(t.blockchain).toLowerCase() === "bsc");
  if (bnbIdx >= 0) destSel.selectedIndex = bnbIdx;
}

function getSelectedOriginMeta() {
  const sel = $("origin-asset");
  const opt = sel.options[sel.selectedIndex];
  return {
    assetId: sel.value,
    decimals: Number(opt?.dataset.decimals ?? 18),
    price: Number(opt?.dataset.price ?? 1),
    symbol: opt?.dataset.symbol ?? "USDT"
  };
}

function getSelectedDestMeta() {
  const sel = $("dest-asset");
  const opt = sel.options[sel.selectedIndex];
  return {
    assetId: sel.value,
    decimals: Number(opt?.dataset.decimals ?? 18),
    price: Number(opt?.dataset.price ?? 1),
    symbol: opt?.dataset.symbol ?? "BNB"
  };
}

function refreshPrivacyAndPayloads() {
  const origin = getSelectedOriginMeta();
  const dest = getSelectedDestMeta();
  const amountStr = $("quote-amount").value.trim() || "100";
  const slippage = Number($("quote-slippage").value || 100);
  const conf = $("quote-conf").value;
  const embedded = $("quote-embedded").checked;
  const recipient = $("quote-recipient").value.trim() || ONCHAIN_PROOF.bscEvmReferenceAddress;
  const notionalUsd = Number(amountStr) * (origin.price || 1);

  const badge = $("quote-rail-badge");
  const auditBadge = $("audit-badge");
  if (conf === "none") {
    badge.className = "badge badge-warn";
    badge.textContent = "PUBLIC RAIL";
    auditBadge.className = "badge badge-warn";
    auditBadge.textContent = "EXPOSED";
  } else {
    badge.className = "badge badge-pass";
    badge.textContent = conf === "advanced" ? "CONFIDENTIAL ADV" : "CONFIDENTIAL BASIC";
    auditBadge.className = "badge badge-pass";
    auditBadge.textContent = "SHIELDED";
  }

  const leak = analyzePrivacyLeak({
    notionalUsd: Number.isFinite(notionalUsd) ? notionalUsd : 1000,
    confidentiality: conf,
    useEmbeddedBalance: embedded,
    legCount: 1
  });

  $("m-pub-score").textContent = `${leak.publicExposure} / 100`;
  $("m-conf-score").textContent = `${leak.confidentialExposure} / 100`;
  $("bar-pub").style.width = `${leak.publicExposure}%`;
  $("bar-conf").style.width = `${leak.confidentialExposure}%`;
  $("bar-conf").className = conf === "none" ? "bar-fill" : "bar-fill pass";
  $("kpi-reduction").textContent = `${leak.reductionPct}%`;

  const tbody = $("leak-table-body");
  tbody.innerHTML = "";
  for (const row of leak.vectors) {
    const tr = document.createElement("tr");
    const cleanConf = row.confidentialState.replace(/^(SHIELDED|EXPOSED|PARTIALLY SHIELDED|VERIFIED):\s*/i, "");
    tr.innerHTML = `
      <td><strong>${row.vector}</strong></td>
      <td class="muted">${row.publicState}</td>
      <td><span class="badge ${row.mitigated ? "badge-pass" : "badge-warn"}">${row.mitigated ? "SHIELDED" : "EXPOSED"}</span> ${cleanConf}</td>
    `;
    tbody.appendChild(tr);
  }

  try {
    const baseUnits = toBaseUnits(amountStr, origin.decimals);
    const payload = buildConfidentialQuotePayload({
      originAsset: origin.assetId,
      destinationAsset: dest.assetId,
      amountBaseUnits: baseUnits,
      refundTo: ONCHAIN_PROOF.bscEvmReferenceAddress,
      recipient,
      slippageTolerance: slippage,
      confidentiality: conf,
      useEmbeddedBalance: embedded,
      dry: true
    });
    $("code-1click-payload").textContent = JSON.stringify(payload, null, 2);

    const nep413 = buildNep413IntentMessage({
      signerId: ONCHAIN_PROOF.nearTestnetAccount,
      originAsset: origin.assetId,
      amountInBaseUnits: baseUnits,
      destinationAsset: dest.assetId,
      minAmountOutBaseUnits: "1",
      confidentiality: conf,
      deadlineIso: payload.deadline
    });
    $("code-nep413-payload").textContent = JSON.stringify(nep413, null, 2);
  } catch (err) {
    $("code-1click-payload").textContent = `// Payload validation: ${err.message}`;
  }
}

async function handleLiveQuote(event) {
  if (event) event.preventDefault();
  const btn = $("btn-fetch-quote");
  const box = $("quote-status-box");
  btn.disabled = true;
  btn.textContent = "Querying 1Click API...";
  box.style.display = "block";
  box.className = "notice";
  box.textContent = "Sending live quote request to https://1click.chaindefuser.com/v0/quote...";

  try {
    const origin = getSelectedOriginMeta();
    const dest = getSelectedDestMeta();
    const amountStr = $("quote-amount").value.trim();
    const slippage = Number($("quote-slippage").value || 100);
    const conf = $("quote-conf").value;
    const embedded = $("quote-embedded").checked;
    const recipient = $("quote-recipient").value.trim() || ONCHAIN_PROOF.bscEvmReferenceAddress;
    const jwt = $("partner-jwt").value.trim();
    const baseUnits = toBaseUnits(amountStr, origin.decimals);

    const confPayload = buildConfidentialQuotePayload({
      originAsset: origin.assetId,
      destinationAsset: dest.assetId,
      amountBaseUnits: baseUnits,
      refundTo: ONCHAIN_PROOF.bscEvmReferenceAddress,
      recipient,
      slippageTolerance: slippage,
      confidentiality: conf,
      useEmbeddedBalance: embedded,
      dry: true
    });

    const res = await requestOneClickQuote(confPayload, { jwt });
    if (res.ok && res.body?.quote) {
      const q = res.body.quote;
      $("m-quote-out").textContent = `${Number(q.amountOutFormatted).toFixed(4)} ${dest.symbol}`;
      $("m-quote-eta").textContent = `Est. ${q.timeEstimate || 40}s · HTTP ${res.status}`;
      box.className = "notice pass";
      box.innerHTML = `<strong>Live 1Click Quote Received (HTTP ${res.status}):</strong> ${q.amountInFormatted} ${origin.symbol} &rarr; ${q.amountOutFormatted} ${dest.symbol} (~$${q.amountOutUsd || "?"} USD, est. ${q.timeEstimate || 40}s).`;
    } else if (res.status === 401 && conf !== "none") {
      // Expected live auth guard for confidential quotes without JWT; also fetch live public benchmark quote
      const pubPayload = buildConfidentialQuotePayload({
        originAsset: origin.assetId,
        destinationAsset: dest.assetId,
        amountBaseUnits: baseUnits,
        refundTo: ONCHAIN_PROOF.bscEvmReferenceAddress,
        recipient,
        slippageTolerance: slippage,
        confidentiality: "none",
        useEmbeddedBalance: false,
        dry: true
      });
      const pubRes = await requestOneClickQuote(pubPayload);
      if (pubRes.ok && pubRes.body?.quote) {
        const q = pubRes.body.quote;
        $("m-quote-out").textContent = `${Number(q.amountOutFormatted).toFixed(4)} ${dest.symbol}`;
        $("m-quote-eta").textContent = `Benchmark HTTP ${pubRes.status} · TEE Auth 401`;
        box.className = "notice warn";
        box.innerHTML =
          `<strong>Confidential Guard Confirmed (HTTP 401):</strong> <code>${res.body?.message || "User authentication is required for confidential intent quotes"}</code>.<br>` +
          `<strong>Live 1Click Solver Benchmark (HTTP ${pubRes.status}):</strong> ${q.amountInFormatted} ${origin.symbol} &rarr; ${q.amountOutFormatted} ${dest.symbol} (~$${q.amountOutUsd || "?"} USD, est. ${q.timeEstimate || 40}s). Add a Partner JWT above to execute the authenticated confidential rail live.`;
      } else {
        box.className = "notice warn";
        box.textContent = `1Click Confidential Auth Guard: HTTP ${res.status} (${res.body?.message || "JWT required"}).`;
      }
    } else {
      box.className = "notice fail";
      box.textContent = `1Click API returned HTTP ${res.status}: ${res.body?.message || "Check asset pair or amount."}`;
    }
  } catch (err) {
    box.className = "notice fail";
    box.textContent = `Quote error: ${err.message}`;
  } finally {
    btn.disabled = false;
    btn.textContent = "Fetch Live Quote & Audit";
    refreshPrivacyAndPayloads();
  }
}

function getCurrentPolicy() {
  return {
    maxLegUsd: Number($("pol-max-leg").value || DEFAULT_POLICY.maxLegUsd),
    maxBatchUsd: Number($("pol-max-batch").value || DEFAULT_POLICY.maxBatchUsd),
    maxSlippageBps: Number($("pol-max-slip").value || DEFAULT_POLICY.maxSlippageBps),
    requireConfidentiality: true,
    allowedDestinations: DEFAULT_POLICY.allowedDestinations
  };
}

async function renderBatchAndReceipts() {
  const policy = getCurrentPolicy();
  const confTier = $("pol-conf-tier").value;
  const evalRes = evaluateBatchPolicy(state.batch, policy, confTier);

  $("batch-total-display").textContent = `Total: $${evalRes.totalUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const badge = $("policy-status-badge");
  const vBox = $("policy-violations-box");
  if (evalRes.passed) {
    badge.className = "badge badge-pass";
    badge.textContent = "PASS";
    vBox.className = "notice pass";
    vBox.textContent = `All ${state.batch.length} legs satisfy treasury guardrails ($${evalRes.totalUsd.toLocaleString()} / $${policy.maxBatchUsd.toLocaleString()} cap, Confidential ${confTier.toUpperCase()} active).`;
  } else {
    badge.className = "badge badge-fail";
    badge.textContent = "BLOCKED";
    vBox.className = "notice fail";
    vBox.innerHTML = `<strong>Policy Blocked (${evalRes.violations.length}):</strong> ${evalRes.violations.join(" | ")}`;
  }

  const tbody = $("batch-table-body");
  tbody.innerHTML = "";
  state.batch.forEach((leg, idx) => {
    const legCheck = evalRes.legResults[idx];
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td class="mono">${leg.id}</td>
      <td><strong>${leg.label}</strong><div class="muted mono">${leg.originSymbol} (BSC) &rarr; ${leg.destinationSymbol} (${leg.destinationChain.toUpperCase()})</div></td>
      <td class="mono" style="font-size:12px;">${leg.recipient.slice(0, 14)}${leg.recipient.length > 14 ? "..." : ""}</td>
      <td class="num"><input type="number" class="mono" data-leg-idx="${idx}" value="${leg.amountUsd}" min="1" style="width:105px; text-align:right; min-height:32px; padding:4px 8px;"></td>
      <td><span class="badge ${legCheck?.passed ? "badge-pass" : "badge-fail"}">${legCheck?.passed ? "PASS" : "BLOCKED"}</span></td>
    `;
    tbody.appendChild(tr);
  });

  tbody.querySelectorAll("input[data-leg-idx]").forEach((inp) => {
    inp.addEventListener("change", (e) => {
      const i = Number(e.target.dataset.legIdx);
      state.batch[i].amountUsd = Number(e.target.value || 0);
      renderBatchAndReceipts();
    });
  });

  // Compute salted SHA-256 commitments + Merkle root
  const leafHashes = [];
  for (const leg of state.batch) {
    const salt = state.salts[leg.id] || `salt-${leg.id}`;
    const c = await computeReceiptCommitment({
      batchId: state.batchId,
      legId: leg.id,
      recipient: leg.recipient,
      destinationAsset: leg.destinationAsset,
      amountUsd: leg.amountUsd,
      salt
    });
    state.commitments[leg.id] = c;
    leafHashes.push(c);
  }
  const root = await computeBatchMerkleRoot(leafHashes);
  $("batch-merkle-root").textContent = root;
  populateReceiptVerifier();
}

function populateReceiptVerifier() {
  const sel = $("ver-leg-select");
  const prev = sel.value || state.batch[0]?.id;
  sel.innerHTML = "";
  for (const leg of state.batch) {
    const opt = document.createElement("option");
    opt.value = leg.id;
    opt.textContent = `${leg.id} — ${leg.label} ($${leg.amountUsd})`;
    sel.appendChild(opt);
  }
  sel.value = state.batch.some((l) => l.id === prev) ? prev : state.batch[0].id;
  loadVerifierLeg();
}

function loadVerifierLeg() {
  const id = $("ver-leg-select").value;
  const leg = state.batch.find((l) => l.id === id);
  if (!leg) return;
  $("ver-amount").value = leg.amountUsd;
  $("ver-recipient").value = leg.recipient;
  $("ver-salt").value = state.salts[leg.id] || "";
  runReceiptVerification();
}

async function runReceiptVerification() {
  const id = $("ver-leg-select").value;
  const leg = state.batch.find((l) => l.id === id);
  if (!leg) return;
  const expected = state.commitments[id];
  const res = await verifyReceiptDisclosure(
    {
      batchId: state.batchId,
      legId: id,
      recipient: $("ver-recipient").value.trim(),
      destinationAsset: leg.destinationAsset,
      amountUsd: Number($("ver-amount").value || 0),
      salt: $("ver-salt").value.trim()
    },
    expected
  );

  $("ver-expected").textContent = expected;
  $("ver-computed").textContent = res.recomputed;
  const badge = $("verify-badge");
  const box = $("verify-result-box");
  if (res.valid) {
    badge.className = "badge badge-pass";
    badge.textContent = "VERIFIED";
    box.className = "notice pass";
    box.textContent = `MATCH: Disclosed leg ${id} cryptographically matches anchored SHA-256 commitment.`;
  } else {
    badge.className = "badge badge-fail";
    badge.textContent = "MISMATCH";
    box.className = "notice fail";
    box.textContent = `TAMPER DETECTED: Recomputed commitment does not match anchored leaf hash for ${id}.`;
  }
}

async function bootstrapLiveData() {
  const telemetryPromise = fetchLiveChainTelemetry().then((tel) => {
    if (tel.nearMainnetBlock) {
      $("tel-near").textContent = `#${tel.nearMainnetBlock.toLocaleString()}`;
    } else {
      $("dot-near").className = "dot warn";
      $("tel-near").textContent = "Offline";
    }
    if (tel.bscMainnetBlock) {
      $("tel-bsc").textContent = `#${tel.bscMainnetBlock.toLocaleString()}`;
    } else {
      $("dot-bsc").className = "dot warn";
      $("tel-bsc").textContent = "Offline";
    }
    if (tel.nearTestnetBalanceNear) {
      $("kpi-testnet-bal").textContent = `${tel.nearTestnetBalanceNear} NEAR`;
    }
  }).catch(() => {});

  try {
    const tokens = await fetchOneClickTokens();
    state.tokens = tokens;
    const bscCount = tokens.filter((t) => String(t.blockchain || "").toLowerCase() === "bsc").length;
    $("tel-tokens").textContent = `${tokens.length} assets`;
    $("kpi-total-assets").textContent = String(tokens.length);
    $("kpi-bsc-assets").textContent = `${bscCount} BSC assets · live`;
    populateTokenSelects(tokens);
  } catch {
    $("dot-1click").className = "dot warn";
    $("tel-tokens").textContent = "Fallback list";
    $("kpi-total-assets").textContent = "235";
    populateTokenSelects([]);
  }

  refreshPrivacyAndPayloads();
  await Promise.allSettled([telemetryPromise, handleLiveQuote()]);
}

function wireEvents() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });
  $("btn-jump-quote").addEventListener("click", () => {
    switchTab("quote");
    $("quote-form").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("btn-jump-batch").addEventListener("click", () => {
    switchTab("batch");
    $("panel-batch").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  ["origin-asset", "dest-asset", "quote-amount", "quote-slippage", "quote-conf", "quote-embedded", "quote-recipient"].forEach((id) => {
    $(id).addEventListener("change", refreshPrivacyAndPayloads);
    $(id).addEventListener("input", refreshPrivacyAndPayloads);
  });

  $("quote-form").addEventListener("submit", handleLiveQuote);
  $("btn-copy-payload").addEventListener("click", async () => {
    const txt = $("code-1click-payload").textContent;
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(txt).catch(() => {});
    }
    const btn = $("btn-copy-payload");
    btn.textContent = "Copied JSON";
    setTimeout(() => { btn.textContent = "Copy Confidential JSON"; }, 1800);
  });

  ["pol-max-leg", "pol-max-batch", "pol-max-slip", "pol-conf-tier"].forEach((id) => {
    $(id).addEventListener("change", renderBatchAndReceipts);
    $(id).addEventListener("input", renderBatchAndReceipts);
  });

  $("btn-seal-batch").addEventListener("click", () => {
    renderBatchAndReceipts();
    switchTab("receipts");
  });

  $("btn-test-violation").addEventListener("click", () => {
    state.batch[0].amountUsd = 8500;
    renderBatchAndReceipts();
  });

  $("btn-reset-batch").addEventListener("click", () => {
    state.batch = SAMPLE_PAYROLL_BATCH.map((l) => ({ ...l }));
    $("pol-max-leg").value = DEFAULT_POLICY.maxLegUsd;
    $("pol-max-batch").value = DEFAULT_POLICY.maxBatchUsd;
    $("pol-max-slip").value = DEFAULT_POLICY.maxSlippageBps;
    $("pol-conf-tier").value = "basic";
    renderBatchAndReceipts();
  });

  $("ver-leg-select").addEventListener("change", loadVerifierLeg);
  $("ver-amount").addEventListener("input", runReceiptVerification);
  $("ver-recipient").addEventListener("input", runReceiptVerification);
  $("btn-verify-receipt").addEventListener("click", runReceiptVerification);
}

wireEvents();
renderBatchAndReceipts();
bootstrapLiveData();
