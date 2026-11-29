// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {AgeiGate} from "../src/AgeiGate.sol";
import {IAgeiGate} from "../src/interfaces/IAgeiGate.sol";

interface IERC20Min {
    function balanceOf(address) external view returns (uint256);
    function approve(address, uint256) external returns (bool);
}

interface IRouterMin {
    function getAmountsOut(uint256, address[] calldata) external view returns (uint256[] memory);
}

/// Runs the Gate against the REAL QIEDEX router, QUSDC and WQIE on a fork of QIE mainnet (chain 1990).
/// Fork only: nothing is broadcast. Run with `forge test --match-contract AgeiGateMainnetForkTest`.
contract AgeiGateMainnetForkTest is Test {
    address constant ROUTER = 0x08cd2e72e156D8563B4351eb4065C262A9f553Ef;
    address constant QUSDC = 0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5;
    address constant WQIE = 0x0087904D95BEe9E5F24dc8852804b547981A9139;

    bytes32 constant INTENT_TYPEHASH = keccak256(
        "Intent(address owner,address agent,uint8 kind,address token,address recipient,address assetOut,uint256 amount,uint256 minOut,bytes32 resourceId,bytes32 nonce,uint48 validAfter,uint48 validBefore)"
    );

    AgeiGate gate;
    address owner = address(0xA11CE);
    uint256 agentPk = 0xB0B;
    address agent;
    address recip = address(0xBEEF123);

    function setUp() public {
        vm.createSelectFork("https://rpc1mainnet.qie.digital");
        gate = new AgeiGate(ROUTER);
        agent = vm.addr(agentPk);
        deal(QUSDC, owner, 100e6);
        vm.prank(owner);
        IERC20Min(QUSDC).approve(address(gate), type(uint256).max);
    }

    function _grant() internal {
        address[] memory recipients = new address[](1);
        recipients[0] = recip;
        address[] memory assetsOut = new address[](1);
        assetsOut[0] = WQIE;
        vm.prank(owner);
        gate.setGrant(agent, QUSDC, IAgeiGate.Grant(true, 0, 5e6, 10e6, 1 days, 3, true, 100), recipients, assetsOut);
    }

    function _intent(uint8 kind, uint256 amount, uint256 minOut, uint256 nonce)
        internal
        view
        returns (IAgeiGate.Intent memory)
    {
        return IAgeiGate.Intent(
            owner,
            agent,
            kind,
            QUSDC,
            kind == 0 ? recip : address(0),
            kind == 1 ? WQIE : address(0),
            amount,
            minOut,
            bytes32(0),
            bytes32(nonce),
            uint48(block.timestamp),
            uint48(block.timestamp + 600)
        );
    }

    function _sign(IAgeiGate.Intent memory intent) internal view returns (bytes memory) {
        bytes32 digest = keccak256(
            abi.encodePacked("\x19\x01", gate.DOMAIN_SEPARATOR(), keccak256(abi.encode(INTENT_TYPEHASH, intent)))
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(agentPk, digest);
        return abi.encodePacked(r, s, v);
    }

    function _quote(uint256 amountIn) internal view returns (uint256) {
        address[] memory path = new address[](2);
        path[0] = QUSDC;
        path[1] = WQIE;
        return IRouterMin(ROUTER).getAmountsOut(amountIn, path)[1];
    }

    function test_swapThroughRealRouter() public {
        _grant();
        uint256 floor = _quote(1e6) * 9900 / 10000;
        uint256 before = IERC20Min(WQIE).balanceOf(owner);
        IAgeiGate.Intent memory intent = _intent(1, 1e6, floor, 1);
        uint256 out = gate.execute(intent, _sign(intent));
        assertGe(out, floor);
        assertEq(IERC20Min(WQIE).balanceOf(owner) - before, out);
        assertEq(IERC20Min(QUSDC).balanceOf(address(gate)), 0);
        assertEq(IERC20Min(WQIE).balanceOf(address(gate)), 0);
    }

    function test_slippageFloorRejectsLowMinOut() public {
        _grant();
        IAgeiGate.Intent memory intent = _intent(1, 1e6, _quote(1e6) * 9000 / 10000, 2);
        bytes memory sig = _sign(intent);
        vm.expectRevert(IAgeiGate.SlippageTooHigh.selector);
        gate.execute(intent, sig);
    }

    function test_transferLimitsReplayAndAllowlist() public {
        _grant();
        uint256 start = IERC20Min(QUSDC).balanceOf(recip);

        IAgeiGate.Intent memory first = _intent(0, 2e6, 0, 3);
        bytes memory firstSig = _sign(first);
        gate.execute(first, firstSig);
        assertEq(IERC20Min(QUSDC).balanceOf(recip) - start, 2e6);

        vm.expectRevert(IAgeiGate.NonceUsed.selector);
        gate.execute(first, firstSig);

        IAgeiGate.Intent memory big = _intent(0, 6e6, 0, 4);
        bytes memory bigSig = _sign(big);
        vm.expectRevert(IAgeiGate.PerTxLimitExceeded.selector);
        gate.execute(big, bigSig);

        IAgeiGate.Intent memory stranger = _intent(0, 1e6, 0, 5);
        stranger.recipient = address(0xDEAD);
        bytes memory strangerSig = _sign(stranger);
        vm.expectRevert(IAgeiGate.RecipientNotAllowed.selector);
        gate.execute(stranger, strangerSig);

        IAgeiGate.Intent memory a = _intent(0, 4e6, 0, 6);
        gate.execute(a, _sign(a));
        IAgeiGate.Intent memory b = _intent(0, 4e6, 0, 7);
        gate.execute(b, _sign(b));
        IAgeiGate.Intent memory c = _intent(0, 1e6, 0, 8);
        bytes memory cSig = _sign(c);
        vm.expectRevert(IAgeiGate.PeriodLimitExceeded.selector);
        gate.execute(c, cSig);
    }

    function test_revokeAllBlocksSpending() public {
        _grant();
        vm.prank(owner);
        gate.revokeAll(agent);
        IAgeiGate.Intent memory intent = _intent(0, 1e6, 0, 9);
        bytes memory sig = _sign(intent);
        vm.expectRevert(IAgeiGate.GrantInactive.selector);
        gate.execute(intent, sig);
    }

    function test_wrongSignerRejected() public {
        _grant();
        IAgeiGate.Intent memory intent = _intent(0, 1e6, 0, 10);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(0xC0FFEE, bytes32(uint256(1)));
        vm.expectRevert(IAgeiGate.InvalidSignature.selector);
        gate.execute(intent, abi.encodePacked(r, s, v));
    }

    function test_expiredAndNotYetValidIntents() public {
        _grant();
        IAgeiGate.Intent memory late = _intent(0, 1e6, 0, 11);
        late.validBefore = uint48(block.timestamp - 1);
        bytes memory lateSig = _sign(late);
        vm.expectRevert(IAgeiGate.IntentExpired.selector);
        gate.execute(late, lateSig);

        IAgeiGate.Intent memory early = _intent(0, 1e6, 0, 12);
        early.validAfter = uint48(block.timestamp + 100);
        bytes memory earlySig = _sign(early);
        vm.expectRevert(IAgeiGate.IntentNotYetValid.selector);
        gate.execute(early, earlySig);
    }

    function test_periodWindowRollsOver() public {
        _grant();
        IAgeiGate.Intent memory a = _intent(0, 5e6, 0, 13);
        gate.execute(a, _sign(a));
        IAgeiGate.Intent memory b = _intent(0, 5e6, 0, 14);
        gate.execute(b, _sign(b));
        vm.warp(block.timestamp + 1 days + 1);
        IAgeiGate.Intent memory c = _intent(0, 5e6, 0, 15);
        gate.execute(c, _sign(c));
    }
}
