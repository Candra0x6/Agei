import { z } from "zod";

export type Address = `0x${string}`;
export type Hex = `0x${string}`;
export const ZERO_ADDRESS: Address = "0x0000000000000000000000000000000000000000";
export type JsonSchema = Record<string, unknown>;

const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;

export const addressSchema = z.templateLiteral(["0x", z.string().regex(/^[0-9a-fA-F]{40}$/)]);
export const hexSchema = z.templateLiteral(["0x", z.string().regex(/^([0-9a-fA-F]{2})*$/)]);
export const bytes32Schema = z.templateLiteral(["0x", z.string().regex(/^[0-9a-fA-F]{64}$/)]);
export const caip2Schema = z.templateLiteral(["eip155:", z.number().int()]);
export const atomicSchema = z.string().regex(/^\d+$/);
export const isoSchema = z.string().min(1);
export const jsonSchemaSchema = z.record(z.string(), z.unknown());

export function isAddress(value: unknown): value is Address {
  return typeof value === "string" && ADDRESS_PATTERN.test(value);
}

export function toAddress(value: string): Address {
  if (!ADDRESS_PATTERN.test(value)) {
    throw new TypeError(`Not a 20-byte hex address: ${value}`);
  }
  return value.toLowerCase() as Address;
}

export function sameAddress(left: string | null | undefined, right: string | null | undefined): boolean {
  return typeof left === "string" && typeof right === "string" && left.toLowerCase() === right.toLowerCase();
}
