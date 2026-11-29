// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract TestWQIE is ERC20 {
    uint256 public constant MINT_CAP = 1_000_000e18;

    event Deposit(address indexed dst, uint256 wad);
    event Withdrawal(address indexed src, uint256 wad);

    error MintCapExceeded();
    error NativeTransferFailed();

    constructor() ERC20("Wrapped QIE (Agei test)", "WQIE") {}

    receive() external payable {
        deposit();
    }

    function deposit() public payable {
        _mint(msg.sender, msg.value);
        emit Deposit(msg.sender, msg.value);
    }

    function withdraw(uint256 wad) external {
        _burn(msg.sender, wad);
        (bool ok,) = msg.sender.call{value: wad}("");
        if (!ok) revert NativeTransferFailed();
        emit Withdrawal(msg.sender, wad);
    }

    function mintTest(address to, uint256 amount) external {
        if (amount > MINT_CAP) revert MintCapExceeded();
        _mint(to, amount);
    }
}
