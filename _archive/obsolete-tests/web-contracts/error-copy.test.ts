import { describe, expect, it } from "vitest";
import { describeError, ERROR_COPY } from "./error-copy";
import { ERROR_CODES, errorStatus, PortError, TRANSPORT_ERROR_CODES, WALLET_ERROR_CODES } from "./errors";

describe("error copy", () => {
  it("has plain-English copy for every code", () => {
    const codes = [...ERROR_CODES, ...WALLET_ERROR_CODES, ...TRANSPORT_ERROR_CODES];
    for (const code of codes) {
      const copy = ERROR_COPY[code];
      expect(copy.title.length).toBeGreaterThan(3);
      expect(copy.message.length).toBeGreaterThan(10);
      expect(copy.message).not.toMatch(/stack|exception|undefined/i);
    }
  });

  it("tells the user nothing was charged or moved for payment failures", () => {
    for (const code of ["over_limit_period", "policy_revoked", "no_allowance", "insufficient_balance"] as const) {
      const copy = ERROR_COPY[code];
      expect(`${copy.message} ${copy.hint ?? ""}`).toMatch(/nothing was (charged|moved)/i);
    }
  });

  it("maps status codes from the contract", () => {
    expect(errorStatus("unauthorized")).toBe(401);
    expect(errorStatus("over_limit_period")).toBe(402);
    expect(errorStatus("graph_invalid")).toBe(422);
    expect(errorStatus("settlement_failed")).toBe(502);
  });

  it("uses the error details to pick expired and revoked key copy", () => {
    const expired = describeError(new PortError("unauthorized", "Key expired", { details: { reason: "expired" } }));
    const revoked = describeError(new PortError("unauthorized", "Key revoked", { details: { reason: "revoked" } }));
    expect(expired.title).toMatch(/expired/i);
    expect(revoked.title).toMatch(/revoked/i);
    expect(expired.code).toBe("unauthorized");
  });

  it("falls back to a generic message for unknown errors", () => {
    const described = describeError("boom");
    expect(described.code).toBe("unknown");
    expect(described.message).not.toContain("boom");
  });
});
