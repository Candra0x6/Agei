import { Skeleton, SkeletonRegion } from "@/components/feedback/skeleton";
import { PageContainer } from "@/components/shell/page-container";
import { PageHeader } from "@/components/shell/page-header";

export function AnalyticsScreenFallback() {
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Analytics"
        title="How your actions are used"
        description="Calls, success rate, revenue and payers across all your published actions. Test runs from the builder are not counted."
      />
      <SkeletonRegion label="Loading analytics" className="flex flex-col gap-6">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-36 rounded-card" />
          ))}
        </div>
        <Skeleton className="h-[280px] rounded-card" />
      </SkeletonRegion>
    </PageContainer>
  );
}
