import { describe, expect, it } from "vitest";
import type { TemplateToken } from "@/lib/contracts";
import {
  applySuggestion,
  filterTokens,
  findTemplateTrigger,
  insertOpening,
} from "./template-autocomplete";

const TOKENS: TemplateToken[] = [
  { token: "{{trigger.address}}", label: "trigger.address", group: "Trigger input" },
  { token: "{{wallet.output.address}}", label: "wallet.output.address", group: "QIE Wallet" },
  { token: "{{secret.API_KEY}}", label: "secret.API_KEY", group: "Secret" },
];

describe("findTemplateTrigger", () => {
  it("finds an open template before the caret", () => {
    expect(findTemplateTrigger("hello {{trig", 12)).toEqual({ start: 6, query: "trig" });
  });

  it("accepts a space after the opening braces", () => {
    expect(findTemplateTrigger("{{ tri", 6)).toEqual({ start: 0, query: "tri" });
  });

  it("returns null when there is no opening", () => {
    expect(findTemplateTrigger("plain text", 10)).toBeNull();
  });

  it("returns null once the template is closed", () => {
    expect(findTemplateTrigger("{{trigger.address}} x", 21)).toBeNull();
  });

  it("returns null when the fragment holds characters a reference cannot", () => {
    expect(findTemplateTrigger("{{a b", 5)).toBeNull();
  });

  it("uses the last opening before the caret", () => {
    expect(findTemplateTrigger("{{a}} and {{b", 13)).toEqual({ start: 10, query: "b" });
  });
});

describe("filterTokens", () => {
  it("returns everything for an empty query, capped by the limit", () => {
    expect(filterTokens(TOKENS, "", 2)).toHaveLength(2);
  });

  it("matches the label case-insensitively", () => {
    expect(filterTokens(TOKENS, "ADDR").map((token) => token.label)).toEqual([
      "trigger.address",
      "wallet.output.address",
    ]);
  });

  it("returns nothing when no label matches", () => {
    expect(filterTokens(TOKENS, "zzz")).toEqual([]);
  });
});

describe("applySuggestion", () => {
  it("replaces the open fragment and the closing braces after the caret", () => {
    const trigger = { start: 2, query: "tri" };
    expect(applySuggestion("x {{tri}} y", 7, trigger, "{{trigger.address}}")).toEqual({
      value: "x {{trigger.address}} y",
      caret: 21,
    });
  });

  it("works when the braces were never closed", () => {
    const trigger = { start: 0, query: "tri" };
    expect(applySuggestion("{{tri", 5, trigger, "{{trigger.address}}")).toEqual({
      value: "{{trigger.address}}",
      caret: 19,
    });
  });
});

describe("insertOpening", () => {
  it("inserts the braces at the caret", () => {
    expect(insertOpening("ab", 1)).toEqual({ value: "a{{b", caret: 3 });
  });
});
