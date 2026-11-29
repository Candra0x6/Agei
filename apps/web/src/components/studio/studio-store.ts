import { create } from "zustand";
import type { DryRunLine } from "@/lib/builder/trace-model";
import type { NodeRun } from "@/lib/contracts";
import { DEFAULT_ACTION_NAME } from "./studio-config";

export type NoticeTone = "error" | "warning" | "info";
export type NoticeActionId = "switch_network" | "retry" | "connect" | "open_connections";
export type NoticeAction = { id: NoticeActionId; label: string };

export type Notice = {
  key: number;
  tone: NoticeTone;
  title: string;
  detail?: string;
  actions: readonly NoticeAction[];
};

export type NoticeInput = Omit<Notice, "key" | "actions"> & { actions?: readonly NoticeAction[] };

export type RunSummary = {
  status: "succeeded" | "failed";
  latencyMs: number;
  output: unknown;
  trace: readonly NodeRun[];
  lines: readonly DryRunLine[];
  failure: string | null;
};

export type RunPanel =
  | { kind: "idle" }
  | { kind: "running"; label: string }
  | { kind: "done"; summary: RunSummary };

export type PendingIntent = "run" | "publish";

type StudioState = {
  name: string;
  actionId: string | null;
  notice: Notice | null;
  serverProblems: Record<string, string>;
  runPanel: RunPanel;
  publishOpen: boolean;
  connectOpen: boolean;
  pendingIntent: PendingIntent | null;
  connectionsFocus: number;
  setName: (name: string) => void;
  setActionId: (actionId: string | null) => void;
  showNotice: (input: NoticeInput) => void;
  dismissNotice: () => void;
  setServerProblems: (problems: Record<string, string>) => void;
  setRunPanel: (panel: RunPanel) => void;
  setPublishOpen: (open: boolean) => void;
  openConnect: (intent: PendingIntent | null) => void;
  closeConnect: () => void;
  takePendingIntent: () => PendingIntent | null;
  requestConnections: () => void;
};

let noticeCounter = 0;

export const useStudioStore = create<StudioState>()((set, get) => ({
  name: DEFAULT_ACTION_NAME,
  actionId: null,
  notice: null,
  serverProblems: {},
  runPanel: { kind: "idle" },
  publishOpen: false,
  connectOpen: false,
  pendingIntent: null,
  connectionsFocus: 0,

  setName: (name) => set({ name }),
  setActionId: (actionId) => set({ actionId }),
  showNotice: (input) => {
    noticeCounter += 1;
    set({ notice: { key: noticeCounter, actions: [], ...input } });
  },
  dismissNotice: () => set({ notice: null }),
  setServerProblems: (serverProblems) => set({ serverProblems }),
  setRunPanel: (runPanel) => set({ runPanel }),
  setPublishOpen: (publishOpen) => set({ publishOpen }),
  openConnect: (pendingIntent) => set({ connectOpen: true, pendingIntent }),
  closeConnect: () => set({ connectOpen: false }),
  takePendingIntent: () => {
    const intent = get().pendingIntent;
    set({ pendingIntent: null });
    return intent;
  },
  requestConnections: () => set({ connectionsFocus: get().connectionsFocus + 1 }),
}));
