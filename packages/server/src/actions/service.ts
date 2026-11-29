import {
  type Action,
  actionGraphSchema,
  type ActionGraph,
  actionSchema,
  type ActionSummary,
  actionSummarySchema,
  type ActionVersion,
  actionVersionSchema,
  type Address,
  type IntegrationId,
  emptyGraph,
  inputSchemaFromGraph,
  outputShapeFromGraph,
  PortError,
  pricingFromGraph,
  type Pricing,
  requirementsOfGraph,
  slugify,
  slugProblem,
  toolNameFromSlug,
  validateGraph,
} from "@agei/shared";
import { and, desc, eq, gte, inArray, max, ne, sql } from "drizzle-orm";
import { getDb } from "../db/client";
import { action, actionVersion, execution, owner, payment } from "../db/schema";
import { connectedIntegrationIds } from "../integrations/service";

type ActionRow = typeof action.$inferSelect;
type VersionRow = typeof actionVersion.$inferSelect;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_MS = 86_400_000;

function notFound(): PortError {
  return new PortError("not_found", "That action does not exist.");
}

function invalid(message: string, field?: string, extra: Record<string, unknown> = {}): PortError {
  return new PortError("validation_failed", message, { details: { field, ...extra } });
}

export function endpointsFor(baseUrl: string, ownerAddress: Address, slug: string): ActionVersion["endpoints"] {
  return { mcp: `${baseUrl}/api/mcp/${ownerAddress}`, rest: `${baseUrl}/api/a/${ownerAddress}/${slug}` };
}

function toVersion(row: VersionRow, actionRow: ActionRow, baseUrl: string): ActionVersion {
  return actionVersionSchema.parse({
    id: row.id,
    actionId: row.actionId,
    version: row.version,
    graph: row.graph,
    inputSchema: row.inputSchema,
    outputShape: row.outputShape,
    pricing: row.pricing,
    toolName: row.toolName,
    publishedAt: row.publishedAt.toISOString(),
    requirements: row.requirements,
    endpoints: endpointsFor(baseUrl, actionRow.ownerAddress, actionRow.slug),
  });
}

type Stats = { executionCount: number; revenueAtomic24h: string };

async function loadStats(ownerAddress: Address): Promise<Map<string, Stats>> {
  const db = await getDb();
  const counts = await db
    .select({ actionId: execution.actionId, total: sql<number>`count(*)::int` })
    .from(execution)
    .where(and(eq(execution.ownerAddress, ownerAddress), ne(execution.caller, "test")))
    .groupBy(execution.actionId);
  const revenue = await db
    .select({
      actionId: execution.actionId,
      total: sql<string>`coalesce(sum(${payment.amountAtomic}::numeric), 0)::text`,
    })
    .from(payment)
    .innerJoin(execution, eq(payment.executionId, execution.id))
    .where(
      and(
        eq(execution.ownerAddress, ownerAddress),
        eq(payment.status, "settled"),
        gte(payment.createdAt, new Date(Date.now() - DAY_MS)),
      ),
    )
    .groupBy(execution.actionId);
  const stats = new Map<string, Stats>();
  for (const row of counts) {
    if (row.actionId !== null) {
      stats.set(row.actionId, { executionCount: row.total, revenueAtomic24h: "0" });
    }
  }
  for (const row of revenue) {
    if (row.actionId !== null) {
      const current = stats.get(row.actionId) ?? { executionCount: 0, revenueAtomic24h: "0" };
      stats.set(row.actionId, { ...current, revenueAtomic24h: row.total });
    }
  }
  return stats;
}

async function loadCurrentVersions(rows: ActionRow[]): Promise<Map<string, VersionRow>> {
  const ids = rows.flatMap((row) => (row.currentVersionId === null ? [] : [row.currentVersionId]));
  if (ids.length === 0) {
    return new Map();
  }
  const db = await getDb();
  const versions = await db
    .select()
    .from(actionVersion)
    .where(inArray(actionVersion.id, ids));
  return new Map(versions.map((version) => [version.id, version]));
}

function priceOf(row: ActionRow, version: VersionRow | undefined): Pricing | null {
  if (version !== undefined) {
    return version.pricing;
  }
  const graph = actionGraphSchema.safeParse(row.draftGraph);
  return graph.success ? pricingFromGraph(graph.data, row.ownerAddress) : null;
}

function toSummary(row: ActionRow, version: VersionRow | undefined, stats: Stats | undefined): ActionSummary {
  return actionSummarySchema.parse({
    id: row.id,
    slug: row.slug,
    name: row.name,
    status: row.status,
    executionCount: stats?.executionCount ?? 0,
    revenueAtomic24h: stats?.revenueAtomic24h ?? "0",
    pricing: priceOf(row, version),
    updatedAt: row.updatedAt.toISOString(),
  });
}

