// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title VeilIntentReceiptRegistry
 * @notice Anchors confidential cross-chain treasury and payroll batch commitments
 *         executed over NEAR Confidential Intents from BNB Smart Chain (BSC).
 *         No recipient addresses, asset amounts, or solver routes are stored on-chain;
 *         only salted Merkle roots and policy hashes are recorded for selective-disclosure
 *         compliance verification.
 */
contract VeilIntentReceiptRegistry {
    enum ConfidentialityTier {
        Public,
        BasicTEE,
        AdvancedTEE
    }

    struct BatchCommitment {
        address operator;
        bytes32 policyHash;
        bytes32 merkleRoot;
        uint16 legCount;
        ConfidentialityTier tier;
        uint64 committedAt;
        bool revoked;
    }

    mapping(bytes32 => BatchCommitment) public batches;
    mapping(address => uint256) public operatorBatchCount;

    event BatchCommitted(
        bytes32 indexed batchId,
        address indexed operator,
        bytes32 policyHash,
        bytes32 merkleRoot,
        uint16 legCount,
        ConfidentialityTier tier,
        uint64 committedAt
    );

    event BatchRevoked(bytes32 indexed batchId, address indexed operator, uint64 revokedAt);

    error InvalidBatchId();
    error InvalidPolicyHash();
    error BatchAlreadyExists(bytes32 batchId);
    error BatchNotFound(bytes32 batchId);
    error BatchAlreadyRevoked(bytes32 batchId);
    error UnauthorizedOperator(address caller, address expected);
    error InvalidLegCount();
    error InvalidRoot();
    error ConfidentialTierRequired();

    /**
     * @notice Anchor a confidential batch commitment after policy checks pass.
     * @param batchId Deterministic batch identifier (non-zero).
     * @param policyHash Hash of the active treasury/agent guardrail policy (non-zero).
     * @param merkleRoot Root over salted per-leg selective-disclosure commitments.
     * @param legCount Number of payout legs in the confidential batch.
     * @param tier NEAR Confidential Intents execution tier (BasicTEE or AdvancedTEE).
     */
    function commitBatch(
        bytes32 batchId,
        bytes32 policyHash,
        bytes32 merkleRoot,
        uint16 legCount,
        ConfidentialityTier tier
    ) external {
        if (batchId == bytes32(0)) revert InvalidBatchId();
        if (policyHash == bytes32(0)) revert InvalidPolicyHash();
        if (batches[batchId].committedAt != 0) revert BatchAlreadyExists(batchId);
        if (legCount == 0) revert InvalidLegCount();
        if (merkleRoot == bytes32(0)) revert InvalidRoot();
        if (tier == ConfidentialityTier.Public) revert ConfidentialTierRequired();

        uint64 ts = uint64(block.timestamp);
        batches[batchId] = BatchCommitment({
            operator: msg.sender,
            policyHash: policyHash,
            merkleRoot: merkleRoot,
            legCount: legCount,
            tier: tier,
            committedAt: ts,
            revoked: false
        });

        unchecked {
            operatorBatchCount[msg.sender] += 1;
        }

        emit BatchCommitted(batchId, msg.sender, policyHash, merkleRoot, legCount, tier, ts);
    }

    /**
     * @notice Revoke a pending batch commitment before settlement.
     */
    function revokeBatch(bytes32 batchId) external {
        BatchCommitment storage batch = batches[batchId];
        if (batch.committedAt == 0) revert BatchNotFound(batchId);
        if (batch.operator != msg.sender) revert UnauthorizedOperator(msg.sender, batch.operator);
        if (batch.revoked) revert BatchAlreadyRevoked(batchId);
        batch.revoked = true;
        emit BatchRevoked(batchId, msg.sender, uint64(block.timestamp));
    }

    /**
     * @notice Verify a selective-disclosure leaf commitment against an anchored batch root (Keccak-256 sorted pairs).
     */
    function verifySelectiveDisclosure(
        bytes32 batchId,
        bytes32 leafCommitment,
        bytes32[] calldata merkleProof
    ) external view returns (bool valid) {
        BatchCommitment storage batch = batches[batchId];
        if (batch.committedAt == 0 || batch.revoked) return false;

        bytes32 computed = leafCommitment;
        for (uint256 i = 0; i < merkleProof.length; i++) {
            bytes32 sibling = merkleProof[i];
            if (computed <= sibling) {
                computed = keccak256(abi.encodePacked(computed, sibling));
            } else {
                computed = keccak256(abi.encodePacked(sibling, computed));
            }
        }
        return computed == batch.merkleRoot;
    }

    /**
     * @notice Verify a selective-disclosure leaf commitment using EVM SHA-256 precompile (sorted pairs).
     */
    function verifySelectiveDisclosureSha256(
        bytes32 batchId,
        bytes32 leafCommitment,
        bytes32[] calldata merkleProof
    ) external view returns (bool valid) {
        BatchCommitment storage batch = batches[batchId];
        if (batch.committedAt == 0 || batch.revoked) return false;

        bytes32 computed = leafCommitment;
        for (uint256 i = 0; i < merkleProof.length; i++) {
            bytes32 sibling = merkleProof[i];
            if (computed <= sibling) {
                computed = sha256(abi.encodePacked(computed, sibling));
            } else {
                computed = sha256(abi.encodePacked(sibling, computed));
            }
        }
        return computed == batch.merkleRoot;
    }
}
