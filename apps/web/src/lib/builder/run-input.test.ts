import { describe, expect, it } from "vitest";
import { type ActionGraph, walletInsightGraph } from "@/lib/contracts";
import {
  buildRunInput,
  initialRunValues,
  reconcileRunValues,
  SAMPLE_ADDRESSES,
  triggerInputsOf,
} from "./run-input";

describe("triggerInputsOf", () => {
  it("reads the Wallet Insight trigger input", () => {
    expect(triggerInputsOf(walletInsightGraph())).toEqual([
      { name: "address", type: "address", required: true, description: "Wallet address to inspect" },
    ]);
  });

  it("skips entries that are not valid inputs", () => {
    const graph: ActionGraph = {
      schemaVersion: 1,
      nodes: [
        {
          id: "trigger",
          type: "trigger",
          position: { x: 0, y: 0 },
          config: {
            inputs: [
              { name: "", type: "string", required: true, description: "" },
              { name: "ok", type: "string", required: false, description: "" },
              { name: "ok", type: "string", required: false, description: "" },
              { name: "bad", type: "float", required: false, description: "" },
              "text",
            ],
          },
        },
      ],
      edges: [],
    };
    expect(triggerInputsOf(graph).map((spec) => spec.name)).toEqual(["ok"]);
  });

  it("returns nothing for a graph without a trigger", () => {
    expect(triggerInputsOf({ schemaVersion: 1, nodes: [], edges: [] })).toEqual([]);
  });
});

describe("buildRunInput", () => {
  const specs = triggerInputsOf(walletInsightGraph());

  it("builds the input for a valid address", () => {
    expect(buildRunInput(specs, { address: SAMPLE_ADDRESSES.funded })).toEqual({
      ok: true,
      input: { address: SAMPLE_ADDRESSES.funded },
    });
  });

  it("reports a missing required input and a malformed address", () => {
    expect(buildRunInput(specs, { address: "" })).toEqual({
      ok: false,
      errors: { address: "This input is required." },
    });
    const bad = buildRunInput(specs, { address: "0x123" });
    expect(bad.ok).toBe(false);
  });

  it("coerces numbers and booleans", () => {
    const mixed = [
      { name: "amount", type: "number" as const, required: true, description: "" },
      { name: "flag", type: "boolean" as const, required: false, description: "" },
    ];
    expect(buildRunInput(mixed, { amount: "2.5", flag: true })).toEqual({
      ok: true,
      input: { amount: 2.5, flag: true },
    });
    expect(buildRunInput(mixed, { amount: "abc", flag: false }).ok).toBe(false);
  });
});

describe("run values", () => {
  it("starts empty and keeps only values that still have an input", () => {
    const specs = triggerInputsOf(walletInsightGraph());
    expect(initialRunValues(specs)).toEqual({ address: "" });
    expect(reconcileRunValues(specs, { address: "0xabc", gone: "x" })).toEqual({ address: "0xabc" });
  });

  it("uses addresses that end in the characters the mock keys on", () => {
    expect(SAMPLE_ADDRESSES.funded.endsWith("a1")).toBe(true);
    expect(SAMPLE_ADDRESSES.empty.endsWith("0")).toBe(true);
  });
});
