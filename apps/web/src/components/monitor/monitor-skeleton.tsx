import { Skeleton, SkeletonRegion } from "@/components/feedback/skeleton";

export function MonitorSkeleton() {
  return (
    <SkeletonRegion label="Loading the monitor" className="flex flex-col gap-8">
      <Skeleton className="paper-card h-44" />
      <Skeleton className="paper-card h-56" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Skeleton className="paper-card h-52" />
        <Skeleton className="paper-card hidden h-52 md:block" />
        <Skeleton className="paper-card hidden h-52 xl:block" />
      </div>
      <Skeleton className="paper-card h-72" />
    </SkeletonRegion>
  );
}
