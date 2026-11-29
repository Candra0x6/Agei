// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IAgeiGate} from "./interfaces/IAgeiGate.sol";

interface IUniswapV2Router {
    function getAmountsOut(uint256 amountIn, address[] calldata path) external view returns (uint256[] memory amounts);
    function swapExactTokensForTokens(
        uint256 amountIn,
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256 deadline
    ) external returns (uint256[] memory amounts);
}

contract AgeiGate is IAgeiGate, EIP712 {
    using SafeERC20 for IERC20;

    error RouterNotContract();

    struct StoredGrant {
        bool active;
        uint48 expiresAt;
        uint128 perTxLimit;
        uint128 periodLimit;
        uint32 periodSeconds;
        uint8 templates;
        bool recipientAllowlistOn;
        uint16 maxSlippageBps;
        uint32 epoch;
    }

    struct Window {
        uint64 start;
        uint128 amount;
    }

    bytes32 private constant INTENT_TYPEHASH = keccak256(
        "Intent(address owner,address agent,uint8 kind,address token,address recipient,address assetOut,uint256 amount,uint256 minOut,bytes32 resourceId,bytes32 nonce,uint48 validAfter,uint48 validBefore)"
    );

    uint8 private constant KIND_TRANSFER = 0;
    uint8 private constant KIND_SWAP = 1;
    uint8 private constant BIT_TRANSFER = 1;
    uint8 private constant BIT_SWAP = 2;
    uint256 private constant MAX_LIST = 16;
    uint16 private constant MAX_SLIPPAGE_BPS = 1000;
    uint256 private constant BPS = 10000;
    uint256 private constant NOT_ENTERED = 1;
    uint256 private constant ENTERED = 2;

    address public immutable ROUTER;

    uint256 private _status = NOT_ENTERED;

    mapping(address owner => mapping(address agent => mapping(address token => StoredGrant))) private _grants;
    mapping(address owner => mapping(address agent => mapping(address token => Window))) private _windows;
    mapping(address owner => mapping(address agent => uint32)) private _epochs;
    mapping(address owner => mapping(address agent => mapping(uint32 epoch => mapping(address recipient => bool))))
        private _recipients;
    mapping(address owner => mapping(address agent => mapping(uint32 epoch => mapping(address asset => bool))))
        private _assetsOut;
    mapping(address owner => mapping(bytes32 nonce => bool)) private _nonces;

    modifier nonReentrant() {
        if (_status == ENTERED) revert Reentrancy();
        _status = ENTERED;
        _;
        _status = NOT_ENTERED;
    }

    constructor(address router) EIP712("AgeiGate", "1") {
        if (router.code.length == 0) revert RouterNotContract();
        ROUTER = router;
    }

    function setGrant(
        address agent,
        address token,
        Grant calldata grant,
        address[] calldata recipients,
        address[] calldata assetsOut
    ) external {
        if (
            (grant.active && (grant.periodSeconds == 0 || grant.templates == 0 || grant.templates > 3))
                || grant.maxSlippageBps > MAX_SLIPPAGE_BPS || recipients.length > MAX_LIST
                || assetsOut.length > MAX_LIST
        ) revert InvalidGrant();

        uint32 epoch = _epochs[msg.sender][agent];
        _grants[msg.sender][agent][token] = StoredGrant({
            active: grant.active,
            expiresAt: grant.expiresAt,
            perTxLimit: grant.perTxLimit,
            periodLimit: grant.periodLimit,
            periodSeconds: grant.periodSeconds,
            templates: grant.templates,
            recipientAllowlistOn: grant.recipientAllowlistOn,
            maxSlippageBps: grant.maxSlippageBps,
            epoch: epoch
        });

        _emitGrantSet(agent, token, grant);

        for (uint256 i = 0; i < recipients.length; i++) {
            _recipients[msg.sender][agent][epoch][recipients[i]] = true;
            emit RecipientSet(msg.sender, agent, recipients[i], true);
        }
        for (uint256 i = 0; i < assetsOut.length; i++) {
            _assetsOut[msg.sender][agent][epoch][assetsOut[i]] = true;
            emit AssetOutSet(msg.sender, agent, assetsOut[i], true);
        }
    }

    function _emitGrantSet(address agent, address token, Grant calldata grant) private {
        emit GrantSet(
            msg.sender,
            agent,
            token,
            grant.active,
            grant.expiresAt,
            grant.perTxLimit,
            grant.periodLimit,
            grant.periodSeconds,
            grant.templates,
            grant.recipientAllowlistOn,
            grant.maxSlippageBps
        );
    }

    function revokeGrant(address agent, address token) external {
        _grants[msg.sender][agent][token].active = false;
        emit GrantRevoked(msg.sender, agent, token);
    }

    function revokeAll(address agent) external {
        _epochs[msg.sender][agent] += 1;
        emit AllRevoked(msg.sender, agent);
    }

    function setRecipient(address agent, address recipient, bool allowed) external {
        _recipients[msg.sender][agent][_epochs[msg.sender][agent]][recipient] = allowed;
        emit RecipientSet(msg.sender, agent, recipient, allowed);
    }

    function setAssetOut(address agent, address asset, bool allowed) external {
        _assetsOut[msg.sender][agent][_epochs[msg.sender][agent]][asset] = allowed;
        emit AssetOutSet(msg.sender, agent, asset, allowed);
    }

    function execute(Intent calldata intent, bytes calldata signature)
        external
        nonReentrant
        returns (uint256 amountOut)
    {
        _checkSignature(intent, signature);
        if (block.timestamp < intent.validAfter) revert IntentNotYetValid();
        if (block.timestamp > intent.validBefore) revert IntentExpired();
        if (_nonces[intent.owner][intent.nonce]) revert NonceUsed();
        if (intent.amount == 0) revert ZeroAmount();

        bool isSwap = intent.kind == KIND_SWAP;
        if (intent.kind > KIND_SWAP) revert InvalidIntent();
        if (isSwap) {
            if (intent.assetOut == address(0) || intent.assetOut == intent.token || intent.recipient != address(0)) {
                revert InvalidIntent();
            }
        } else if (intent.recipient == address(0) || intent.assetOut != address(0) || intent.minOut != 0) {
            revert InvalidIntent();
        }

        _nonces[intent.owner][intent.nonce] = true;

        if (intent.agent != intent.owner) {
            _enforceGrant(intent, isSwap);
        }

        if (isSwap) {
            amountOut = _swap(intent);
        } else {
            IERC20(intent.token).safeTransferFrom(intent.owner, intent.recipient, intent.amount);
        }

        emit Executed(
            intent.owner,
            intent.agent,
            intent.token,
            intent.kind,
            intent.recipient,
            intent.assetOut,
            intent.amount,
            amountOut,
            intent.resourceId,
            intent.nonce
        );
    }

    function grantOf(address owner, address agent, address token) external view returns (Grant memory) {
        StoredGrant storage stored = _grants[owner][agent][token];
        return Grant({
            active: stored.active && stored.epoch == _epochs[owner][agent],
            expiresAt: stored.expiresAt,
            perTxLimit: stored.perTxLimit,
            periodLimit: stored.periodLimit,
            periodSeconds: stored.periodSeconds,
            templates: stored.templates,
            recipientAllowlistOn: stored.recipientAllowlistOn,
            maxSlippageBps: stored.maxSlippageBps
        });
    }

    function spentOf(address owner, address agent, address token)
        external
        view
        returns (uint64 windowStart, uint128 amount)
    {
        (windowStart, amount,) = _openWindow(owner, agent, token);
    }

    function remainingInWindow(address owner, address agent, address token)
        external
        view
        returns (uint256 remaining, uint64 windowEndsAt)
    {
        (, uint128 spent, uint64 endsAt) = _openWindow(owner, agent, token);
        uint128 limit = _grants[owner][agent][token].periodLimit;
        remaining = spent >= limit ? 0 : limit - spent;
        windowEndsAt = endsAt;
    }

    function isRecipientAllowed(address owner, address agent, address recipient) external view returns (bool) {
        return _recipients[owner][agent][_epochs[owner][agent]][recipient];
    }

    function isAssetOutAllowed(address owner, address agent, address asset) external view returns (bool) {
        return _assetsOut[owner][agent][_epochs[owner][agent]][asset];
    }

    function isNonceUsed(address owner, bytes32 nonce) external view returns (bool) {
        return _nonces[owner][nonce];
    }

    function DOMAIN_SEPARATOR() external view returns (bytes32) {
        return _domainSeparatorV4();
    }

    function _checkSignature(Intent calldata intent, bytes calldata signature) private view {
        bytes32 digest = _hashTypedDataV4(keccak256(abi.encode(INTENT_TYPEHASH, intent)));
        (address signer, ECDSA.RecoverError err,) = ECDSA.tryRecover(digest, signature);
        if (err != ECDSA.RecoverError.NoError || signer != intent.agent) revert InvalidSignature();
    }

    function _openWindow(address owner, address agent, address token)
        private
        view
        returns (uint64 start, uint128 amount, uint64 endsAt)
    {
        Window storage window = _windows[owner][agent][token];
        if (window.start == 0) return (0, 0, 0);
        uint256 end = uint256(window.start) + _grants[owner][agent][token].periodSeconds;
        if (block.timestamp >= end) return (0, 0, 0);
        return (window.start, window.amount, SafeCast.toUint64(end));
    }

    function _enforceGrant(Intent calldata intent, bool isSwap) private {
        StoredGrant storage grant = _grants[intent.owner][intent.agent][intent.token];
        uint32 epoch = _epochs[intent.owner][intent.agent];
        if (!grant.active || grant.epoch != epoch) revert GrantInactive();
        if (grant.expiresAt != 0 && block.timestamp > grant.expiresAt) revert GrantExpired();
        if ((grant.templates & (isSwap ? BIT_SWAP : BIT_TRANSFER)) == 0) revert TemplateNotAllowed();
        if (intent.amount > grant.perTxLimit) revert PerTxLimitExceeded();

        Window storage window = _windows[intent.owner][intent.agent][intent.token];
        bool open = window.start != 0 && block.timestamp < uint256(window.start) + grant.periodSeconds;
        uint256 spent = open ? window.amount : 0;
        if (spent + intent.amount > grant.periodLimit) revert PeriodLimitExceeded();

        if (isSwap) {
            if (!_assetsOut[intent.owner][intent.agent][epoch][intent.assetOut]) revert AssetNotAllowed();
            uint256 quote = _quote(intent.amount, intent.token, intent.assetOut);
            if (intent.minOut < (quote * (BPS - grant.maxSlippageBps)) / BPS) revert SlippageTooHigh();
        } else if (grant.recipientAllowlistOn && !_recipients[intent.owner][intent.agent][epoch][intent.recipient]) {
            revert RecipientNotAllowed();
        }

        if (!open) window.start = SafeCast.toUint64(block.timestamp);
        window.amount = SafeCast.toUint128(spent + intent.amount);
    }

    function _quote(uint256 amountIn, address tokenIn, address tokenOut) private view returns (uint256) {
        address[] memory path = new address[](2);
        path[0] = tokenIn;
        path[1] = tokenOut;
        try IUniswapV2Router(ROUTER).getAmountsOut(amountIn, path) returns (uint256[] memory amounts) {
            if (amounts.length != 2) revert SwapFailed();
            return amounts[1];
        } catch {
            revert SwapFailed();
        }
    }

    function _swap(Intent calldata intent) private returns (uint256 amountOut) {
        IERC20 tokenIn = IERC20(intent.token);
        IERC20 tokenOut = IERC20(intent.assetOut);
        uint256 gateBefore = tokenIn.balanceOf(address(this));
        uint256 ownerBefore = tokenOut.balanceOf(intent.owner);

        tokenIn.safeTransferFrom(intent.owner, address(this), intent.amount);
        tokenIn.forceApprove(ROUTER, intent.amount);

        address[] memory path = new address[](2);
        path[0] = intent.token;
        path[1] = intent.assetOut;
        try IUniswapV2Router(ROUTER).swapExactTokensForTokens(
            intent.amount, intent.minOut, path, intent.owner, block.timestamp
        ) returns (
            uint256[] memory
        ) {} catch {
            revert SwapFailed();
        }

        tokenIn.forceApprove(ROUTER, 0);

        if (tokenIn.balanceOf(address(this)) != gateBefore) revert SwapFailed();
        uint256 ownerAfter = tokenOut.balanceOf(intent.owner);
        if (ownerAfter < ownerBefore + intent.minOut) revert SwapFailed();
        amountOut = ownerAfter - ownerBefore;
    }
}
