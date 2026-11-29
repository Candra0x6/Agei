import { useMutation } from "@tanstack/react-query";
import { usePorts } from "@/lib/hooks/ports-context";

export function useTestConnection() {
  const { mcp } = usePorts();
  return useMutation({
    mutationFn: (args: { url: string; key: string }) => mcp.listTools(args),
  });
}
