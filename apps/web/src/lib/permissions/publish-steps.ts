export const PUBLISH_STEP_IDS = ["completeness", "permissions", "test", "publish", "endpoint", "share"] as const;

export type PublishStepId = (typeof PUBLISH_STEP_IDS)[number];

export type PublishStepState = "todo" | "current" | "done" | "blocked";

export type PublishProgress = {
  graphValid: boolean;
  priceReviewed: boolean;
  testPassed: boolean;
  published: boolean;
  endpointSeen: boolean;
};

export function computeStepStates(progress: PublishProgress): Record<PublishStepId, PublishStepState> {
  const done: Record<PublishStepId, boolean> = {
    completeness: progress.graphValid,
    permissions: progress.priceReviewed,
    test: progress.testPassed,
    publish: progress.published,
    endpoint: progress.endpointSeen,
    share: false,
  };
  const states = {} as Record<PublishStepId, PublishStepState>;
  let currentAssigned = false;
  for (const id of PUBLISH_STEP_IDS) {
    if (done[id]) {
      states[id] = "done";
    } else if (!currentAssigned) {
      states[id] = "current";
      currentAssigned = true;
    } else {
      states[id] = "todo";
    }
  }
  if (!progress.graphValid) {
    for (const id of PUBLISH_STEP_IDS) {
      if (id !== "completeness" && !(progress.published && (id === "endpoint" || id === "share"))) {
        states[id] = "blocked";
      }
    }
  }
  return states;
}

export function firstOpenStep(states: Record<PublishStepId, PublishStepState>): PublishStepId {
  return PUBLISH_STEP_IDS.find((id) => states[id] === "current") ?? "share";
}
