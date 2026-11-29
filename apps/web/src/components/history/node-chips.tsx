import { componentFor, type NodeType } from "@/lib/contracts";
import { cn } from "@/lib/utils/cn";

const CHIP =
  "inline-flex h-6 items-center whitespace-nowrap rounded-pill border border-hairline-strong px-2 font-mono text-label leading-none tracking-normal text-ink-2";

export type NodeChipsProps = {
  types: readonly NodeType[];
  max?: number;
  className?: string;
};

export function NodeChips({ types, max, className }: NodeChipsProps) {
  if (types.length === 0) {
    return <span className="text-control text-ink-3">No nodes</span>;
  }
  const visible = max === undefined ? types : types.slice(0, max);
  const hidden = types.slice(visible.length);
  return (
    <ul aria-label="Nodes used" className={cn("flex flex-wrap gap-1", className)}>
      {visible.map((type) => (
        <li key={type} className={CHIP}>
          {componentFor(type).name}
        </li>
      ))}
      {hidden.length > 0 ? (
        <li
          className={CHIP}
          title={hidden.map((type) => componentFor(type).name).join(", ")}
          aria-label={`${hidden.length} more: ${hidden.map((type) => componentFor(type).name).join(", ")}`}
        >
          +{hidden.length}
        </li>
      ) : null}
    </ul>
  );
}
