// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract TestQUSDC is ERC20 {
    uint256 public constant MINT_CAP = 10_000e6;

    error MintCapExceeded();

    constructor() ERC20("Test QUSDC (Agei)", "QUSDC") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mintTest(address to, uint256 amount) external {
        if (amount > MINT_CAP) revert MintCapExceeded();
        _mint(to, amount);
    }
}
