import { Skeleton, SkeletonRegion } from "@/components/feedback/skeleton";
import { PageContainer } from "@/components/shell/page-container";
import { PageHeader } from "@/components/shell/page-header";

export function HistoryScreenFallback() {
  return (
    <PageContainer>
      <PageHeader
        eyebrow="History"
        title="Execution history"
        description="Every call to your actions, from the builder and from agents. Open a row to see its node trace and its payment."
      />
      <SkeletonRegion label="Loading history" className="flex flex-col gap-6">
        <Skeleton className="h-40 w-full rounded-card sm:h-28" />
        <Skeleton className="h-72 w-full rounded-card" />
      </SkeletonRegion>
    </PageContainer>
  );
}
