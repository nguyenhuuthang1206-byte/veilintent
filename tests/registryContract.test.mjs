import test from 'node:test';
import assert from 'node:assert/strict';
import { ethers } from 'ethers';
import { compileRegistry } from '../scripts/compile-registry.mjs';

test('VeilIntentReceiptRegistry.sol compiles cleanly with solc 0.8.24 (0 errors, 0 warnings)', () => {
  const { artifact, warnings } = compileRegistry({ writeArtifact: false });
  assert.equal(warnings.length, 0, `Unexpected compiler warnings: ${warnings.map((w) => w.message).join('; ')}`);
  assert.ok(artifact.bytecode.startsWith('0x') && artifact.bytecode.length > 200);

  const iface = new ethers.Interface(artifact.abi);
  for (const fn of ['commitBatch', 'revokeBatch', 'verifySelectiveDisclosure', 'verifySelectiveDisclosureSha256']) {
    assert.ok(iface.getFunction(fn), `Missing function ${fn}`);
  }
  for (const err of ['InvalidBatchId', 'InvalidPolicyHash', 'BatchAlreadyRevoked', 'ConfidentialTierRequired', 'UnauthorizedOperator']) {
    assert.ok(iface.getError(err), `Missing custom error ${err}`);
  }
});

test('VeilIntentReceiptRegistry ABI encodes commitBatch and selective-disclosure proofs cleanly', () => {
  const { artifact } = compileRegistry({ writeArtifact: false });
  const iface = new ethers.Interface(artifact.abi);
  const batchId = ethers.id('batch-test-01');
  const policyHash = ethers.id('policy-v1');
  const leafA = ethers.id('leaf-a');
  const leafB = ethers.id('leaf-b');
  const root = leafA <= leafB
    ? ethers.solidityPackedKeccak256(['bytes32', 'bytes32'], [leafA, leafB])
    : ethers.solidityPackedKeccak256(['bytes32', 'bytes32'], [leafB, leafA]);

  const commitData = iface.encodeFunctionData('commitBatch', [batchId, policyHash, root, 2, 2]);
  const verifyData = iface.encodeFunctionData('verifySelectiveDisclosure', [batchId, leafA, [leafB]]);
  const verifyShaData = iface.encodeFunctionData('verifySelectiveDisclosureSha256', [batchId, leafA, [leafB]]);
  assert.ok(commitData.startsWith('0x') && verifyData.startsWith('0x') && verifyShaData.startsWith('0x'));
});
