import type { ComponentProps, ReactNode } from "react";
import { Info, OctagonAlert, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export type BannerTone = "info" | "warning" | "error";

const TONES: Record<BannerTone, { icon: ReactNode; box: string; role: "status" | "alert" }> = {
  info: {
    icon: <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />,
    box: "border-hairline-strong bg-surface text-ink",
    role: "status",
  },
  warning: {
    icon: <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />,
    box: "border-ink bg-surface-raised text-ink",
    role: "status",
  },
  error: {
    icon: <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-bad" />,
    box: "border-bad/50 bg-bad-wash text-ink",
    role: "alert",
  },
};

export type BannerProps = Omit<ComponentProps<"div">, "title"> & {
  tone?: BannerTone;
  title?: ReactNode;
  action?: ReactNode;
};

export function Banner({
  tone = "info",
  title,
  action,
  className,
  children,
  ...props
}: BannerProps) {
  const spec = TONES[tone];
  return (
    <div
      role={spec.role}
      data-tone={tone}
      className={cn(
        "flex flex-wrap items-start gap-x-3 gap-y-2 rounded-card border px-4 py-3 text-body",
        spec.box,
        className,
      )}
      {...props}
    >
      {spec.icon}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className="text-ink-2">{children}</div> : null}
      </div>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </div>
  );
}
