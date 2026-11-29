import { detailsRecord, isPortError, type PortErrorCode, toPortError } from "./errors";

export type ErrorCopy = {
  title: string;
  message: string;
  hint?: string;
  retryable: boolean;
};

export type DescribedError = ErrorCopy & {
  code: PortErrorCode | "unknown";
  detail?: string;
};

export const ERROR_COPY: Record<PortErrorCode, ErrorCopy> = {
  unauthorized: {
    title: "You are signed out",
    message: "Your session is not valid any more, so the request was not accepted.",
    hint: "Sign in again with your wallet to continue. Nothing was changed.",
    retryable: false,
  },
  forbidden: {
    title: "Not allowed",
    message: "This account is not allowed to do that.",
    hint: "Switch to the account that owns this item.",
    retryable: false,
  },
  not_found: {
    title: "Not found",
    message: "We could not find that item, or it belongs to another account.",
    hint: "Go back to the list and open it from there.",
    retryable: false,
  },
  validation_failed: {
    title: "Please check the details",
    message: "Some of the values are missing or not in the expected format.",
    hint: "Fix the highlighted fields and try again.",
    retryable: false,
  },
  graph_invalid: {
    title: "The graph is not complete",
    message: "The server found problems in the graph, so it was not published or run.",
    hint: "Open the completeness list, fix each item, then try again. Nothing was charged.",
    retryable: false,
  },
  rate_limited: {
    title: "Too many requests",
    message: "You hit the rate limit for this action.",
    hint: "Wait a few seconds and retry. Nothing was charged.",
    retryable: true,
  },
  payload_too_large: {
    title: "Input is too large",
    message: "The data sent to the action is bigger than the 256 KB limit.",
    hint: "Send less data and try again.",
    retryable: false,
  },
  action_paused: {
    title: "This action is paused",
    message: "The publisher paused this action, so it does not accept calls right now.",
    hint: "Ask the publisher to resume it. Nothing was charged.",
    retryable: false,
  },
  action_not_published: {
    title: "This action is not published",
    message: "There is no published version of this action to call.",
    hint: "Publish it first, then connect again. Nothing was charged.",
    retryable: false,
  },
  integration_not_connected: {
    title: "An integration is not connected",
    message: "This action uses an integration that you have not connected yet.",
    hint: "Connect it in the Connections panel in Studio, then try again.",
    retryable: false,
  },
  payment_required: {
    title: "Payment required",
    message: "This action is paid. The caller must sign a payment before it runs.",
    hint: "Sign the payment and retry. Nothing was charged yet.",
    retryable: true,
  },
  invalid_signature: {
    title: "Payment signature rejected",
    message: "The signature does not belong to the agent that was named in the payment.",
    hint: "Sign the payment again with the agent key. Nothing was charged.",
    retryable: true,
  },
  wrong_network: {
    title: "Wrong network",
    message: "The payment was prepared for a network other than the QIE network Agei is connected to.",
    hint: "Switch your wallet to QIE and sign again. Nothing was charged.",
    retryable: true,
  },
  unsupported_token: {
    title: "Token not accepted",
    message: "Only the official QUSDC token can be used for payments. Look-alike tokens are refused.",
    hint: "Pay in QUSDC. Nothing was charged.",
    retryable: false,
  },
  intent_expired: {
    title: "Payment request expired",
    message: "The signed payment is past its validity window, so it was not used.",
    hint: "Request a fresh price and sign again. Nothing was charged.",
    retryable: true,
  },
  intent_not_yet_valid: {
    title: "Payment not valid yet",
    message: "The signed payment starts in the future, so it was not used.",
    hint: "Check the clock on the signing device and sign again. Nothing was charged.",
    retryable: true,
  },
  replayed_nonce: {
    title: "Payment already used",
    message: "That signed payment was already used once and cannot be replayed.",
    hint: "Create a new signed payment. Nothing was charged this time.",
    retryable: true,
  },
  resource_mismatch: {
    title: "Payment does not match this request",
    message: "The payment was issued for a different request, amount or recipient.",
    hint: "Ask for a new price for this exact input and sign again. Nothing was charged.",
    retryable: true,
  },
  policy_revoked: {
    title: "Agent permission was revoked",
    message: "The wallet owner revoked this agent, so it cannot move any more funds.",
    hint: "Create a new agent in Monitor to give it access again. Nothing was moved.",
    retryable: false,
  },
  policy_expired: {
    title: "Agent permission expired",
    message: "This agent permission is past its expiry date.",
    hint: "Edit the expiry in Monitor or create a new agent. Nothing was moved.",
    retryable: false,
  },
  over_limit_per_tx: {
    title: "Above the per-call limit",
    message: "This amount is higher than the most this agent may spend on one call.",
    hint: "Raise the per-call limit in Monitor, or approve this one request yourself. Nothing was charged.",
    retryable: false,
  },
  over_limit_period: {
    title: "Spending limit reached",
    message: "This agent already spent its budget for the current period.",
    hint: "Wait for the period to reset or raise the limit. Nothing was charged.",
    retryable: false,
  },
  payee_not_allowed: {
    title: "Recipient not on the allowlist",
    message: "This agent may only pay recipients on its allowlist, and this one is not on it.",
    hint: "Add the recipient to the agent allowlist in Monitor. Nothing was moved.",
    retryable: false,
  },
  asset_not_allowed: {
    title: "Output asset not allowed",
    message: "This agent may only swap into the output assets on its list, and this one is not on it.",
    hint: "Add the asset to the agent permissions in Monitor. Nothing was moved.",
    retryable: false,
  },
  template_not_allowed: {
    title: "This kind of action is not allowed",
    message: "The agent permission does not include transfers or swaps for this step.",
    hint: "Edit the agent permissions in Monitor to allow it. Nothing was moved.",
    retryable: false,
  },
  slippage_too_high: {
    title: "Swap slippage is too high",
    message: "The minimum output is lower than the agent's slippage limit allows, or the price moved too far.",
    hint: "Lower the slippage on the swap node, or raise the agent limit in Monitor. Nothing was moved.",
    retryable: true,
  },
  no_allowance: {
    title: "Spending is not approved",
    message: "The wallet has not approved enough QUSDC for the Gate.",
    hint: "Approve more QUSDC in Studio or Monitor. Nothing was charged.",
    retryable: false,
  },
  insufficient_balance: {
    title: "Not enough QUSDC",
    message: "The paying wallet does not hold enough QUSDC for this call.",
    hint: "Add QUSDC to the wallet and try again. Nothing was charged.",
    retryable: false,
  },
  invalid_policy: {
    title: "Permission settings are not valid",
    message: "The limits or period of this agent permission are not allowed by the Gate.",
    hint: "Use a period longer than zero and limits above zero.",
    retryable: false,
  },
  approval_queue_full: {
    title: "Too many approvals are waiting",
    message: "This agent already has 5 requests waiting for your decision, so it cannot ask for more.",
    hint: "Approve or reject the waiting requests in Monitor. Nothing was moved.",
    retryable: false,
  },
  approval_rejected: {
    title: "You rejected this request",
    message: "The request was rejected, so nothing was sent.",
    hint: "The agent can ask again. Nothing was moved.",
    retryable: false,
  },
  approval_expired: {
    title: "This request expired",
    message: "The request waited more than 24 hours for a decision, so it can no longer be approved.",
    hint: "The agent can ask again. Nothing was moved.",
    retryable: false,
  },
  settlement_pending: {
    title: "Payment is still settling",
    message: "The payment was sent to the chain and is waiting for confirmation.",
    hint: "Retry in a few seconds with the same request. It will not be charged twice.",
    retryable: true,
  },
  settlement_failed: {
    title: "Payment could not settle",
    message: "The chain refused the payment, so the action did not run.",
    hint: "Nothing was charged. Check balance and allowance, then try again.",
    retryable: true,
  },
  swap_failed: {
    title: "The swap did not go through",
    message: "The pool returned less than the minimum, so the swap was cancelled.",
    hint: "Nothing was moved. Try a smaller amount or a looser minimum.",
    retryable: true,
  },
  no_liquidity: {
    title: "No liquidity for this swap",
    message: "The QIEDEX pool cannot fill a swap of this size right now.",
    hint: "Nothing was moved. Try a smaller amount later.",
    retryable: true,
  },
  node_timeout: {
    title: "A step took too long",
    message: "One node did not answer within its time limit, so the run stopped.",
    hint: "Retry, or check the service this node calls.",
    retryable: true,
  },
  run_budget_exceeded: {
    title: "Run budget exceeded",
    message: "The run used more nodes, time or data than one run may use.",
    hint: "Simplify the graph to eight nodes or fewer.",
    retryable: false,
  },
  template_unresolved: {
    title: "A template could not be filled",
    message: "A value like {{node.output.field}} points to something that does not exist at that point of the run.",
    hint: "Open the node and pick the value from the autocomplete list.",
    retryable: false,
  },
  secret_missing: {
    title: "A secret is missing",
    message: "A node uses a secret that is not defined in Settings.",
    hint: "Add the secret in Settings, then run again.",
    retryable: false,
  },
  ssrf_blocked: {
    title: "Address blocked for safety",
    message: "That address points to a private or local network, or does not use HTTPS, so it was blocked.",
    hint: "Use a public HTTPS address.",
    retryable: false,
  },
  upstream_http_error: {
    title: "The API did not respond",
    message: "The service this node calls returned an error or could not be reached.",
    hint: "Check the URL and try again later.",
    retryable: true,
  },
  upstream_mcp_error: {
    title: "The MCP server did not respond",
    message: "The MCP server this node calls returned an error or does not know that tool.",
    hint: "Check the server URL and tool name.",
    retryable: true,
  },
  rpc_unavailable: {
    title: "Cannot reach the QIE network",
    message: "The chain RPC is not answering, so balances and limits cannot be read right now.",
    hint: "Retry in a moment. Nothing was changed or charged.",
    retryable: true,
  },
  internal_error: {
    title: "Something went wrong on our side",
    message: "The server hit an unexpected problem and could not finish.",
    hint: "Try again. If it keeps happening, report the time it occurred.",
    retryable: true,
  },
  wallet_rejected: {
    title: "You declined in the wallet",
    message: "The request was rejected in the wallet, so nothing happened.",
    hint: "Nothing was changed or charged. Try again when you are ready.",
    retryable: true,
  },
  wallet_missing: {
    title: "No QIE Wallet found",
    message: "This browser does not have a QIE-compatible wallet available.",
    hint: "Install the QIE Wallet extension, then reload the page.",
    retryable: false,
  },
  tx_reverted: {
    title: "The transaction failed on the chain",
    message: "The wallet sent the transaction, but the chain reverted it, so nothing changed.",
    hint: "Check the details and try again. Only the network fee may have been spent.",
    retryable: true,
  },
  not_wired: {
    title: "Live mode is not connected yet",
    message: "The live adapters are not wired yet, so this build only runs on mock data.",
    retryable: false,
  },
  network_error: {
    title: "Cannot reach the server",
    message: "The request did not get through. Check the address and your connection.",
    hint: "Retry in a moment. Nothing was changed or charged.",
    retryable: true,
  },
};

