// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {SealedRegistry} from "../src/SealedRegistry.sol";

/// The few Foundry cheatcodes these tests use, so the suite needs no forge-std checkout.
interface Vm {
    function prank(address) external;
    function etch(address, bytes calldata) external;
    function expectRevert(bytes calldata) external;
    function expectEmit(bool, bool, bool, bool) external;
    function warp(uint256) external;
}

/// Stands in for the 0x…0a02 precompile.
contract MockPqc {
    mapping(address => uint8) public state; // 0 none, 1 registered, 2 registered + proven

    function set(address a, uint8 s) external {
        state[a] = s;
    }

    function pqcKeyStatus(address a) external view returns (bool, uint8, bytes memory, bool) {
        uint8 s = state[a];
        return (s > 0, s > 0 ? 3 : 0, s > 0 ? new bytes(2592) : new bytes(0), s == 2);
    }
}

contract SealedRegistryTest {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    address constant PQC = 0x0000000000000000000000000000000000000a02;
    address constant SELLER = address(0x5E11E2);
    address constant OTHER = address(0x07E2);
    bytes32 constant FP = keccak256("receipt");

    event Sealed(bytes32 indexed fingerprint, address indexed seller, uint64 total, bool pqcProven);

    SealedRegistry reg;

    function setUp() public {
        vm.etch(PQC, address(new MockPqc()).code);
        MockPqc(PQC).set(SELLER, 2);
        reg = new SealedRegistry(true);
        vm.warp(1_790_000_000);
    }

    function test_SealStoresAndEmits() public {
        vm.expectEmit(true, true, false, true);
        emit Sealed(FP, SELLER, 9_850_000, true);
        vm.prank(SELLER);
        reg.seal(FP, 9_850_000);

        SealedRegistry.Seal memory s = reg.getSeal(SELLER, FP);
        require(s.total == 9_850_000, "total");
        require(s.sealedAt == 1_790_000_000, "time");
        require(s.pqcProven, "proven");
        require(reg.getSeal(OTHER, FP).sealedAt == 0, "keyed by seller");
    }

    function test_RejectsDuplicate() public {
        vm.prank(SELLER);
        reg.seal(FP, 1);
        vm.expectRevert(abi.encodeWithSelector(SealedRegistry.AlreadySealed.selector, FP));
        vm.prank(SELLER);
        reg.seal(FP, 2);
    }

    function test_SameFingerprintDifferentSellers() public {
        MockPqc(PQC).set(OTHER, 1);
        vm.prank(OTHER);
        reg.seal(FP, 1);
        vm.prank(SELLER);
        reg.seal(FP, 2);
        require(reg.getSeal(SELLER, FP).total == 2, "seller's own seal");
    }

    function test_RejectsEmptyFingerprint() public {
        vm.expectRevert(abi.encodeWithSelector(SealedRegistry.EmptyFingerprint.selector));
        vm.prank(SELLER);
        reg.seal(bytes32(0), 1);
    }

    function test_RequiresPqcKey() public {
        vm.expectRevert(abi.encodeWithSelector(SealedRegistry.NoPqcKey.selector, OTHER));
        vm.prank(OTHER);
        reg.seal(FP, 1);
    }

    function test_RegisteredButUnprovenKeyMayStillSeal() public {
        MockPqc(PQC).set(OTHER, 1);
        vm.prank(OTHER);
        reg.seal(FP, 1);
        require(!reg.getSeal(OTHER, FP).pqcProven, "not proven");
    }

    function test_InactivePrecompileReadsAsNoKey() public {
        vm.etch(PQC, "");
        (bool registered, bool proven) = reg.pqcKey(SELLER);
        require(!registered && !proven, "no key");
        SealedRegistry open = new SealedRegistry(false);
        vm.prank(SELLER);
        open.seal(FP, 1);
        require(open.getSeal(SELLER, FP).sealedAt != 0, "sealed without pqc requirement");
    }
}
