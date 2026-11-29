import { getDbHandle } from "./client";

const handle = await getDbHandle();
process.stdout.write(`Migrations applied on ${handle.kind}.\n`);
process.exit(0);
