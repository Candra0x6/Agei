import { ERROR_COPY, componentFor, type NodeRun } from "@/lib/contracts";
import { StatusPill } from "@/components/feedback/status-pill";
import { CodeBlock } from "@/components/feedback/code-block";
import { formatDuration, toJson } from "./format";

export type NodeTraceProps = {
  trace: readonly NodeRun[];
};

function barPercent(durationMs: number, longestMs: number): number {
  if (longestMs <= 0 || durationMs <= 0) {
    return 0;
  }
  return Math.max(3, Math.round((durationMs / longestMs) * 100));
}

export function NodeTrace({ trace }: NodeTraceProps) {
  if (trace.length === 0) {
    return (
      <p className="text-body text-ink-2">
        No node ran. The call stopped before the graph started, so there is no trace.
      </p>
    );
  }
  const longestMs = Math.max(...trace.map((run) => run.durationMs));
  return (
    <ol aria-label="Node trace" className="flex flex-col gap-3">
      {trace.map((run, index) => {
        const component = componentFor(run.type);
        const failure = run.error ? ERROR_COPY[run.error.code] : null;
        return (
          <li
            key={`${run.nodeId}-${index}`}
            className="flex flex-col gap-3 rounded-card border border-hairline bg-surface p-4"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="font-mono text-label tracking-normal text-ink-3">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="font-semibold">{component.name}</p>
                <p className="break-anywhere font-mono text-label tracking-normal text-ink-3">
                  {run.nodeId}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusPill status={run.status} />
                {run.simulated ? <StatusPill status="simulated" /> : null}
              </div>
            </div>
            {run.status === "skipped" ? (
              <p className="text-control text-ink-3">
                This branch was not taken, so the node did not run.
              </p>
            ) : (
              <div className="flex items-center gap-3">
                <div
                  aria-hidden="true"
                  className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-pill bg-hairline-strong/40"
                >
                  <div
                    className="h-full rounded-pill bg-ink"
                    style={{ width: `${barPercent(run.durationMs, longestMs)}%` }}
                  />
                </div>
                <span className="font-mono text-[12px] tracking-normal text-ink-2">
                  {formatDuration(run.durationMs)}
                </span>
              </div>
            )}
            {run.error && failure ? (
              <div role="note" className="rounded-card border border-bad/45 bg-bad-wash px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-body font-semibold">{failure.title}</p>
                  <code className="rounded-pill border border-bad/40 px-2 py-0.5 font-mono text-label tracking-normal text-bad">
                    {run.error.code}
                  </code>
                </div>
                <p className="break-anywhere text-control text-ink-2">{run.error.message}</p>
                {failure.hint ? <p className="text-control text-ink-2">{failure.hint}</p> : null}
              </div>
            ) : null}
            {run.status === "skipped" ? null : (
              <details className="group">
                <summary className="inline-flex min-h-9 cursor-pointer items-center rounded-pill text-control font-semibold text-ink underline decoration-hairline-strong underline-offset-4 hover:decoration-ink pointer-coarse:min-h-11">
                  Input and output
                </summary>
                <div className="mt-2 flex flex-col gap-3">
                  <CodeBlock
                    label="Input"
                    code={toJson(run.inputSummary)}
                    wrap
                    maxHeight={220}
                    copyable={false}
                  />
                  <CodeBlock
                    label="Output"
                    code={toJson(run.outputSummary)}
                    wrap
                    maxHeight={220}
                    copyable={false}
                  />
                </div>
              </details>
            )}
          </li>
        );
      })}
    </ol>
  );
}
