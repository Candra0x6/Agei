import { handleRest } from "@agei/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(request: Request, ctx: { params: Promise<{ ownerKey: string; actionSlug: string }> }) {
  const { ownerKey, actionSlug } = await ctx.params;
  return handleRest(request, ownerKey, actionSlug);
}
