import {
  type Address,
  COMING_SOON,
  type IntegrationId,
  INTEGRATION_BY_ID,
  INTEGRATIONS,
  type IntegrationsListing,
  type IntegrationView,
  integrationViewSchema,
  missingRequirements,
  PortError,
  requirementHint,
} from "@agei/shared";
import { and, eq } from "drizzle-orm";
import { getAdapters } from "../adapters/registry";
import { getDb } from "../db/client";
import { integrationConnection } from "../db/schema";

type Row = typeof integrationConnection.$inferSelect;

async function loadRows(ownerAddress: Address): Promise<Map<string, Row>> {
  const db = await getDb();
  const rows = await db.select().from(integrationConnection).where(eq(integrationConnection.ownerAddress, ownerAddress));
  return new Map(rows.map((row) => [row.integrationId, row]));
}

export async function listIntegrationViews(ownerAddress: Address): Promise<IntegrationView[]> {
  const rows = await loadRows(ownerAddress);
  const adapters = getAdapters();
  const connected: IntegrationId[] = [];
  const views: IntegrationView[] = [];
  for (const adapter of adapters) {
    const { descriptor } = adapter;
    const row = rows.get(descriptor.id);
    const raw = await adapter.status({ ownerAddress, connected: row?.status === "connected" });
    const connectedAt = row?.connectedAt ? row.connectedAt.toISOString() : undefined;
    const missing = missingRequirements(descriptor.id, connected)[0];
    if (raw.status === "connected" && missing !== undefined) {
      views.push({
        ...descriptor,
        status: "needs_action",
        reason: `${requirementHint(missing)}.`,
        ...(connectedAt ? { connectedAt } : {}),
        ...(raw.detail ? { detail: raw.detail } : {}),
      });
      continue;
    }
    if (raw.status === "connected") {
      connected.push(descriptor.id);
    }
    views.push({
      ...descriptor,
      status: raw.status,
      ...(raw.reason ? { reason: raw.reason } : {}),
      ...(raw.status === "connected" && connectedAt ? { connectedAt } : {}),
      ...(raw.detail ? { detail: raw.detail } : {}),
    });
  }
  return views.map((view) => integrationViewSchema.parse(view));
}

export async function listIntegrations(ownerAddress: Address): Promise<IntegrationsListing> {
  return { integrations: await listIntegrationViews(ownerAddress), comingSoon: [...COMING_SOON] };
}

export async function connectedIntegrationIds(ownerAddress: Address): Promise<IntegrationId[]> {
  const views = await listIntegrationViews(ownerAddress);
  return views.filter((view) => view.status === "connected").map((view) => view.id);
}

function viewOf(views: IntegrationView[], id: IntegrationId): IntegrationView {
  const found = views.find((view) => view.id === id);
  return found ?? { ...INTEGRATION_BY_ID[id], status: "not_connected" };
}

export function parseIntegrationId(value: string): IntegrationId {
  const found = INTEGRATIONS.find((integration) => integration.id === value);
  if (found === undefined) {
    throw new PortError("not_found", "There is no such integration.");
  }
  return found.id;
}

async function writeRow(ownerAddress: Address, id: IntegrationId, status: "connected" | "disconnected"): Promise<void> {
  const db = await getDb();
  const now = new Date();
  await db
    .insert(integrationConnection)
    .values({
      ownerAddress,
      integrationId: id,
      status,
      connectedAt: status === "connected" ? now : null,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [integrationConnection.ownerAddress, integrationConnection.integrationId],
      set: {
        status,
        updatedAt: now,
        ...(status === "connected" ? { connectedAt: now } : {}),
      },
      setWhere:
        status === "connected"
          ? and(eq(integrationConnection.status, "disconnected"))
          : and(eq(integrationConnection.status, "connected")),
    });
}

export async function connectIntegration(ownerAddress: Address, id: IntegrationId): Promise<IntegrationView> {
  const descriptor = INTEGRATION_BY_ID[id];
  if (descriptor.connect.kind !== "wallet") {
    const views = await listIntegrationViews(ownerAddress);
    const connected = views.filter((view) => view.status === "connected").map((view) => view.id);
    const missing = missingRequirements(id, connected)[0];
    if (missing !== undefined) {
      throw new PortError("integration_not_connected", `${requirementHint(missing)}.`, {
        details: { integration: id, missing },
      });
    }
    await writeRow(ownerAddress, id, "connected");
  }
  return viewOf(await listIntegrationViews(ownerAddress), id);
}

export async function disconnectIntegration(ownerAddress: Address, id: IntegrationId): Promise<IntegrationView> {
  const descriptor = INTEGRATION_BY_ID[id];
  if (descriptor.connect.kind === "wallet") {
    throw new PortError("validation_failed", "Disconnect your wallet from the wallet menu.", {
      details: { field: "integration" },
    });
  }
  await writeRow(ownerAddress, id, "disconnected");
  return viewOf(await listIntegrationViews(ownerAddress), id);
}

export async function refreshIntegration(ownerAddress: Address, id: IntegrationId): Promise<IntegrationView> {
  return viewOf(await listIntegrationViews(ownerAddress), id);
}
