import { describe, expect, it } from "vitest";
import { isPortError } from "./errors";
import { decodeHeader, encodeHeader, type PaymentRequired, paymentRequiredSchema } from "./x402";

const required: PaymentRequired = {
  x402Version: 2,
  error: "Payment required: café — €0.01",
  resource: { url: "https://agei.mock.qie/api/a/0x1/wallet-insight", description: "Wallet Insight", mimeType: "application/json" },
  accepts: [
    {
      scheme: "exact",
      network: "eip155:1990",
      asset: "0x3f43da82ec9a4f5285f10faf1f26eca7319e5da5",
      amount: "10000",
      payTo: "0x7a3b9c1d5e2f4a6b8c0d1e3f5a7b9c2d4e6f8a1b",
      maxTimeoutSeconds: 120,
      extra: {
        assetTransferMethod: "qie-gate",
        gate: "0x6a1e0c4b8d2f5a7391c4e6b8d0f2a4c6e8b0d2f4",
        name: "AgeiGate",
        version: "1",
        resourceId: `0x${"ab".repeat(32)}`,
      },
    },
  ],
};

describe("x402 header codec", () => {
  it("round-trips a PaymentRequired envelope including non-ASCII text", () => {
    const header = encodeHeader(required);
    expect(header).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(decodeHeader(header, paymentRequiredSchema)).toEqual(required);
  });

  it("rejects text that is not Base64 JSON", () => {
    try {
      decodeHeader("%%%", paymentRequiredSchema);
      expect.unreachable();
    } catch (error) {
      expect(isPortError(error) && error.code).toBe("validation_failed");
    }
  });

  it("rejects JSON that does not match the schema", () => {
    try {
      decodeHeader(encodeHeader({ x402Version: 1 }), paymentRequiredSchema);
      expect.unreachable();
    } catch (error) {
      expect(isPortError(error) && error.code).toBe("validation_failed");
    }
  });
});
