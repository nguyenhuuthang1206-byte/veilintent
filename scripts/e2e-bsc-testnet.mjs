import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ethers } from 'ethers';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DEPLOY_FILE = path.join(ROOT, 'deployments', 'bsc-testnet.json');
const ARTIFACT_FILE = path.join(ROOT, 'artifacts', 'VeilIntentReceiptRegistry.json');

const BSC_TESTNET_RPCS = [
  process.env.BSC_TESTNET_RPC,
  'https://bsc-testnet-rpc.publicnode.com',
  'https://data-seed-prebsc-1-s1.bnbchain.org:8545',
].filter(Boolean);

async function connectRpc() {
  for (const url of BSC_TESTNET_RPCS) {
    try {
      const provider = new ethers.JsonRpcProvider(url, 97, { staticNetwork: true });
      await provider.getBlockNumber();
      return { provider, url };
    } catch {}
  }
  throw new Error('No reachable BSC Testnet RPC');
}

function hashPairKeccak(a, b) {
  return a.toLowerCase() <= b.toLowerCase()
    ? ethers.solidityPackedKeccak256(['bytes32', 'bytes32'], [a, b])
    : ethers.solidityPackedKeccak256(['bytes32', 'bytes32'], [b, a]);
}

async function main() {
  const pk = process.env.DEPLOYER_PRIVATE_KEY;
  if (!pk) throw new Error('Missing DEPLOYER_PRIVATE_KEY');
  if (!fs.existsSync(DEPLOY_FILE)) throw new Error('Run deploy:testnet first');

  const deployment = JSON.parse(fs.readFileSync(DEPLOY_FILE, 'utf8'));
  const artifact = JSON.parse(fs.readFileSync(ARTIFACT_FILE, 'utf8'));
  const { provider } = await connectRpc();
  const wallet = new ethers.Wallet(pk, provider);
  const reg = new ethers.Contract(deployment.address, artifact.abi, wallet);

  const leafA = ethers.id('veilintent:leg:0:saltA');
  const leafB = ethers.id('veilintent:leg:1:saltB');
  const root = hashPairKeccak(leafA, leafB);
  const batchId = ethers.id(`veilintent-e2e-${Date.now()}`);
  const policyHash = ethers.id('policy:maxLeg=25000:confidential=AdvancedTEE');

  // Negative check #1: Public tier (0) must revert
  let rejectedPublicTier = false;
  try {
    await reg.commitBatch.staticCall(batchId, policyHash, root, 2, 0);
  } catch {
    rejectedPublicTier = true;
  }

  // Commit real AdvancedTEE batch (tier = 2)
  const commitTx = await reg.commitBatch(batchId, policyHash, root, 2, 2);
  const commitReceipt = await commitTx.wait(1);

  // Verify selective disclosure for leg A without revealing leg B plaintext
  const verifiedLegA = await reg.verifySelectiveDisclosure(batchId, leafA, [leafB]);
  const rejectedTampered = !(await reg.verifySelectiveDisclosure(batchId, ethers.id('tampered'), [leafB]));

  // Revoke a separate test batch and verify post-revoke returns false
  const revBatchId = ethers.id(`veilintent-revoke-${Date.now()}`);
  const revCommitTx = await reg.commitBatch(revBatchId, policyHash, root, 2, 1);
  await revCommitTx.wait(1);
  const revokeTx = await reg.revokeBatch(revBatchId);
  await revokeTx.wait(1);
  const verifiedAfterRevoke = await reg.verifySelectiveDisclosure(revBatchId, leafA, [leafB]);

  console.log(JSON.stringify({
    registry: deployment.address,
    batchId,
    commitTx: `https://testnet.bscscan.com/tx/${commitTx.hash}`,
    commitBlock: commitReceipt.blockNumber,
    revokeTx: `https://testnet.bscscan.com/tx/${revokeTx.hash}`,
    checks: {
      rejectedPublicTier,
      verifiedLegA,
      rejectedTampered,
      rejectedAfterRevoke: !verifiedAfterRevoke,
    },
    remainingDeployerTbnb: ethers.formatEther(await provider.getBalance(wallet.address)),
  }, null, 2));
}

main().catch((err) => {
  console.error('E2E error:', err.message);
  process.exit(1);
});
