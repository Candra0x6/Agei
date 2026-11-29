"use client";

import { ChevronsLeft, ChevronsRight } from "lucide-react";
import { type CSSProperties, type DragEvent, useEffect, useMemo, useState } from "react";
import { IntegrationIcon } from "@/components/shared/integration-icon";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { canAddNode } from "@/lib/builder/graph-ops";
import { groupComponents, type PaletteGroup } from "@/lib/builder/palette";
import { type ComponentDescriptor, COMPONENTS, withLocks } from "@/lib/contracts";
import { useComponents } from "@/lib/queries";
import { cn } from "@/lib/utils/cn";
import { useMediaQuery, useReducedMotion } from "@/lib/utils/use-media-query";
import { useBuilderStore } from "@/stores/builder";
import { ConnectionsCard, ConnectionsRail } from "./connections-panel";
import { NODE_ICONS } from "./node-icons";
import { CONNECTIONS_ANCHOR_ID, PALETTE_MIME, SIDEBAR_EXPANDED_WIDTH } from "./studio-config";
import { useStudioStore } from "./studio-store";

const RAIL_BREAKPOINT = "(max-width: 1099px)";

const SIGNED_OUT_COMPONENTS: readonly ComponentDescriptor[] = withLocks(COMPONENTS, []);

function usePaletteGroups(): PaletteGroup[] {
  const components = useComponents();
  const source = components.data;
  return useMemo(() => groupComponents(source ?? SIGNED_OUT_COMPONENTS), [source]);
}

function usePaletteItem(component: ComponentDescriptor) {
  const graph = useBuilderStore((state) => state.graph);
  const addNode = useBuilderStore((state) => state.addNode);
  const requestFit = useBuilderStore((state) => state.requestFit);
  const check = canAddNode(graph, component.type);

  return {
    blocked: !check.ok,
    tooltip: check.ok ? `${component.description} Click or drag to add.` : check.reason,
    reason: check.ok ? null : check.reason,
    draggable: check.ok,
    onDragStart: (event: DragEvent<HTMLButtonElement>) => {
      event.dataTransfer.setData(PALETTE_MIME, component.type);
      event.dataTransfer.effectAllowed = "copy";
    },
    onClick: () => {
      const result = addNode(component.type);
      if (result.ok) {
        requestFit();
      }
    },
  };
}

function stagger(index: number): CSSProperties {
  return { "--i": index } as CSSProperties;
}

function PaletteCard({ component, index }: { component: ComponentDescriptor; index: number }) {
  const item = usePaletteItem(component);
  const Icon = NODE_ICONS[component.type];

  return (
    <li>
      <Tooltip content={item.tooltip} side="right">
        <button
          type="button"
          draggable={item.draggable}
          aria-disabled={item.blocked || undefined}
          aria-label={`Add ${component.name}${item.reason === null ? "" : `. Not available: ${item.reason}`}`}
          onDragStart={item.onDragStart}
          onClick={item.onClick}
          data-node-type={component.type}
          style={stagger(index)}
          className="qas-palette-card"
        >
          <span className="qas-node-icon">
            <Icon aria-hidden="true" className="size-4" />
          </span>
          <span className="flex min-w-0 flex-col gap-1">
            <span className="truncate font-serif text-[17px] font-normal leading-6 tracking-[-0.02em]">
              {component.name}
            </span>
            {component.moves === "funds" ? (
              <span className="qas-chip-sm">
                <span className="truncate font-mono text-label leading-4 tracking-normal">moves funds</span>
              </span>
            ) : null}
          </span>
        </button>
      </Tooltip>
    </li>
  );
}

function PaletteRailItem({ component, index }: { component: ComponentDescriptor; index: number }) {
  const item = usePaletteItem(component);
  const Icon = NODE_ICONS[component.type];

  return (
    <li>
      <Tooltip content={`${component.name}. ${item.tooltip}`} side="right">
        <button
          type="button"
          draggable={item.draggable}
          aria-disabled={item.blocked || undefined}
          aria-label={`Add ${component.name}${item.reason === null ? "" : `. Not available: ${item.reason}`}`}
          onDragStart={item.onDragStart}
          onClick={item.onClick}
          data-node-type={component.type}
          style={stagger(index)}
          className="qas-palette-rail-item"
        >
          <Icon aria-hidden="true" className="size-[18px]" />
        </button>
      </Tooltip>
    </li>
  );
}

