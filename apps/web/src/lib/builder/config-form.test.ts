import { describe, expect, it } from "vitest";
import { componentFor } from "@/lib/contracts";
import {
  issueForRow,
  issuesForField,
  messageFor,
  numberFromText,
  optionLabel,
  recordToRows,
  rowsToRecord,
  schemaProperty,
  withValue,
} from "./config-form";

describe("schemaProperty", () => {
  const api = componentFor("api_request").configSchema;

  it("reads enums, strings, numbers and records from the generated schema", () => {
    expect(schemaProperty(api, "method")).toMatchObject({ kind: "enum", options: ["GET", "POST"] });
    expect(schemaProperty(api, "url")).toMatchObject({ kind: "string", required: true });
    expect(schemaProperty(api, "timeoutMs")).toMatchObject({ kind: "number", required: false });
    expect(schemaProperty(api, "headers").kind).toBe("record");
  });

  it("reads an array of enum options", () => {
    const wallet = componentFor("qie_wallet").configSchema;
    expect(schemaProperty(wallet, "tokens")).toMatchObject({
      kind: "enum-array",
      options: ["QIE", "QUSDC", "WQIE"],
    });
  });

  it("falls back to unknown for a missing key", () => {
    expect(schemaProperty(api, "nope").kind).toBe("unknown");
  });
});

describe("messages and issues", () => {
  it("joins custom messages to the label and prefixes default ones", () => {
    expect(messageFor("Address", "is required")).toBe("Address is required");
    expect(messageFor("Address", "Invalid input: expected string")).toBe(
      "Address: Invalid input: expected string",
    );
  });

  it("finds the issues of one field and one row column", () => {
    const issues = [
      { path: "inputs.1.name", message: "is used twice" },
      { path: "fields", message: "needs at least one field" },
    ];
    expect(issuesForField(issues, "inputs")).toHaveLength(1);
    expect(issueForRow(issues, "inputs", 1, "name")).toBe("is used twice");
    expect(issueForRow(issues, "inputs", 0, "name")).toBeUndefined();
  });

  it("labels operators and passes other options through", () => {
    expect(optionLabel("operator", "gte")).toBe("is greater than or equal to");
    expect(optionLabel("method", "GET")).toBe("GET");
  });
});

describe("value helpers", () => {
  it("turns numeric text into numbers and keeps junk as text", () => {
    expect(numberFromText("42")).toBe(42);
    expect(numberFromText(" ")).toBeUndefined();
    expect(numberFromText("4x")).toBe("4x");
  });

  it("sets and removes a config key", () => {
    expect(withValue({ a: 1 }, "b", 2)).toEqual({ a: 1, b: 2 });
    expect(withValue({ a: 1, b: 2 }, "b", undefined)).toEqual({ a: 1 });
  });

  it("round-trips a record through rows and skips empty or repeated keys", () => {
    const rows = recordToRows({ Authorization: "Bearer {{secret.KEY}}", Accept: "json" });
    expect(rows.map((row) => row.key)).toEqual(["Authorization", "Accept"]);
    expect(rowsToRecord(rows)).toEqual({ Authorization: "Bearer {{secret.KEY}}", Accept: "json" });
    expect(
      rowsToRecord([
        { id: 1, key: "a", value: "1" },
        { id: 2, key: "", value: "x" },
        { id: 3, key: "a", value: "2" },
      ]),
    ).toEqual({ a: "1" });
  });
});
