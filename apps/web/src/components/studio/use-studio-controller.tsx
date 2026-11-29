"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { uniqueActionName } from "@/lib/builder/action-name";
import { graphsEqual } from "@/lib/builder/graph-flow";
import { buildRunInput, sampleRunValues, triggerInputsOf } from "@/lib/builder/run-input";
import { EMPTY_RUN_VISUAL } from "@/lib/builder/trace-model";
import {
  type Action,
  type ActionGraph,
  CHAIN,
  connectedIntegrationIds,
  describeError,
  emptyGraph,
  type ExecutionResult,
  type IntegrationsListing,
  isPortError,
  PortError,
  slugify,
  type StarterAction,
  validateGraph,
} from "@/lib/contracts";
import { usePorts } from "@/lib/hooks";
import { useCreateFromStarter } from "@/lib/queries";
import { queryKeys } from "@/lib/queries/keys";
import { useBuilderStore } from "@/stores/builder";
import { DEFAULT_ACTION_DESCRIPTION, DEFAULT_ACTION_NAME, RUN_DWELL_MS } from "./studio-config";
import { type RunEnv, runDry, summarizeResult } from "./studio-run";
import {
  type NoticeAction,
  type NoticeActionId,
  type PendingIntent,
  useStudioStore,
} from "./studio-store";

export type StudioController = {
  run: () => Promise<void>;
  stop: () => void;
  requestPublish: () => Promise<void>;
  afterConnect: () => void;
  ensureAction: () => Promise<{ id: string; slug: string }>;
  rename: (name: string) => Promise<void>;
  runNoticeAction: (id: NoticeActionId) => void;
  reportError: (error: unknown) => void;
  openAction: (id: string) => Promise<void>;
  startNewAction: () => Promise<void>;
  startFromStarter: (starter: StarterAction) => Promise<void>;
  hasLocalWork: () => boolean;
};

const ControllerContext = createContext<StudioController | null>(null);

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function noticeActionsFor(error: unknown): NoticeAction[] {
  if (!isPortError(error)) {
    return [{ id: "retry", label: "Retry" }];
  }
  switch (error.code) {
    case "wrong_network":
      return [{ id: "switch_network", label: "Switch network" }];
    case "wallet_missing":
    case "unauthorized":
      return [{ id: "connect", label: "Connect" }];
    case "integration_not_connected":
      return [{ id: "open_connections", label: "Open Connections" }];
    default:
      return describeError(error).retryable ? [{ id: "retry", label: "Retry" }] : [];
  }
}

