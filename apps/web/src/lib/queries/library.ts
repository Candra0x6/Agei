import { useMutation, useQueryClient } from "@tanstack/react-query";
import { slugify, type StarterAction } from "@/lib/contracts";
import { usePorts } from "@/lib/hooks/ports-context";
import { queryKeys } from "./keys";

export function useCreateFromStarter() {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (starter: StarterAction) => {
      const existing = await api.actions.list();
      const taken = new Set(existing.map((action) => action.slug));
      let name = starter.name;
      let counter = 2;
      while (taken.has(slugify(name))) {
        name = `${starter.name} ${counter}`;
        counter += 1;
      }
      const created = await api.actions.create({ name, description: starter.description });
      const saved = await api.actions.saveDraft(created.id, { graph: starter.graph(), baseRevision: created.revision });
      return { ...created, draftGraph: starter.graph(), revision: saved.revision };
    },
    onSuccess: (action) => {
      queryClient.setQueryData(queryKeys.action(action.id), action);
      void queryClient.invalidateQueries({ queryKey: queryKeys.actions });
    },
  });
}
