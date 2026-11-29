import type { ApiPort, RunTestArgs } from "@/lib/ports/types";
import {
  type Action,
  type Address,
  actionGraphSchema,
  actionSchema,
  actionSummarySchema,
  actionVersionSchema,
  type AgentGrantParams,
  agentGrantParamsSchema,
  type Analytics,
  analyticsSchema,
  CHAIN,
  COMPONENTS,
  componentDescriptorSchema,
  COMING_SOON,
  type CreateAgentArgs,
  type ExecutionPage,
  executionDetailSchema,
  executionSummarySchema,
  emptyGraph,
  type ExecutionSummary,
  INTEGRATION_BY_ID,
  integrationViewSchema,
  isAddress,
  type ListExecutionsFilters,
  MAX_GRANT_SLIPPAGE_BPS,
  MOCK_STUDIO_ORIGIN,
  missingRequirements,
  PortError,
  quoteQusdcToWqie,
  requirementHint,
  SECRET_NAME_PATTERN,
  slugify,
  slugProblem,
  swapQuoteSchema,
  type TraceEvent,
  uniqueSlug,
  validateGraph,
  withLocks,
  bitsToTemplates,
} from "@/lib/contracts";
import { agentView, deriveDelegate, findAgent, newAgentKey, permissionsOf } from "./agent-records";
import { probeConnection } from "./monitor-sim";
import { approveApproval, expireDueApprovals, listApprovals, prepareApproval, rejectApproval } from "./approvals";
import { runAction } from "./calls";
import { clock, isoAt } from "./clock";
import { delay } from "./delay";
import { findGrant, grantStatus } from "./gate-core";
import { newId } from "./ids";
import { connectedIntegrations, integrationView, integrationViews } from "./integrations";
import {
  createActionRecord,
  publishAction,
  summarizeAction,
} from "./records";
import { recoverMessageSigner } from "./signature";
import type { AgentRecord, ExecutionRecord, MockWorld } from "./state";
import { getScenario, getWorld, setScenario, transact } from "./store";

const SESSION_TTL_MS = 12 * 3_600_000;
const NONCE_TTL_MS = 10 * 60_000;
const DAY_MS = 86_400_000;

function unauthorized(reason: string): PortError {
  return new PortError("unauthorized", "Your session is not valid. Sign in again.", { details: { reason } });
}

function sessionAddress(): Address {
  const world = getWorld();
  const address = world.session.address;
  if (address === null) {
    throw unauthorized("signed_out");
  }
  const entry = world.sessions[address];
  if (!entry || Date.parse(entry.expiresAt) <= clock.now()) {
    throw unauthorized("session_expired");
  }
  return address;
}

async function writeGuard(): Promise<Address> {
  await delay();
  return sessionAddress();
}

async function readGuard(): Promise<Address> {
  await delay();
  if (getScenario().failNextRequest) {
    setScenario({ failNextRequest: false });
    throw new PortError("internal_error", "The server hit an unexpected problem. This failure was forced by the MOCK panel.");
  }
  return sessionAddress();
}

function findAction(world: MockWorld, owner: Address, id: string): Action {
  const action = world.actions.find((candidate) => candidate.id === id && candidate.ownerAddress === owner);
  if (!action) {
    throw new PortError("not_found", "That action does not exist or belongs to another account.");
  }
  return action;
}

function present(world: MockWorld, action: Action): Action {
  const summary = summarizeAction(world, action, clock.now());
  return actionSchema.parse({ ...action, executionCount: summary.executionCount, revenueAtomic24h: summary.revenueAtomic24h });
}

function validationError(message: string, field?: string, extra: Record<string, unknown> = {}): PortError {
  return new PortError("validation_failed", message, { details: { field, ...extra } });
}

function summaryOf(record: ExecutionRecord): ExecutionSummary {
  return executionSummarySchema.parse(record);
}

