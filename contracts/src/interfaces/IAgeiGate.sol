// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

interface IAgeiGate {
    struct Grant {
        bool active;
        uint48 expiresAt;
        uint128 perTxLimit;
        uint128 periodLimit;
        uint32 periodSeconds;
        uint8 templates;
        bool recipientAllowlistOn;
        uint16 maxSlippageBps;
    }

    struct Intent {
        address owner;
        address agent;
        uint8 kind;
        address token;
        address recipient;
        address assetOut;
        uint256 amount;
        uint256 minOut;
        bytes32 resourceId;
        bytes32 nonce;
        uint48 validAfter;
        uint48 validBefore;
    }

    function setGrant(
        address agent,
        address token,
        Grant calldata grant,
        address[] calldata recipients,
        address[] calldata assetsOut
    ) external;
    function revokeGrant(address agent, address token) external;
    function revokeAll(address agent) external;
    function setRecipient(address agent, address recipient, bool allowed) external;
    function setAssetOut(address agent, address asset, bool allowed) external;
    function execute(Intent calldata intent, bytes calldata signature) external returns (uint256 amountOut);

    function grantOf(address owner, address agent, address token) external view returns (Grant memory);
    function spentOf(address owner, address agent, address token)
        external
        view
        returns (uint64 windowStart, uint128 amount);
    function remainingInWindow(address owner, address agent, address token)
        external
        view
        returns (uint256 remaining, uint64 windowEndsAt);
    function isRecipientAllowed(address owner, address agent, address recipient) external view returns (bool);
    function isAssetOutAllowed(address owner, address agent, address asset) external view returns (bool);
    function isNonceUsed(address owner, bytes32 nonce) external view returns (bool);
    function ROUTER() external view returns (address);
    function DOMAIN_SEPARATOR() external view returns (bytes32);

    event GrantSet(
        address indexed owner,
        address indexed agent,
        address indexed token,
        bool active,
        uint48 expiresAt,
        uint128 perTxLimit,
        uint128 periodLimit,
        uint32 periodSeconds,
        uint8 templates,
        bool recipientAllowlistOn,
        uint16 maxSlippageBps
    );
    event GrantRevoked(address indexed owner, address indexed agent, address indexed token);
    event AllRevoked(address indexed owner, address indexed agent);
    event RecipientSet(address indexed owner, address indexed agent, address indexed recipient, bool allowed);
    event AssetOutSet(address indexed owner, address indexed agent, address indexed asset, bool allowed);
    event Executed(
        address indexed owner,
        address indexed agent,
        address indexed token,
        uint8 kind,
        address recipient,
        address assetOut,
        uint256 amount,
        uint256 amountOut,
        bytes32 resourceId,
        bytes32 nonce
    );

    error InvalidSignature();
    error IntentNotYetValid();
    error IntentExpired();
    error NonceUsed();
    error ZeroAmount();
    error InvalidIntent();
    error GrantInactive();
    error GrantExpired();
    error TemplateNotAllowed();
    error PerTxLimitExceeded();
    error PeriodLimitExceeded();
    error RecipientNotAllowed();
    error AssetNotAllowed();
    error SlippageTooHigh();
    error SwapFailed();
    error InvalidGrant();
    error Reentrancy();
}
