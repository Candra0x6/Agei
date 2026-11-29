import { describe, expect, it } from "vitest";
import { walletInsightGraph } from "./examples";
import { listTemplateTokens, resolveDeep, resolveTemplate, resolveTemplateValue, type TemplateScope } from "./template";

const scope: TemplateScope = {
  trigger: { address: "0xabc", amount: 5 },
  outputs: { wallet: { balances: { QUSDC: { raw: "10000", formatted: "0.010000" } }, tags: ["a", "b"] } },
  getSecret: (name) => (name === "API_KEY" ? "s3cret" : undefined),
};

describe("resolveTemplate", () => {
  it("fills trigger inputs and node outputs", () => {
    expect(resolveTemplate("Wallet {{trigger.address}} has {{wallet.output.balances.QUSDC.formatted}}", scope)).toEqual({
      ok: true,
      value: "Wallet 0xabc has 0.010000",
    });
  });

  it("reads array indexes and tolerates spaces", () => {
    expect(resolveTemplate("{{ wallet.output.tags.1 }}", scope)).toEqual({ ok: true, value: "b" });
  });

  it("returns the typed value for a single expression", () => {
    expect(resolveTemplateValue("{{trigger.amount}}", scope)).toEqual({ ok: true, value: 5 });
    expect(resolveTemplateValue("{{wallet.output.balances}}", scope)).toMatchObject({ ok: true });
  });

  it("shows secrets as a marker in summaries and the value otherwise", () => {
    expect(resolveTemplate("Bearer {{secret.API_KEY}}", scope, "summary")).toEqual({ ok: true, value: "Bearer «secret:API_KEY»" });
    expect(resolveTemplate("Bearer {{secret.API_KEY}}", scope)).toEqual({ ok: true, value: "Bearer s3cret" });
  });

  it("reports a missing secret with its own code", () => {
    const result = resolveTemplate("{{secret.MISSING}}", scope);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.code).toBe("secret_missing");
  });

  it("reports unresolved references", () => {
    for (const template of ["{{trigger.nope}}", "{{ghost.output.x}}", "{{wallet.output.nope}}", "{{wallet.balances}}", "{{ }}"]) {
      const result = resolveTemplate(template, scope);
      expect(result.ok).toBe(false);
      expect(!result.ok && result.code).toBe("template_unresolved");
    }
  });

  it("resolves nested config deeply", () => {
    const result = resolveDeep({ a: ["{{trigger.address}}"], b: { c: "x" }, d: 1 }, scope);
    expect(result).toEqual({ ok: true, value: { a: ["0xabc"], b: { c: "x" }, d: 1 } });
  });
});

describe("listTemplateTokens", () => {
  it("offers trigger inputs and only upstream outputs", () => {
    const graph = walletInsightGraph();
    const tokens = listTemplateTokens(graph, "check", ["API_KEY"]).map((token) => token.token);
    expect(tokens).toContain("{{trigger.address}}");
    expect(tokens).toContain("{{wallet.output.balances.QUSDC.raw}}");
    expect(tokens).toContain("{{payment.output.amountAtomic}}");
    expect(tokens).toContain("{{secret.API_KEY}}");
    expect(tokens.some((token) => token.startsWith("{{check."))).toBe(false);
    expect(tokens.some((token) => token.startsWith("{{respond_yes."))).toBe(false);
  });

  it("offers nothing from nodes that run later", () => {
    const tokens = listTemplateTokens(walletInsightGraph(), "payment").map((token) => token.token);
    expect(tokens).toEqual(["{{trigger.address}}"]);
  });
});