function toAction(row: ActionRow, version: VersionRow | undefined, stats: Stats | undefined): Action {
  return actionSchema.parse({
    ...toSummary(row, version, stats),
    description: row.description,
    ownerAddress: row.ownerAddress,
    draftGraph: row.draftGraph,
    revision: row.revision,
    createdAt: row.createdAt.toISOString(),
    publishedVersion: version
      ? { id: version.id, version: version.version, publishedAt: version.publishedAt.toISOString() }
      : null,
  });
}

async function findOwned(ownerAddress: Address, id: string): Promise<ActionRow> {
  if (!UUID.test(id)) {
    throw notFound();
  }
  const db = await getDb();
  const rows = await db
    .select()
    .from(action)
    .where(and(eq(action.id, id), eq(action.ownerAddress, ownerAddress)))
    .limit(1);
  const row = rows[0];
  if (row === undefined) {
    throw notFound();
  }
  return row;
}

export async function loadOwnedAction(ownerAddress: Address, id: string): Promise<ActionRow> {
  return findOwned(ownerAddress, id);
}

async function presentAction(ownerAddress: Address, row: ActionRow): Promise<Action> {
  const [versions, stats] = await Promise.all([loadCurrentVersions([row]), loadStats(ownerAddress)]);
  return toAction(row, row.currentVersionId ? versions.get(row.currentVersionId) : undefined, stats.get(row.id));
}

export async function listActions(ownerAddress: Address): Promise<ActionSummary[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(action)
    .where(eq(action.ownerAddress, ownerAddress))
    .orderBy(desc(action.updatedAt));
  const [versions, stats] = await Promise.all([loadCurrentVersions(rows), loadStats(ownerAddress)]);
  return rows.map((row) =>
    toSummary(row, row.currentVersionId ? versions.get(row.currentVersionId) : undefined, stats.get(row.id)),
  );
}

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && typeof current === "object" && current !== null; depth += 1) {
    if ("code" in current && current.code === "23505") {
      return true;
    }
    current = "cause" in current ? current.cause : null;
  }
  return false;
}

export async function createAction(ownerAddress: Address, args: { name: string; description: string }): Promise<Action> {
  const name = args.name.trim();
  if (name === "") {
    throw invalid("Give the action a name.", "name");
  }
  if (name.length > 60) {
    throw invalid("The name can have at most 60 characters.", "name");
  }
  if (args.description.length > 280) {
    throw invalid("The description can have at most 280 characters.", "description");
  }
  const slug = slugify(name);
  const problem = slugProblem(slug);
  if (problem) {
    throw invalid(problem, "name");
  }
  const db = await getDb();
  const slugTaken = () =>
    invalid(`You already have an action with the address "${slug}". Pick another name.`, "name", {
      reason: "slug_taken",
    });
  try {
    const row = await db.transaction(async (tx) => {
      await tx.insert(owner).values({ address: ownerAddress }).onConflictDoNothing();
      const existing = await tx
        .select({ id: action.id })
        .from(action)
        .where(and(eq(action.ownerAddress, ownerAddress), eq(action.slug, slug)))
        .limit(1);
      if (existing[0] !== undefined) {
        throw slugTaken();
      }
      const inserted = await tx
        .insert(action)
        .values({
          ownerAddress,
          slug,
          name,
          description: args.description.trim(),
          draftGraph: emptyGraph(),
        })
        .returning();
      const created = inserted[0];
      if (created === undefined) {
        throw new PortError("internal_error", "The action could not be created.");
      }
      return created;
    });
    return toAction(row, undefined, undefined);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw slugTaken();
    }
    throw error;
  }
}

export async function getAction(ownerAddress: Address, id: string): Promise<Action> {
  return presentAction(ownerAddress, await findOwned(ownerAddress, id));
}

export async function patchAction(
  ownerAddress: Address,
  id: string,
  args: { name?: string; description?: string },
): Promise<Action> {
  await findOwned(ownerAddress, id);
  const values: Partial<typeof action.$inferInsert> = { updatedAt: new Date() };
  if (args.name !== undefined) {
    const trimmed = args.name.trim();
    if (trimmed === "" || trimmed.length > 60) {
      throw invalid("The name must have 1 to 60 characters.", "name");
    }
    values.name = trimmed;
  }
  if (args.description !== undefined) {
    if (args.description.length > 280) {
      throw invalid("The description can have at most 280 characters.", "description");
    }
    values.description = args.description.trim();
  }
  const db = await getDb();
  const rows = await db
    .update(action)
    .set(values)
    .where(and(eq(action.id, id), eq(action.ownerAddress, ownerAddress)))
    .returning();
  const row = rows[0];
  if (row === undefined) {
    throw notFound();
  }
  return presentAction(ownerAddress, row);
}

