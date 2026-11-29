import { type ConditionOperator, isAddress } from "@agei/shared";

function compare(left: string, right: string): number {
  const a = left.trim();
  const b = right.trim();
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) {
    const x = BigInt(a);
    const y = BigInt(b);
    return x === y ? 0 : x > y ? 1 : -1;
  }
  const leftNumber = Number(a);
  const rightNumber = Number(b);
  if (a !== "" && b !== "" && Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) {
    return leftNumber === rightNumber ? 0 : leftNumber > rightNumber ? 1 : -1;
  }
  if (isAddress(a) && isAddress(b)) {
    const x = a.toLowerCase();
    const y = b.toLowerCase();
    return x === y ? 0 : x > y ? 1 : -1;
  }
  return left === right ? 0 : left > right ? 1 : -1;
}

export function evaluateCondition(
  operator: ConditionOperator,
  left: string | undefined,
  right: string | undefined,
): boolean {
  if (operator === "exists") {
    return left !== undefined && left.trim() !== "" && left !== "null" && left !== "undefined";
  }
  const a = left ?? "";
  const b = right ?? "";
  switch (operator) {
    case "eq":
      return compare(a, b) === 0;
    case "neq":
      return compare(a, b) !== 0;
    case "gt":
      return compare(a, b) > 0;
    case "gte":
      return compare(a, b) >= 0;
    case "lt":
      return compare(a, b) < 0;
    case "lte":
      return compare(a, b) <= 0;
    case "contains":
      return a.includes(b);
  }
}