export function StudioControllerProvider({ children }: { children: ReactNode }) {
  const { api, wallet } = usePorts();
  const queryClient = useQueryClient();
  const { mutateAsync: createStarterAction } = useCreateFromStarter();

  const abortRef = useRef<AbortController | null>(null);
  const ownerRef = useRef<string | null>(null);
  const revisionRef = useRef<number>(0);
  const slugRef = useRef<string | null>(null);
  const descriptionRef = useRef<string | null>(null);
  const savedGraphRef = useRef<ActionGraph | null>(null);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      useStudioStore.getState().setRunPanel({ kind: "idle" });
      useBuilderStore.getState().setRunVisual(EMPTY_RUN_VISUAL);
    },
    [],
  );

  const currentOwner = useCallback((): string | null => {
    const session = queryClient.getQueryData<{ address: string } | null>(queryKeys.session);
    return session?.address ?? null;
  }, [queryClient]);

  const reportError = useCallback((error: unknown) => {
    const described = describeError(error);
    useStudioStore.getState().showNotice({
      tone: "error",
      title: described.title,
      detail: described.message,
      actions: noticeActionsFor(error),
    });
  }, []);

  const connectedIntegrations = useCallback(() => {
    const listing = queryClient.getQueryData<IntegrationsListing>(queryKeys.integrations);
    return listing === undefined ? undefined : connectedIntegrationIds(listing.integrations);
  }, [queryClient]);

  const guard = useCallback(
    (intent: PendingIntent): boolean => {
      const studio = useStudioStore.getState();
      const builder = useBuilderStore.getState();
      const connected = connectedIntegrations();
      const result = validateGraph(
        builder.graph,
        connected === undefined ? {} : { connectedIntegrations: connected },
      );
      if (!result.ok) {
        const first = result.problems[0];
        const withNode = result.problems.find((problem) => problem.nodeId !== undefined);
        if (withNode?.nodeId !== undefined) {
          builder.selectNode(withNode.nodeId);
        }
        const needsConnection = result.problems.some((problem) => problem.code === "integration_not_connected");
        studio.showNotice({
          tone: "error",
          title: result.problems.length === 1 ? "Fix one thing first" : `Fix ${result.problems.length} things first`,
          detail: first?.message,
          actions: needsConnection ? [{ id: "open_connections", label: "Open Connections" }] : [],
        });
        return false;
      }
      if (currentOwner() === null) {
        studio.openConnect(intent);
        return false;
      }
      const state = wallet.getState();
      if (state.status !== "connected") {
        studio.openConnect(intent);
        return false;
      }
      if (state.chainId !== CHAIN.id) {
        studio.showNotice({
          tone: "error",
          title: "Wrong network",
          detail: `Switch your wallet to ${CHAIN.name} ${CHAIN.id}.`,
          actions: [{ id: "switch_network", label: "Switch network" }],
        });
        return false;
      }
      return true;
    },
    [connectedIntegrations, currentOwner, wallet],
  );

  const saveDraft = useCallback(
    async (id: string, graph: ActionGraph): Promise<number> => {
      try {
        const saved = await api.actions.saveDraft(id, { graph, baseRevision: revisionRef.current });
        return saved.revision;
      } catch (error) {
        if (isPortError(error) && error.status === 409) {
          const fresh = await api.actions.get(id);
          const saved = await api.actions.saveDraft(id, { graph, baseRevision: fresh.revision });
          return saved.revision;
        }
        throw error;
      }
    },
    [api],
  );

  const ensureAction = useCallback(async (): Promise<{ id: string; slug: string }> => {
    const owner = currentOwner();
    if (owner === null) {
      throw new PortError("unauthorized", "Connect your wallet first.", { details: { reason: "signed_out" } });
    }
    const studio = useStudioStore.getState();
    if (ownerRef.current !== owner) {
      ownerRef.current = owner;
      slugRef.current = null;
      savedGraphRef.current = null;
      revisionRef.current = 0;
      studio.setActionId(null);
    }
    const graph = useBuilderStore.getState().graph;
    let id = useStudioStore.getState().actionId;
    if (id === null) {
      const requested = useStudioStore.getState().name;
      const existing = await api.actions.list();
      const name = uniqueActionName(requested, new Set(existing.map((action) => action.slug)));
      const action = await api.actions.create({
        name,
        description: descriptionRef.current ?? DEFAULT_ACTION_DESCRIPTION,
      });
      id = action.id;
      slugRef.current = action.slug;
      revisionRef.current = action.revision;
      studio.setActionId(id);
      if (name !== requested) {
        studio.setName(name);
      }
    }
    if (savedGraphRef.current === null || !graphsEqual(savedGraphRef.current, graph)) {
      revisionRef.current = await saveDraft(id, graph);
      savedGraphRef.current = graph;
      void queryClient.invalidateQueries({ queryKey: queryKeys.actions });
    }
    return { id, slug: slugRef.current ?? slugify(useStudioStore.getState().name) };
  }, [api, currentOwner, queryClient, saveDraft]);

  const resetWorkspace = useCallback(() => {
    abortRef.current?.abort();
    ownerRef.current = currentOwner();
    slugRef.current = null;
    descriptionRef.current = null;
    savedGraphRef.current = null;
    revisionRef.current = 0;
    const studio = useStudioStore.getState();
    studio.setActionId(null);
    studio.setName(DEFAULT_ACTION_NAME);
    studio.setRunPanel({ kind: "idle" });
    studio.dismissNotice();
    studio.setServerProblems({});
  }, [currentOwner]);

  const applyAction = useCallback(
    (action: Action, owner: string) => {
      resetWorkspace();
      ownerRef.current = owner;
      slugRef.current = action.slug;
      descriptionRef.current = action.description;
      revisionRef.current = action.revision;
      savedGraphRef.current = action.draftGraph;
      const studio = useStudioStore.getState();
      studio.setActionId(action.id);
      studio.setName(action.name);
      useBuilderStore.getState().load({
        actionId: action.id,
        graph: action.draftGraph,
        revision: action.revision,
      });
    },
    [resetWorkspace],
  );

  const hasLocalWork = useCallback((): boolean => {
    const graph = useBuilderStore.getState().graph;
    if (graph.nodes.length === 0) {
      return false;
    }
    return savedGraphRef.current === null || !graphsEqual(savedGraphRef.current, graph);
  }, []);

  const saveBeforeLeaving = useCallback(async (): Promise<boolean> => {
    if (currentOwner() === null || !hasLocalWork()) {
      return true;
    }
    try {
      await ensureAction();
      return true;
    } catch (error) {
      reportError(error);
      return false;
    }
  }, [currentOwner, ensureAction, hasLocalWork, reportError]);

  const openAction = useCallback(
    async (id: string): Promise<void> => {
      const owner = currentOwner();
      if (owner === null) {
        useStudioStore.getState().openConnect(null);
        return;
      }
      if (useStudioStore.getState().actionId === id) {
        return;
      }
      if (!(await saveBeforeLeaving())) {
        return;
      }
      try {
        const action = await api.actions.get(id);
        applyAction(action, owner);
        useBuilderStore.getState().requestFit();
      } catch (error) {
        reportError(error);
      }
    },
    [api, applyAction, currentOwner, reportError, saveBeforeLeaving],
  );

  const startNewAction = useCallback(async (): Promise<void> => {
    if (!(await saveBeforeLeaving())) {
      return;
    }
    resetWorkspace();
    useBuilderStore.getState().load({ actionId: null, graph: emptyGraph(), revision: 0 });
  }, [resetWorkspace, saveBeforeLeaving]);

  const startFromStarter = useCallback(
    async (starter: StarterAction): Promise<void> => {
      const owner = currentOwner();
      if (owner === null) {
        resetWorkspace();
        descriptionRef.current = starter.description;
        useStudioStore.getState().setName(starter.name);
        useBuilderStore.getState().load({ actionId: null, graph: starter.graph(), revision: 0 });
        return;
      }
      if (!(await saveBeforeLeaving())) {
        return;
      }
      try {
        const action = await createStarterAction(starter);
        applyAction(action, owner);
      } catch (error) {
        reportError(error);
      }
    },
    [applyAction, createStarterAction, currentOwner, reportError, resetWorkspace, saveBeforeLeaving],
  );

  const rename = useCallback(
    async (name: string): Promise<void> => {
      const studio = useStudioStore.getState();
      studio.setName(name);
      const id = studio.actionId;
      if (id === null || currentOwner() === null) {
        return;
      }
      try {
        await api.actions.patch(id, { name });
        void queryClient.invalidateQueries({ queryKey: queryKeys.actions });
      } catch (error) {
        reportError(error);
      }
    },
    [api, currentOwner, queryClient, reportError],
  );

  const finishRun = useCallback(
    (result: ExecutionResult) => {
      const studio = useStudioStore.getState();
      const summary = summarizeResult(result);
      if (result.status === "succeeded") {
        studio.setRunPanel({ kind: "done", summary });
        return;
      }
      if (summary.lines.length > 0) {
        studio.setRunPanel({ kind: "done", summary });
        return;
      }
      studio.setRunPanel({ kind: "idle" });
      reportError(
        new PortError(result.error?.code ?? "internal_error", result.error?.message ?? "The run did not finish."),
      );
    },
    [reportError],
  );

  const run = useCallback(async (): Promise<void> => {
    const studio = useStudioStore.getState();
    const builder = useBuilderStore.getState();
    if (studio.runPanel.kind === "running") {
      return;
    }
    studio.dismissNotice();
    if (!guard("run")) {
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    builder.setRunVisual(EMPTY_RUN_VISUAL);
    studio.setRunPanel({ kind: "running", label: "Saving" });
    try {
      const { id } = await ensureAction();
      controller.signal.throwIfAborted();
      const graph = useBuilderStore.getState().graph;
      const specs = triggerInputsOf(graph);
      const built = buildRunInput(specs, sampleRunValues(specs, currentOwner()));
      if (!built.ok) {
        studio.setRunPanel({ kind: "idle" });
        studio.showNotice({
          tone: "error",
          title: "Trigger input is not valid",
          detail: Object.values(built.errors)[0],
        });
        return;
      }
      const env: RunEnv = {
        api,
        actionId: id,
        graph,
        signal: controller.signal,
        dwellMs: prefersReducedMotion() ? 0 : RUN_DWELL_MS,
        onVisual: (visual) => useBuilderStore.getState().setRunVisual(visual),
        onStage: (label) => useStudioStore.getState().setRunPanel({ kind: "running", label }),
      };
      finishRun(await runDry(env, built.input));
    } catch (error) {
      useStudioStore.getState().setRunPanel({ kind: "idle" });
      useBuilderStore.getState().setRunVisual(EMPTY_RUN_VISUAL);
      if (!controller.signal.aborted) {
        reportError(error);
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  }, [api, currentOwner, ensureAction, finishRun, guard, reportError]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    useStudioStore.getState().setRunPanel({ kind: "idle" });
    useBuilderStore.getState().setRunVisual(EMPTY_RUN_VISUAL);
  }, []);

  const requestPublish = useCallback(async (): Promise<void> => {
    const studio = useStudioStore.getState();
    studio.dismissNotice();
    if (!guard("publish")) {
      return;
    }
    studio.setServerProblems({});
    studio.setPublishOpen(true);
  }, [guard]);

  const afterConnect = useCallback(() => {
    const intent = useStudioStore.getState().takePendingIntent();
    if (intent === "run") {
      void run();
    } else if (intent === "publish") {
      void requestPublish();
    }
  }, [requestPublish, run]);

  const runNoticeAction = useCallback(
    (id: NoticeActionId) => {
      const studio = useStudioStore.getState();
      switch (id) {
        case "switch_network":
          wallet
            .switchChain()
            .then(() => studio.dismissNotice())
            .catch((error: unknown) => reportError(error));
          return;
        case "retry":
          void run();
          return;
        case "connect":
          studio.openConnect("run");
          return;
        case "open_connections":
          studio.requestConnections();
          return;
      }
    },
    [reportError, run, wallet],
  );

  const value = useMemo<StudioController>(
    () => ({
      run,
      stop,
      requestPublish,
      afterConnect,
      ensureAction,
      rename,
      runNoticeAction,
      reportError,
      openAction,
      startNewAction,
      startFromStarter,
      hasLocalWork,
    }),
    [
      run,
      stop,
      requestPublish,
      afterConnect,
      ensureAction,
      rename,
      runNoticeAction,
      reportError,
      openAction,
      startNewAction,
      startFromStarter,
      hasLocalWork,
    ],
  );

  return <ControllerContext.Provider value={value}>{children}</ControllerContext.Provider>;
}

export function useStudioController(): StudioController {
  const value = useContext(ControllerContext);
  if (value === null) {
    throw new Error("useStudioController must be used inside <StudioControllerProvider>.");
  }
  return value;
}
