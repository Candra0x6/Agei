import { create } from "zustand";
import { z } from "zod";

const STORAGE_KEY = "agei.monitor.tags.v1";

const callTagSchema = z.object({ agent: z.string(), retried: z.boolean() });
const callTagsSchema = z.record(z.string(), callTagSchema);

export type CallTag = z.infer<typeof callTagSchema>;
export type CallTags = Record<string, CallTag>;

function readStored(): CallTags {
  if (typeof window === "undefined") {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      return {};
    }
    const parsed = callTagsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

function writeStored(tags: CallTags): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tags));
  } catch {
    return;
  }
}

type CallTagsState = {
  tags: CallTags;
};

export const useCallTags = create<CallTagsState>()(() => ({ tags: {} }));

export function loadCallTags(): void {
  useCallTags.setState({ tags: readStored() });
}

export function addCallTags(entries: CallTags): void {
  const next = { ...useCallTags.getState().tags, ...entries };
  useCallTags.setState({ tags: next });
  writeStored(next);
}

export function replaceCallTags(entries: CallTags): void {
  useCallTags.setState({ tags: entries });
  writeStored(entries);
}