export async function saveDraft(
  ownerAddress: Address,
  id: string,
  args: { graph: unknown; baseRevision: number },
): Promise<{ revision: number }> {
  const parsed = actionGraphSchema.safeParse(args.graph);
  if (!parsed.success) {
    throw invalid("The graph is not in the expected format.", "graph");
  }
  const current = await findOwned(ownerAddress, id);
  const db = await getDb();
  const rows = await db
    .update(action)
    .set({ draftGraph: parsed.data, revision: sql`${action.revision} + 1`, updatedAt: new Date() })
    .where(and(eq(action.id, id), eq(action.ownerAddress, ownerAddress), eq(action.revision, args.baseRevision)))
    .returning({ revision: action.revision });
  const saved = rows[0];
  if (saved === undefined) {
    const latest = await findOwned(ownerAddress, id).catch(() => current);
    throw new PortError("validation_failed", "This draft changed somewhere else. Reload to continue.", {
      status: 409,
      details: { currentRevision: latest.revision },
    });
  }
  return { revision: saved.revision };
}

export async function publishAction(ownerAddress: Address, id: string, baseUrl: string): Promise<ActionVersion> {
  const row = await findOwned(ownerAddress, id);
  const graphResult = actionGraphSchema.safeParse(row.draftGraph);
  if (!graphResult.success) {
    throw new PortError("graph_invalid", "The graph has problems, so it was not published.", {
      details: { problems: [{ code: "required_config_missing", message: "The saved graph is not in the expected format." }] },
    });
  }
  const graph: ActionGraph = graphResult.data;
  const structural = validateGraph(graph);
  if (!structural.ok) {
    throw new PortError("graph_invalid", "The graph has problems, so it was not published.", {
      details: { problems: structural.problems },
    });
  }
  const connected: IntegrationId[] = await connectedIntegrationIds(ownerAddress);
  const connection = validateGraph(graph, { connectedIntegrations: connected });
  const missing = connection.problems.filter((problem) => problem.code === "integration_not_connected");
  if (missing.length > 0) {
    throw new PortError(
      "integration_not_connected",
      "This action uses an integration that is not connected, so it was not published.",
      { details: { problems: missing } },
    );
  }
  const db = await getDb();
  const version = await db.transaction(async (tx) => {
    await tx.execute(sql`select id from ${action} where ${action.id} = ${id} for update`);
    const latest = await tx
      .select({ value: max(actionVersion.version) })
      .from(actionVersion)
      .where(eq(actionVersion.actionId, id));
    const next = (latest[0]?.value ?? 0) + 1;
    const inserted = await tx
      .insert(actionVersion)
      .values({
        actionId: id,
        version: next,
        graph,
        inputSchema: inputSchemaFromGraph(graph),
        outputShape: outputShapeFromGraph(graph),
        pricing: pricingFromGraph(graph, ownerAddress),
        requirements: requirementsOfGraph(graph),
        toolName: toolNameFromSlug(row.slug),
      })
      .returning();
    const created = inserted[0];
    if (created === undefined) {
      throw new PortError("internal_error", "Publishing failed on the server. Nothing was published. Try again.");
    }
    await tx
      .update(action)
      .set({ status: "published", currentVersionId: created.id, updatedAt: new Date() })
      .where(eq(action.id, id));
    return created;
  });
  return toVersion(version, row, baseUrl);
}

async function transition(
  ownerAddress: Address,
  id: string,
  allowed: ActionRow["status"][],
  message: string,
  values: Partial<typeof action.$inferInsert>,
): Promise<Action> {
  const row = await findOwned(ownerAddress, id);
  if (!allowed.includes(row.status)) {
    throw invalid(message);
  }
  const db = await getDb();
  const updated = await db
    .update(action)
    .set({ ...values, updatedAt: new Date() })
    .where(and(eq(action.id, id), eq(action.ownerAddress, ownerAddress), eq(action.status, row.status)))
    .returning();
  const next = updated[0];
  if (next === undefined) {
    throw invalid("This action changed somewhere else. Reload to continue.");
  }
  return presentAction(ownerAddress, next);
}

export function pauseAction(ownerAddress: Address, id: string): Promise<Action> {
  return transition(ownerAddress, id, ["published"], "Only a published action can be paused.", { status: "paused" });
}

export function resumeAction(ownerAddress: Address, id: string): Promise<Action> {
  return transition(ownerAddress, id, ["paused"], "Only a paused action can be resumed.", { status: "published" });
}

export function unpublishAction(ownerAddress: Address, id: string): Promise<Action> {
  return transition(ownerAddress, id, ["published", "paused"], "This action is not published.", {
    status: "draft",
    currentVersionId: null,
  });
}

export async function listVersions(ownerAddress: Address, id: string, baseUrl: string): Promise<ActionVersion[]> {
  const row = await findOwned(ownerAddress, id);
  const db = await getDb();
  const versions = await db
    .select()
    .from(actionVersion)
    .where(eq(actionVersion.actionId, id))
    .orderBy(desc(actionVersion.version));
  return versions.map((version) => toVersion(version, row, baseUrl));
}
