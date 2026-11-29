import { listIntegrationsHandler } from "@agei/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return listIntegrationsHandler(request);
}
