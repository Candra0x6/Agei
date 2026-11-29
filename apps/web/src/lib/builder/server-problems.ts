import { z } from "zod";
import { detailsRecord, type PortError } from "@/lib/contracts";

const serverProblemsSchema = z.object({
  problems: z.array(
    z.object({
      nodeId: z.string().optional(),
      code: z.string(),
      message: z.string(),
    }),
  ),
});

export type ServerProblem = z.infer<typeof serverProblemsSchema>["problems"][number];

export function serverProblemsOf(error: PortError): ServerProblem[] {
  const parsed = serverProblemsSchema.safeParse(detailsRecord(error));
  return parsed.success ? parsed.data.problems : [];
}
