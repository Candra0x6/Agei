import { listActionsHandler, createActionHandler } from "@agei/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return listActionsHandler(request);
}

export async function POST(request: Request) {
  return createActionHandler(request);
}
