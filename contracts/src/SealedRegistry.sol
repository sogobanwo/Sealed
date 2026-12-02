// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// QoreChain's PQC key-status precompile (active on testnet qorechain-diana).
/// See docs.qorechain.io/developer-guide/evm-precompiles.
interface IQorePQC {
    function pqcKeyStatus(address account)
        external
        view
        returns (bool registered, uint8 algorithmId, bytes memory pubkey, bool possessionProven);
}

/// @title SealedRegistry
/// @notice Records receipt seals. A seal is the SHA-256 fingerprint of a receipt and its total in kobo,
///         written by the seller's wallet. Receipt contents never go on chain.
///         When `requirePqc` is set, only accounts with an ML-DSA-87 key registered on QoreChain can seal.
contract SealedRegistry {
    struct Seal {
        uint64 total;
        uint64 sealedAt;
        bool pqcProven;
    }

    address public constant PQC_KEY_STATUS = 0x0000000000000000000000000000000000000a02;

    /// @notice Refuse sellers without a registered post-quantum key.
    bool public immutable requirePqc;

    /// seller => fingerprint => seal. Keyed by seller so nobody can block another seller's fingerprint.
    mapping(address => mapping(bytes32 => Seal)) private seals;

    event Sealed(bytes32 indexed fingerprint, address indexed seller, uint64 total, bool pqcProven);

    error EmptyFingerprint();
    error AlreadySealed(bytes32 fingerprint);
    error NoPqcKey(address seller);

    constructor(bool requirePqc_) {
        requirePqc = requirePqc_;
    }

    function seal(bytes32 fingerprint, uint64 total) external {
        if (fingerprint == bytes32(0)) revert EmptyFingerprint();
        if (seals[msg.sender][fingerprint].sealedAt != 0) revert AlreadySealed(fingerprint);
        (bool registered, bool proven) = pqcKey(msg.sender);
        if (requirePqc && !registered) revert NoPqcKey(msg.sender);
        seals[msg.sender][fingerprint] = Seal(total, uint64(block.timestamp), proven);
        emit Sealed(fingerprint, msg.sender, total, proven);
    }

    function getSeal(address seller, bytes32 fingerprint) external view returns (Seal memory) {
        return seals[seller][fingerprint];
    }

    /// @notice Whether `account` has a post-quantum key on QoreChain, and whether it proved possession of it.
    ///         An inactive precompile answers with empty data, which reads as "no key".
    function pqcKey(address account) public view returns (bool registered, bool proven) {
        (bool ok, bytes memory out) =
            PQC_KEY_STATUS.staticcall(abi.encodeCall(IQorePQC.pqcKeyStatus, (account)));
        if (!ok || out.length < 128) return (false, false);
        (registered,,, proven) = abi.decode(out, (bool, uint8, bytes, bool));
    }
}
