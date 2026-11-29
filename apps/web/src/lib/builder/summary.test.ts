import { describe, expect, it } from "vitest";
import { clip, indicatorFor, labelFor, summarize } from "./summary";

describe("labelFor", () => {
  it("prefers a trimmed custom title", () => {
    expect(labelFor("qie_wallet", { title: "  Balances  " })).toBe("Balances");
    expect(labelFor("qie_wallet", {})).toBe("QIE Wallet");
  });
});

describe("summarize", () => {
  it("describes the payment node with a six-decimal amount", () => {
    expect(summarize("x402_payment", { amount: "0.01", token: "QUSDC", payTo: "owner" })).toBe(
      "0.010000 QUSDC to owner",
    );
  });

  it("describes a condition and an exists check", () => {
    expect(summarize("condition", { left: "{{a.output.x}}", operator: "gt", right: "0" })).toBe(
      "{{a.output.x}} > 0",
    );
    expect(summarize("condition", { left: "{{a.output.x}}", operator: "exists" })).toBe(
      "{{a.output.x}} exists",
    );
  });

  it("lists trigger inputs and respond fields", () => {
    expect(summarize("trigger", { inputs: [{ name: "address" }, { name: "limit" }] })).toBe(
      "inputs: address, limit",
    );
    expect(summarize("trigger", { inputs: [] })).toBe("no inputs yet");
    expect(summarize("respond", { fields: [{ name: "verdict", value: "" }] })).toBe("returns: verdict");
  });

  it("strips the protocol from a request URL", () => {
    expect(summarize("api_request", { method: "GET", url: "https://api.example.com/v1" })).toBe(
      "GET api.example.com/v1",
    );
  });
});

describe("indicatorFor", () => {
  it("flags payment, permission and quote nodes only", () => {
    expect(indicatorFor("x402_payment", { amount: "0.01" })).toEqual({
      kind: "payment",
      label: "charges 0.010000 QUSDC",
    });
    expect(indicatorFor("qusdc_transfer", {})?.kind).toBe("permission");
    expect(indicatorFor("qiedex_quote", {})?.kind).toBe("quote");
    expect(indicatorFor("respond", {})).toBeNull();
  });
});

describe("clip", () => {
  it("shortens long text with an ellipsis", () => {
    expect(clip("abcdefghij", 5)).toBe("abcd…");
    expect(clip("abc", 5)).toBe("abc");
  });
});
