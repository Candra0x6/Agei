import { z } from "zod";
import { requireSession } from "../auth/session";
import { appBaseUrl, guarded, json, parseWith, readJson } from "../http";
import {
  createAction,
  getAction,
  listActions,
  listVersions,
  patchAction,
  pauseAction,
  publishAction,
  resumeAction,
  saveDraft,
  unpublishAction,
} from "./service";
import { startTestRun, testRunBody } from "./test-run";

const createBody = z.object({ name: z.string(), description: z.string().default("") });
const patchBody = z.object({ name: z.string().optional(), description: z.string().optional() });
const draftBody = z.object({ graph: z.unknown(), baseRevision: z.number().int().nonnegative() });

export const listActionsHandler = guarded(async (request: Request) => {
  const session = await requireSession(request);
  return json(await listActions(session.address));
});

export const createActionHandler = guarded(async (request: Request) => {
  const session = await requireSession(request);
  const body = parseWith(createBody, await readJson(request, 16_000));
  return json(await createAction(session.address, body), 201);
});

export const getActionHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  return json(await getAction(session.address, id));
});

export const patchActionHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  const body = parseWith(patchBody, await readJson(request, 16_000));
  return json(await patchAction(session.address, id, body));
});

export const saveDraftHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  const body = parseWith(draftBody, await readJson(request));
  return json(await saveDraft(session.address, id, body));
});

export const publishActionHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  return json(await publishAction(session.address, id, appBaseUrl(request)));
});

export const pauseActionHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  return json(await pauseAction(session.address, id));
});

export const resumeActionHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  return json(await resumeAction(session.address, id));
});

export const unpublishActionHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  return json(await unpublishAction(session.address, id));
});

export const listVersionsHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  return json(await listVersions(session.address, id, appBaseUrl(request)));
});

export const testActionHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  const body = parseWith(testRunBody, await readJson(request));
  const stream = await startTestRun(session.address, id, body, request.signal);
  return new Response(stream, {
    status: 200,
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
      "x-accel-buffering": "no",
    },
  });
});
