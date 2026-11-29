// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {AgeiGate} from "../src/AgeiGate.sol";
import {TestQUSDC} from "../src/testnet/TestQUSDC.sol";
import {TestWQIE} from "../src/testnet/TestWQIE.sol";
import {TestV2Factory} from "../src/testnet/TestV2Factory.sol";
import {TestV2Router} from "../src/testnet/TestV2Router.sol";

contract DeployTestnet is Script {
    uint256 internal constant SEED_WQIE = 28_614_540_000_000_000_000_000;
    uint256 internal constant SEED_QUSDC = 4_570_610_000;
    uint256 internal constant OWNER_QUSDC = 1_000_000_000;
    uint256 internal constant TOP_UP = 0.2 ether;
    uint256 internal constant TOP_UP_FLOOR = 0.05 ether;
    uint256 internal constant DEPLOYER_RESERVE = 0.6 ether;

    function run() external {
        address owner = vm.envAddress("OWNER_ADDRESS");
        address relayer = vm.envAddress("RELAYER_ADDRESS");

        vm.startBroadcast();
        address deployer = msg.sender;

        TestQUSDC qusdc = new TestQUSDC();
        TestWQIE wqie = new TestWQIE();
        TestV2Factory factory = new TestV2Factory();
        TestV2Router router = new TestV2Router(address(factory), address(wqie));
        address pair = factory.createPair(address(qusdc), address(wqie));

        wqie.mintTest(deployer, SEED_WQIE);
        qusdc.mintTest(deployer, SEED_QUSDC);
        wqie.approve(address(router), SEED_WQIE);
        qusdc.approve(address(router), SEED_QUSDC);
        router.addLiquidity(
            address(wqie), address(qusdc), SEED_WQIE, SEED_QUSDC, SEED_WQIE, SEED_QUSDC, deployer, block.timestamp + 3600
        );

        AgeiGate gate = new AgeiGate(address(router));

        qusdc.mintTest(owner, OWNER_QUSDC);

        if (deployer.balance > DEPLOYER_RESERVE + 2 * TOP_UP) {
            if (owner.balance < TOP_UP_FLOOR) payable(owner).transfer(TOP_UP);
            if (relayer.balance < TOP_UP_FLOOR) payable(relayer).transfer(TOP_UP);
        }
        vm.stopBroadcast();

        console2.log("DEPLOYER", deployer);
        console2.log("QUSDC", address(qusdc));
        console2.log("WQIE", address(wqie));
        console2.log("FACTORY", address(factory));
        console2.log("ROUTER", address(router));
        console2.log("PAIR", pair);
        console2.log("GATE", address(gate));
    }
}