export function describeError(error: unknown): DescribedError {
  if (!isPortError(error)) {
    if (error instanceof Error && error.name === "AbortError") {
      return {
        code: "unknown",
        title: "Stopped",
        message: "The operation was stopped before it finished.",
        retryable: true,
      };
    }
    const fallback = ERROR_COPY.internal_error;
    return { code: "unknown", ...fallback };
  }
  const portError = toPortError(error);
  const base = ERROR_COPY[portError.code];
  const details = detailsRecord(portError);
  let copy: ErrorCopy = base;
  if (portError.code === "unauthorized") {
    if (details.reason === "expired") {
      copy = {
        title: "This key has expired",
        message: "The agent key is past its expiry date, so the request was refused.",
        hint: "Create a new agent or regenerate its key in Monitor.",
        retryable: false,
      };
    } else if (details.reason === "revoked") {
      copy = {
        title: "This key was revoked",
        message: "The agent key was revoked by its owner, so the request was refused.",
        hint: "Create a new agent or regenerate its key in Monitor.",
        retryable: false,
      };
    } else if (details.reason === "unknown") {
      copy = {
        title: "This key is not recognised",
        message: "No agent matches that key.",
        hint: "Check the key you copied, or regenerate it in Monitor.",
        retryable: false,
      };
    } else if (details.reason === "session_expired") {
      copy = {
        title: "Your session expired",
        message: "You were signed out after a while without activity.",
        hint: "Sign in again with your wallet. Nothing was changed.",
        retryable: false,
      };
    }
  }
  const detail = portError.message && portError.message !== copy.message ? portError.message : undefined;
  return { code: portError.code, ...copy, detail };
}

export function errorCopy(code: PortErrorCode): ErrorCopy {
  return ERROR_COPY[code];
}
