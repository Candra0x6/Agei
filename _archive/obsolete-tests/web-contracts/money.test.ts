import { describe, expect, it } from "vitest";
import { isPortError } from "./errors";
import { formatQie, formatQusdc, parseQusdc, shortAddress, tryParseQusdc } from "./money";

describe("QUSDC money helpers", () => {
  it("parses decimal strings into six-decimal atomic units", () => {
    expect(parseQusdc("0.01")).toBe(10_000n);
    expect(parseQusdc("5")).toBe(5_000_000n);
    expect(parseQusdc("0.000001")).toBe(1n);
  });

  it("rejects more than six decimals and non-numbers", () => {
    expect(tryParseQusdc("0.0000001")).toBeNull();
    expect(tryParseQusdc("abc")).toBeNull();
    expect(tryParseQusdc("-1")).toBeNull();
    expect(tryParseQusdc("")).toBeNull();
  });

  it("throws a typed error from parseQusdc", () => {
    try {
      parseQusdc("1.1234567");
      expect.unreachable();
    } catch (error) {
      expect(isPortError(error)).toBe(true);
    }
  });

  it("always formats with six decimals", () => {
    expect(formatQusdc(10_000n)).toBe("0.010000");
    expect(formatQusdc("500000")).toBe("0.500000");
    expect(formatQusdc(0n)).toBe("0.000000");
    expect(formatQusdc(12_345_678n)).toBe("12.345678");
  });

  it("formats native QIE with four decimals", () => {
    expect(formatQie(2_500_000_000_000_000_000n)).toBe("2.5000");
  });

  it("shortens addresses", () => {
    expect(shortAddress("0x7a3b9c1d5e2f4a6b8c0d1e3f5a7b9c2d4e6f8a1b")).toBe("0x7a3b…8a1b");
  });
});
