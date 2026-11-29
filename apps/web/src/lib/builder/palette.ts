import {
  type ComponentDescriptor,
  INTEGRATION_BY_ID,
  INTEGRATION_IDS,
  type IntegrationId,
  isUnlocked,
  type NodeType,
} from "@/lib/contracts";

export type PaletteGroupId = "core" | IntegrationId;

export type PaletteGroup = {
  id: PaletteGroupId;
  name: string;
  integration: IntegrationId | null;
  components: ComponentDescriptor[];
};

const CORE_ORDER: readonly NodeType[] = ["trigger", "condition", "respond"];

export function groupComponents(components: readonly ComponentDescriptor[]): PaletteGroup[] {
  const usable = new Map(
    components
      .filter((component) => component.available && isUnlocked(component))
      .map((component) => [component.type, component] as const),
  );
  const pick = (types: readonly NodeType[]): ComponentDescriptor[] =>
    types.flatMap((type) => {
      const found = usable.get(type);
      return found === undefined ? [] : [found];
    });
  const groups: PaletteGroup[] = [
    { id: "core", name: "Core", integration: null, components: pick(CORE_ORDER) },
    ...INTEGRATION_IDS.map(
      (id): PaletteGroup => ({
        id,
        name: INTEGRATION_BY_ID[id].name,
        integration: id,
        components: pick(INTEGRATION_BY_ID[id].nodes),
      }),
    ),
  ];
  return groups.filter((group) => group.components.length > 0);
}
