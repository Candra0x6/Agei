// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {AgeiGate} from "../src/AgeiGate.sol";

contract DeployGate is Script {
    error UnexpectedChain(uint256 chainId);

    function run(address router) external returns (AgeiGate gate) {
        if (block.chainid != 1990 && block.chainid != 1983) revert UnexpectedChain(block.chainid);
        vm.startBroadcast();
        gate = new AgeiGate(router);
        vm.stopBroadcast();
        console2.log("CHAIN_ID", block.chainid);
        console2.log("GATE", address(gate));
        console2.log("ROUTER", router);
        console2.log("DOMAIN_SEPARATOR");
        console2.logBytes32(gate.DOMAIN_SEPARATOR());
    }
}
