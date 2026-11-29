import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(here, "../../../contracts/abi/AgeiGate.json");
const target = resolve(here, "../src/abi.generated.ts");

const parsed: unknown = JSON.parse(readFileSync(source, "utf8"));
if (!Array.isArray(parsed) || parsed.length === 0) {
  throw new Error(`${source} is not a non-empty ABI array`);
}

const body = JSON.stringify(parsed, null, 2);
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, `export const GATE_ABI = ${body} as const;\n`);
process.stdout.write(`wrote ${parsed.length} ABI entries to ${target}\n`);
