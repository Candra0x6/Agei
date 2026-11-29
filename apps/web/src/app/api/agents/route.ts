import { listAgentsHandler, createAgentHandler } from "@agei/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return listAgentsHandler(request);
}

export async function POST(request: Request) {
  return createAgentHandler(request);
}
