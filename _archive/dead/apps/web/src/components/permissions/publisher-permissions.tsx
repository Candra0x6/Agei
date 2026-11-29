"use client";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { buildPayerPath } from "@/lib/permissions/payer-link";
import { pricingOfGraph } from "@/lib/permissions/pricing";
import { useAction } from "@/lib/queries";
import { Banner } from "@/components/feedback/banner";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton, SkeletonRegion } from "@/components/feedback/skeleton";
import { CopyButton } from "@/components/ui/copy-button";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageContainer } from "@/components/shell/page-container";
import { PageHeader } from "@/components/shell/page-header";
import { PricingSummary } from "./pricing-summary";
import { useOrigin } from "./use-origin";

export function PublisherPermissions({ id }: { id: string }) {
  const query = useAction(id);
  const origin = useOrigin();
  const base = `/studio/actions/${id}`;

  if (query.isPending) {
    return (
      <PageContainer>
        <SkeletonRegion label="Loading pricing" className="flex flex-col gap-4">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-40 rounded-card" />
          <Skeleton className="h-56 rounded-card" />
        </SkeletonRegion>
      </PageContainer>
    );
  }

  if (query.isError) {
    return (
      <PageContainer width="narrow">
        <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
      </PageContainer>
    );
  }

  const action = query.data;
  const pricing = pricingOfGraph(action.draftGraph, action.ownerAddress);
  const payerPath =
    pricing.kind === "paid"
      ? buildPayerPath({ payee: pricing.payTo, actionSlug: action.slug, priceAtomic: pricing.amountAtomic })
      : null;

  return (
    <PageContainer>
      <PageHeader
        headingLevel={2}
        eyebrow="Permissions"
        title="Price and payer permissions"
        description="What a caller pays for this action and what a payer has to authorize first. Read from the x402 Payment node in your draft."
        actions={
          <Button asChild variant="outline">
            <Link href="/studio/permissions">Open payer permissions</Link>
          </Button>
        }
      />
      <div className="flex flex-col gap-6">
        {action.status === "draft" ? (
          <Banner
            tone="warning"
            title="Not published yet"
            action={
              <Button asChild size="sm">
                <Link href={`${base}/publish`}>Go to publish</Link>
              </Button>
            }
          >
            The numbers below are your current draft. Agents cannot call this action until you publish it.
          </Banner>
        ) : null}
        {action.status === "paused" ? (
          <Banner tone="info" title="This action is paused">
            Callers get &quot;This action is paused&quot; and nothing is charged until you resume it on the Publish tab.
          </Banner>
        ) : null}

        {pricing.kind === "free" ? (
          <EmptyState
            headingLevel={3}
            icon={<ShieldCheck aria-hidden="true" className="size-5" />}
            title="This action is free"
            description="There is no x402 Payment node, so no payer permission is needed. Callers only need a connection key. Add an x402 Payment node in the builder to charge for it."
            action={
              <>
                <Button asChild dot>
                  <Link href={`${base}/connect`}>Go to connect</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href={base}>Open the builder</Link>
                </Button>
              </>
            }
          />
        ) : null}

        {pricing.kind === "invalid" ? (
          <Banner
            tone="error"
            title="The price is not valid yet"
            action={
              <Button asChild size="sm" variant="outline">
                <Link href={`${base}?node=${pricing.nodeId}`}>Fix in the builder</Link>
              </Button>
            }
          >
            {pricing.message}. Publishing is blocked until the x402 Payment node has a QUSDC amount above 0.
          </Banner>
        ) : null}

        {pricing.kind === "paid" && payerPath ? (
          <>
            <PricingSummary pricing={pricing} />
            <section
              aria-labelledby="payer-link-heading"
              className="flex flex-col gap-3 rounded-card border border-hairline bg-surface-raised p-5"
            >
              <h3 id="payer-link-heading" className="font-serif text-heading font-normal tracking-[-0.02em]">
                Payer link
              </h3>
              <p className="text-body text-ink-2">
                Send this to whoever will pay. It opens their permissions page with the form prefilled: your payee
                address, this action and its price.
              </p>
              <Field label="Payer link" labelHidden>
                <div className="flex items-stretch gap-2">
                  <Input mono readOnly value={`${origin}${payerPath}`} onFocus={(event) => event.target.select()} />
                  <CopyButton value={`${origin}${payerPath}`} label="Copy payer link" className="size-9" />
                </div>
              </Field>
              <p className="font-mono text-label tracking-normal text-ink-3 break-anywhere">{payerPath}</p>
              <p className="text-control text-ink-3">
                To rehearse alone with one wallet, open payer permissions with this link in the same browser.
              </p>
              <div>
                <Button asChild variant="outline">
                  <Link href={payerPath}>Open it as the payer</Link>
                </Button>
              </div>
            </section>
            <Banner tone="info" title="Publishing does not hold funds">
              Studio never holds QUSDC. When an agent calls this action, the payer&apos;s wallet pays your payee
              address directly through the QIE Agent Gate, only within the limits the payer set. If a limit is
              reached, the call fails and nothing moves.
            </Banner>
          </>
        ) : null}
      </div>
    </PageContainer>
  );
}