function randomHex(bytes: number): string {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  return Array.from(buffer, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function slugsOf(world: MockWorld, owner: Address): Set<string> {
  return new Set(world.actions.filter((action) => action.ownerAddress === owner).map((action) => action.slug));
}

function utcDay(milliseconds: number): string {
  return new Date(milliseconds).toISOString().slice(0, 10);
}

function computeAnalytics(world: MockWorld, owner: Address, args: { actionId?: string; range: "7d" | "30d" }): Analytics {
  const days = args.range === "7d" ? 7 : 30;
  const nowMs = clock.now();
  const since = nowMs - days * DAY_MS;
  const rows = world.executions.filter(
    (record) =>
      record.ownerAddress === owner &&
      record.caller !== "test" &&
      Date.parse(record.startedAt) >= since &&
      (args.actionId === undefined || record.actionId === args.actionId),
  );
  const revenueOf = (record: ExecutionRecord) =>
    record.payment?.status === "settled" ? BigInt(record.payment.amountAtomic) : 0n;
  const series: Analytics["series"] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = utcDay(nowMs - offset * DAY_MS);
    const dayRows = rows.filter((record) => utcDay(Date.parse(record.startedAt)) === date);
    series.push({
      date,
      calls: dayRows.length,
      revenueAtomic: dayRows.reduce((total, record) => total + revenueOf(record), 0n).toString(),
    });
  }
  const succeeded = rows.filter((record) => record.status === "succeeded").length;
  const payers = new Set(rows.filter((record) => record.payment?.status === "settled").map((record) => record.payment?.payer));
  const actions = world.actions.filter(
    (action) => action.ownerAddress === owner && (args.actionId === undefined || action.id === args.actionId),
  );
  const spent = rows
    .filter((record) => record.agentId !== null && record.status === "succeeded" && record.txHash !== null)
    .reduce((total, record) => total + BigInt(record.amountAtomic ?? "0"), 0n);
  return analyticsSchema.parse({
    calls: rows.length,
    successRate: rows.length === 0 ? 0 : succeeded / rows.length,
    revenueAtomic: rows.reduce((total, record) => total + revenueOf(record), 0n).toString(),
    spentAtomic: spent.toString(),
    payers: payers.size,
    series,
    perAction: actions.map((action) => {
      const own = rows.filter((record) => record.actionId === action.id);
      return {
        actionId: action.id,
        name: action.name,
        calls: own.length,
        revenueAtomic: own.reduce((total, record) => total + revenueOf(record), 0n).toString(),
        successRate: own.length === 0 ? 0 : own.filter((record) => record.status === "succeeded").length / own.length,
      };
    }),
  });
}

function assertOwnActions(world: MockWorld, owner: Address, ids: readonly string[]): void {
  for (const id of ids) {
    if (!world.actions.some((action) => action.id === id && action.ownerAddress === owner)) {
      throw validationError("One of the chosen actions does not exist.", "allowedActionIds");
    }
  }
}

function validateAgentInput(world: MockWorld, owner: Address, args: CreateAgentArgs): AgentGrantParams {
  const label = args.label.trim();
  if (label === "" || label.length > 40) {
    throw validationError("Give the agent a label of up to 40 characters.", "label");
  }
  if (args.delegateMode === "external" && (args.externalDelegate === undefined || !isAddress(args.externalDelegate))) {
    throw validationError("Paste the address of the key your agent will sign with.", "externalDelegate");
  }
  assertOwnActions(world, owner, args.allowedActionIds);
  const parsed = agentGrantParamsSchema.safeParse(args.grant);
  if (!parsed.success) {
    throw validationError("The permissions are not in the expected format.", "grant");
  }
  const grant = parsed.data;
  if (BigInt(grant.perTxLimit) <= 0n || BigInt(grant.periodLimit) <= 0n) {
    throw new PortError("invalid_policy", "The per-call and per-period caps must be above zero.", { details: { field: "grant" } });
  }
  if (grant.expiresAt !== 0 && grant.expiresAt <= clock.nowSeconds()) {
    throw validationError("The expiry must be in the future.", "expiresAt");
  }
  if (grant.maxSlippageBps > MAX_GRANT_SLIPPAGE_BPS) {
    throw new PortError("invalid_policy", "Slippage above 10 percent is not allowed by the Gate.", { details: { field: "maxSlippageBps" } });
  }
  return grant;
}

async function* streamTest(id: string, args: RunTestArgs, signal?: AbortSignal): AsyncGenerator<TraceEvent> {
  const owner = await writeGuard();
  const action = findAction(getWorld(), owner, id);
  if (getScenario().testRun === "rate_limited") {
    throw new PortError("rate_limited", "Too many test runs in a short time. Wait a moment and try again.", {
      details: { retryAfterSeconds: 10 },
    });
  }
  if (args.asAgentId !== undefined) {
    findAgent(getWorld(), owner, args.asAgentId);
  }
  const events: TraceEvent[] = [];
  let wake: (() => void) | null = null;
  let finished = false;
  let failure: unknown = null;
  const notify = () => {
    wake?.();
    wake = null;
  };
  const runner = runAction({
    action,
    version: null,
    caller: "test",
    mode: args.mode,
    input: args.input,
    resourceUrl: `${MOCK_STUDIO_ORIGIN}/api/actions/${action.id}/test`,
    asAgentId: args.asAgentId,
    signal,
    observer: (event) => {
      events.push(event);
      notify();
    },
  })
    .catch((error: unknown) => {
      failure = error;
    })
    .finally(() => {
      finished = true;
      notify();
    });
  while (true) {
    const next = events.shift();
    if (next) {
      yield next;
      continue;
    }
    if (finished) {
      break;
    }
    await new Promise<void>((resolve) => {
      wake = resolve;
    });
  }
  await runner;
  if (failure !== null) {
    throw failure;
  }
}

export function createMockApi(): ApiPort {
  return {
    auth: {
      async nonce(address) {
        await delay();
        const nonce = randomHex(16);
        const issued = clock.now();
        const message = [
          "Agei on QIE wants you to sign in with your wallet.",
          "",
          `Address: ${address}`,
          `Chain: QIE ${CHAIN.id}`,
          `Nonce: ${nonce}`,
          `Issued At: ${isoAt(issued)}`,
          `Expires At: ${isoAt(issued + NONCE_TTL_MS)}`,
          "",
          "Signing proves you own this address. It costs nothing and moves no funds.",
        ].join("\n");
        transact((world) => {
          world.authNonces[address.toLowerCase()] = { nonce, message };
        });
        return { nonce, message };
      },
      async verify({ address, message, signature }) {
        await delay();
        const key = address.toLowerCase();
        const issued = getWorld().authNonces[key];
        const failure = (reason: string) =>
          new PortError("unauthorized", "The signature could not be verified.", { details: { reason } });
        if (!issued || issued.message !== message) {
          throw failure("unknown_nonce");
        }
        const expires = /Expires At: (\S+)/.exec(message)?.[1];
        if (expires && Date.parse(expires) < clock.now()) {
          throw failure("message_expired");
        }
        if (recoverMessageSigner(message, signature) !== key) {
          throw failure("bad_signature");
        }
        transact((world) => {
          delete world.authNonces[key];
          world.sessions[key] = { expiresAt: isoAt(clock.now() + SESSION_TTL_MS) };
          world.session.address = address.toLowerCase() as Address;
          const rows = world.integrations[key] ?? {};
          world.integrations[key] = { ...rows, qie_wallet: rows.qie_wallet ?? { connectedAt: clock.nowIso() } };
        });
      },
      async logout() {
        await delay();
        transact((world) => {
          const address = world.session.address;
          if (address) {
            delete world.sessions[address];
          }
          world.session.address = null;
        });
      },
      async session() {
        await delay();
        const world = getWorld();
        const address = world.session.address;
        const entry = address ? world.sessions[address] : undefined;
        if (!address || !entry || Date.parse(entry.expiresAt) <= clock.now()) {
          return null;
        }
        return { address };
      },
    },
    async components() {
      const owner = await readGuard();
      const connected = connectedIntegrations(getWorld(), owner);
      return withLocks(COMPONENTS, connected).map((component) => componentDescriptorSchema.parse(component));
    },
    integrations: {
      async list() {
        const owner = await readGuard();
        return {
          integrations: integrationViews(getWorld(), owner).map((view) => integrationViewSchema.parse(view)),
          comingSoon: [...COMING_SOON],
        };
      },
      async connect(id) {
        const owner = await writeGuard();
        const world = getWorld();
        const descriptor = INTEGRATION_BY_ID[id];
        if (descriptor.connect.kind === "toggle") {
          const connected = connectedIntegrations(world, owner);
          const missing = missingRequirements(id, connected)[0];
          if (missing !== undefined) {
            throw new PortError("integration_not_connected", `${requirementHint(missing)}.`, {
              details: { integration: id, missing },
            });
          }
          transact((draft) => {
            const rows = draft.integrations[owner] ?? {};
            draft.integrations[owner] = { ...rows, [id]: { connectedAt: clock.nowIso() } };
          });
        }
        return integrationViewSchema.parse(integrationView(getWorld(), owner, id));
      },
      async disconnect(id) {
        const owner = await writeGuard();
        const descriptor = INTEGRATION_BY_ID[id];
        if (descriptor.connect.kind === "wallet") {
          throw validationError("Disconnect your wallet from the wallet menu.", "integration");
        }
        if (descriptor.connect.kind === "toggle") {
          transact((draft) => {
            const rows = { ...(draft.integrations[owner] ?? {}) };
            delete rows[id];
            draft.integrations[owner] = rows;
          });
        }
        return integrationViewSchema.parse(integrationView(getWorld(), owner, id));
      },
      async refresh(id) {
        const owner = await readGuard();
        return integrationViewSchema.parse(integrationView(getWorld(), owner, id));
      },
    },
    actions: {
      async list() {
        const owner = await readGuard();
        const world = getWorld();
        return world.actions
          .filter((action) => action.ownerAddress === owner)
          .map((action) => actionSummarySchema.parse(summarizeAction(world, action, clock.now())))
          .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt));
      },
      async create({ name, description }) {
        const owner = await writeGuard();
        const trimmed = name.trim();
        if (trimmed === "") {
          throw validationError("Give the action a name.", "name");
        }
        if (trimmed.length > 60) {
          throw validationError("The name can have at most 60 characters.", "name");
        }
        if (description.length > 280) {
          throw validationError("The description can have at most 280 characters.", "description");
        }
        const slug = slugify(trimmed);
        const problem = slugProblem(slug);
        if (problem) {
          throw validationError(problem, "name");
        }
        if (slugsOf(getWorld(), owner).has(slug)) {
          throw validationError(`You already have an action with the address "${slug}". Pick another name.`, "name", {
            reason: "slug_taken",
          });
        }
        return transact((world) => {
          const action = createActionRecord(world, {
            owner,
            name: trimmed,
            description: description.trim(),
            slug,
            graph: emptyGraph(),
            nowMs: clock.now(),
          });
          return present(world, action);
        });
      },
      async get(id) {
        const owner = await readGuard();
        const world = getWorld();
        return present(world, findAction(world, owner, id));
      },
      async saveDraft(id, { graph, baseRevision }) {
        const owner = await writeGuard();
        const parsed = actionGraphSchema.safeParse(graph);
        if (!parsed.success) {
          throw validationError("The graph is not in the expected format.", "graph");
        }
        const scenario = getScenario();
        if (scenario.draftSave === "conflict") {
          setScenario({ draftSave: "ok" });
          const currentRevision = transact((world) => {
            const action = findAction(world, owner, id);
            action.revision += 1;
            action.updatedAt = clock.nowIso();
            return action.revision;
          });
          throw new PortError("validation_failed", "This draft changed somewhere else. Reload to continue.", {
            status: 409,
            details: { currentRevision },
          });
        }
        return transact((world) => {
          const action = findAction(world, owner, id);
          if (action.revision !== baseRevision) {
            throw new PortError("validation_failed", "This draft changed somewhere else. Reload to continue.", {
              status: 409,
              details: { currentRevision: action.revision },
            });
          }
          action.draftGraph = parsed.data;
          action.revision += 1;
          action.updatedAt = clock.nowIso();
          return { revision: action.revision };
        });
      },
      async patch(id, args) {
        const owner = await writeGuard();
        return transact((world) => {
          const action = findAction(world, owner, id);
          if (args.name !== undefined) {
            const trimmed = args.name.trim();
            if (trimmed === "" || trimmed.length > 60) {
              throw validationError("The name must have 1 to 60 characters.", "name");
            }
            action.name = trimmed;
          }
          if (args.description !== undefined) {
            if (args.description.length > 280) {
              throw validationError("The description can have at most 280 characters.", "description");
            }
            action.description = args.description.trim();
          }
          action.updatedAt = clock.nowIso();
          return present(world, action);
        });
      },
      async remove(id) {
        const owner = await writeGuard();
        transact((world) => {
          const action = findAction(world, owner, id);
          if (action.status !== "draft" || world.versions.some((version) => version.actionId === id)) {
            throw validationError("Only a draft that was never published can be deleted.");
          }
          world.actions = world.actions.filter((candidate) => candidate.id !== id);
          for (const agent of world.agents) {
            agent.allowedActionIds = agent.allowedActionIds.filter((candidate) => candidate !== id);
          }
        });
      },
      async duplicate(id) {
        const owner = await writeGuard();
        return transact((world) => {
          const source = findAction(world, owner, id);
          const slug = uniqueSlug(`${source.slug}-copy`.slice(0, 48), slugsOf(world, owner));
          const copy = createActionRecord(world, {
            owner,
            name: `${source.name} (copy)`.slice(0, 60),
            description: source.description,
            slug,
            graph: structuredClone(source.draftGraph),
            nowMs: clock.now(),
          });
          return present(world, copy);
        });
      },
    },
    test: streamTest,
    secrets: {
      async list() {
        const owner = await readGuard();
        return Object.entries(getWorld().secrets[owner] ?? {})
          .map(([name, entry]) => ({ name, createdAt: entry.createdAt }))
          .sort((left, right) => left.name.localeCompare(right.name));
      },
      async put(name, value) {
        const owner = await writeGuard();
        if (!SECRET_NAME_PATTERN.test(name)) {
          throw validationError("Use 1 to 40 capital letters, digits or underscores, for example API_KEY.", "name");
        }
        if (value === "" || value.length > 4096) {
          throw validationError("The value must have 1 to 4096 characters.", "value");
        }
        transact((world) => {
          const current = world.secrets[owner] ?? {};
          world.secrets[owner] = { ...current, [name]: { value, createdAt: clock.nowIso() } };
        });
      },
      async delete(name) {
        const owner = await writeGuard();
        transact((world) => {
          const current = { ...(world.secrets[owner] ?? {}) };
          delete current[name];
          world.secrets[owner] = current;
        });
      },
    },
    publish: {
      async publish(id) {
        const owner = await writeGuard();
        const scenario = getScenario();
        if (scenario.publish === "fails") {
          throw new PortError("internal_error", "Publishing failed on the server. Nothing was published. Try again.");
        }
        const action = findAction(getWorld(), owner, id);
        const secretNames = Object.keys(getWorld().secrets[owner] ?? {});
        const validation = validateGraph(action.draftGraph, { secretNames });
        if (scenario.publish === "graph_invalid" || !validation.ok) {
          const problems = validation.ok
            ? [{ code: "required_config_missing", message: "The server rejected the graph. This failure was forced by the MOCK panel." }]
            : validation.problems;
          throw new PortError("graph_invalid", "The graph has problems, so it was not published.", {
            details: { problems },
          });
        }
        const connection = validateGraph(action.draftGraph, {
          secretNames,
          connectedIntegrations: connectedIntegrations(getWorld(), owner),
        });
        const missing = connection.problems.filter((problem) => problem.code === "integration_not_connected");
        if (missing.length > 0) {
          throw new PortError("integration_not_connected", "This action uses an integration that is not connected, so it was not published.", {
            details: { problems: missing },
          });
        }
        return transact((world) => {
          const current = findAction(world, owner, id);
          return actionVersionSchema.parse(publishAction(world, current, clock.now()));
        });
      },
      async pause(id) {
        const owner = await writeGuard();
        return transact((world) => {
          const action = findAction(world, owner, id);
          if (action.status !== "published") {
            throw validationError("Only a published action can be paused.");
          }
          action.status = "paused";
          action.updatedAt = clock.nowIso();
          return present(world, action);
        });
      },
      async resume(id) {
        const owner = await writeGuard();
        return transact((world) => {
          const action = findAction(world, owner, id);
          if (action.status !== "paused") {
            throw validationError("Only a paused action can be resumed.");
          }
          action.status = "published";
          action.updatedAt = clock.nowIso();
          return present(world, action);
        });
      },
      async unpublish(id) {
        const owner = await writeGuard();
        return transact((world) => {
          const action = findAction(world, owner, id);
          if (action.status === "draft") {
            throw validationError("This action is not published.");
          }
          action.status = "draft";
          action.publishedVersion = null;
          action.updatedAt = clock.nowIso();
          return present(world, action);
        });
      },
      async versions(id) {
        const owner = await readGuard();
        const world = getWorld();
        findAction(world, owner, id);
        return world.versions
          .filter((version) => version.actionId === id)
          .sort((left, right) => right.version - left.version)
          .map((version) => actionVersionSchema.parse(version));
      },
    },
    agents: {
      async list() {
        const owner = await readGuard();
        return getWorld()
          .agents.filter((record) => record.ownerAddress === owner)
          .map((record) => agentView(record, clock.now()))
          .sort((left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt));
      },
      async create(args) {
        const owner = await writeGuard();
        const grant = validateAgentInput(getWorld(), owner, args);
        const generated = args.delegateMode === "managed" ? newAgentKey() : null;
        const agent = transact((world) => {
          const id = newId(world, "agt");
          const delegateAddress = args.delegateMode === "managed" ? deriveDelegate(owner, id) : (args.externalDelegate ?? deriveDelegate(owner, id));
          const record: AgentRecord = {
            id,
            ownerAddress: owner,
            label: args.label.trim(),
            delegateMode: args.delegateMode,
            delegateAddress,
            keyHash: generated ? generated.hash : null,
            keyPrefix: generated ? generated.prefix : null,
            keyExpiresAt: null,
            keyRevokedAt: null,
            allowedActionIds: [...args.allowedActionIds],
            grant,
            chainStatus: "pending_chain",
            lastUsedAt: null,
            createdAt: clock.nowIso(),
          };
          world.agents.push(record);
          return agentView(record, clock.now());
        });
        return { agent, key: generated ? generated.key : null };
      },
      async patch(id, args) {
        const owner = await writeGuard();
        return transact((world) => {
          const record = findAgent(world, owner, id);
          if (args.label !== undefined) {
            const trimmed = args.label.trim();
            if (trimmed === "" || trimmed.length > 40) {
              throw validationError("Give the agent a label of up to 40 characters.", "label");
            }
            record.label = trimmed;
          }
          if (args.allowedActionIds !== undefined) {
            assertOwnActions(world, owner, args.allowedActionIds);
            record.allowedActionIds = [...args.allowedActionIds];
          }
          return agentView(record, clock.now());
        });
      },
      async permissions(id) {
        const owner = await readGuard();
        transact((world) => {
          expireDueApprovals(world, clock.now());
        });
        const world = getWorld();
        return permissionsOf(world, findAgent(world, owner, id), clock.now());
      },
      async sync(id) {
        const owner = await writeGuard();
        return transact((world) => {
          const record = findAgent(world, owner, id);
          const grant = findGrant(world, owner, record.delegateAddress, record.grant.token);
          if (grant) {
            const nowSeconds = clock.nowSeconds();
            record.chainStatus = grantStatus(grant, nowSeconds) === "revoked" ? "revoked" : "active";
            const mirrored: AgentGrantParams = {
              token: grant.token,
              perTxLimit: grant.grant.perTxLimit,
              periodLimit: grant.grant.periodLimit,
              periodSeconds: Math.max(grant.grant.periodSeconds, 1),
              expiresAt: grant.grant.expiresAt,
              templates: bitsToTemplates(grant.grant.templates),
              recipients: [...grant.recipients],
              recipientAllowlistOn: grant.grant.recipientAllowlistOn,
              assetsOut: [...grant.assetsOut],
              maxSlippageBps: grant.grant.maxSlippageBps,
            };
            if (mirrored.templates.length > 0) {
              record.grant = mirrored;
            }
          }
          return agentView(record, clock.now());
        });
      },
      async revoke(id) {
        const owner = await writeGuard();
        return transact((world) => {
          const record = findAgent(world, owner, id);
          if (record.keyHash !== null && record.keyRevokedAt === null) {
            record.keyRevokedAt = clock.nowIso();
          }
          return agentView(record, clock.now());
        });
      },
      tools: (id) => probeConnection(id),
      async regenerateKey(id) {
        const owner = await writeGuard();
        const generated = newAgentKey();
        const agent = transact((world) => {
          const record = findAgent(world, owner, id);
          if (record.delegateMode !== "managed") {
            throw validationError("Only a managed agent has a key to regenerate.");
          }
          if (record.keyRevokedAt !== null) {
            throw validationError("This agent was revoked. Create a new one instead.");
          }
          record.keyHash = generated.hash;
          record.keyPrefix = generated.prefix;
          record.lastUsedAt = null;
          return agentView(record, clock.now());
        });
        return { agent, key: generated.key };
      },
    },
    approvals: {
      async list(status = "pending") {
        const owner = await readGuard();
        transact((world) => {
          expireDueApprovals(world, clock.now());
        });
        return listApprovals(getWorld(), owner, status);
      },
      async prepare(id) {
        const owner = await writeGuard();
        return prepareApproval(owner, id);
      },
      async approve(id, { signature }) {
        const owner = await writeGuard();
        return approveApproval(owner, id, signature);
      },
      async reject(id) {
        const owner = await writeGuard();
        return rejectApproval(owner, id);
      },
    },
    executions: {
      async list(filters: ListExecutionsFilters): Promise<ExecutionPage> {
        const owner = await readGuard();
        if (getScenario().historyList === "fails") {
          throw new PortError("internal_error", "History could not be loaded. This failure was forced by the MOCK panel.");
        }
        const from = filters.from ? Date.parse(filters.from) : Number.NEGATIVE_INFINITY;
        const to = filters.to ? Date.parse(filters.to) : Number.POSITIVE_INFINITY;
        const matching = getWorld()
          .executions.filter(
            (record) =>
              record.ownerAddress === owner &&
              (filters.actionId === undefined || record.actionId === filters.actionId) &&
              (filters.agentId === undefined || record.agentId === filters.agentId) &&
              (filters.status === undefined || record.status === filters.status) &&
              (filters.paid === undefined || record.paid === filters.paid) &&
              Date.parse(record.startedAt) >= from &&
              Date.parse(record.startedAt) <= to,
          )
          .sort((left, right) => Date.parse(right.startedAt) - Date.parse(left.startedAt));
        const limit = Math.min(Math.max(filters.limit ?? 20, 1), 100);
        const startIndex = filters.cursor ? matching.findIndex((record) => record.id === filters.cursor) + 1 : 0;
        const page = matching.slice(startIndex, startIndex + limit);
        const last = page.at(-1);
        const hasMore = startIndex + limit < matching.length;
        return { items: page.map(summaryOf), nextCursor: hasMore && last ? last.id : undefined };
      },
      async get(id) {
        const owner = await readGuard();
        const record = getWorld().executions.find((candidate) => candidate.id === id && candidate.ownerAddress === owner);
        if (!record) {
          throw new PortError("not_found", "That execution does not exist or belongs to another account.");
        }
        return executionDetailSchema.parse(record);
      },
    },
    async analytics(args) {
      const owner = await readGuard();
      return computeAnalytics(getWorld(), owner, args);
    },
    dex: {
      async quote({ amountInAtomic, slippageBps }) {
        await readGuard();
        if (getScenario().swap === "no_liquidity") {
          throw new PortError("no_liquidity", "The QIEDEX pool cannot fill a swap of this size right now.");
        }
        if (amountInAtomic <= 0n) {
          throw validationError("The amount must be above zero.", "amountIn");
        }
        return swapQuoteSchema.parse(quoteQusdcToWqie(amountInAtomic, slippageBps));
      },
    },
  };
}
