import { handleMcp, mcpMethodNotAllowed } from "@agei/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(request: Request, ctx: { params: Promise<{ ownerKey: string }> }) {
  const { ownerKey } = await ctx.params;
  return handleMcp(request, ownerKey);
}

export async function GET() {
  return mcpMethodNotAllowed();
}

export async function DELETE() {
  return mcpMethodNotAllowed();
}