function Palette({ groups, collapsed }: { groups: readonly PaletteGroup[]; collapsed: boolean }) {
  const starts = groups.map((_, position) =>
    groups.slice(0, position).reduce((total, group) => total + group.components.length, 0),
  );
  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-2">
        {groups.map((group, groupIndex) => (
          <div key={group.id} className="flex flex-col items-center gap-2">
            {groupIndex > 0 ? <span aria-hidden="true" className="qas-rail-divider" /> : null}
            <ul aria-label={group.name} className="flex flex-col items-center gap-2">
              {group.components.map((component, index) => (
                <PaletteRailItem key={component.type} component={component} index={(starts[groupIndex] ?? 0) + index} />
              ))}
            </ul>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {groups.map((group, groupIndex) => (
        <section key={group.id} aria-label={group.name} className="flex flex-col gap-2">
          <h3 className="qas-group-label mono-label">
            {group.integration === null ? null : (
              <IntegrationIcon integration={group.integration} className="size-3.5" />
            )}
            {group.name}
          </h3>
          <ul className="flex flex-col gap-2">
            {group.components.map((component, index) => (
              <PaletteCard key={component.type} component={component} index={(starts[groupIndex] ?? 0) + index} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function StudioSidebar() {
  const narrow = useMediaQuery(RAIL_BREAKPOINT);
  const reduced = useReducedMotion();
  const groups = usePaletteGroups();
  const connectionsFocus = useStudioStore((state) => state.connectionsFocus);
  const [override, setOverride] = useState<{ value: boolean; focus: number } | null>(null);
  const collapsed =
    override !== null && override.focus === connectionsFocus
      ? override.value
      : connectionsFocus > 0
        ? false
        : narrow;

  useEffect(() => {
    if (connectionsFocus === 0) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      const section = document.getElementById(CONNECTIONS_ANCHOR_ID);
      section?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
      section?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [connectionsFocus, reduced]);

  const ToggleIcon = collapsed ? ChevronsRight : ChevronsLeft;
  const toggleLabel = collapsed ? "Expand the side panel" : "Collapse the side panel";

  return (
    <aside
      aria-label="Connections and nodes"
      style={collapsed ? undefined : { width: SIDEBAR_EXPANDED_WIDTH }}
      className={cn(
        "qas-float qas-ornate pointer-events-auto fixed left-4 top-[88px] z-30 flex max-h-[calc(100dvh-148px)] flex-col gap-3 overflow-y-auto overflow-x-hidden rounded-[20px] p-3 [--qas-r:20px]",
        collapsed && "w-[72px] items-center",
      )}
    >
      <div className={cn("flex items-center", collapsed ? "justify-center" : "justify-between pl-1.5")}>
        {collapsed ? null : (
          <p className="mono-label">Workspace</p>
        )}
        <Button
          variant="ghost"
          iconOnly
          size="sm"
          aria-label={toggleLabel}
          aria-expanded={!collapsed}
          title={toggleLabel}
          onClick={() => setOverride({ value: !collapsed, focus: connectionsFocus })}
        >
          <ToggleIcon aria-hidden="true" />
        </Button>
      </div>
      {collapsed ? <ConnectionsRail onExpand={() => setOverride({ value: false, focus: connectionsFocus })} /> : <ConnectionsCard />}
      <span aria-hidden="true" className={cn("h-px bg-hairline-strong", collapsed ? "w-8" : "w-full")} />
      {collapsed ? null : (
        <div className="flex flex-col gap-1 px-1.5">
          <h2 className="font-serif text-[19px] font-normal leading-6 tracking-[-0.02em]">Add a node</h2>
          <p className="text-control text-ink-3">Click, or drag onto the canvas.</p>
        </div>
      )}
      <Palette groups={groups} collapsed={collapsed} />
    </aside>
  );
}
