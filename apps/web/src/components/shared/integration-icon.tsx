import { ArrowLeftRight, CircleDollarSign, Globe, IdCard, type LucideIcon, type LucideProps, Wallet } from "lucide-react";
import type { IntegrationId } from "@/lib/contracts";
import { cn } from "@/lib/utils/cn";

export const INTEGRATION_ICONS: Record<IntegrationId, LucideIcon> = {
  qie_wallet: Wallet,
  qusdc: CircleDollarSign,
  qiedex: ArrowLeftRight,
  qie_id: IdCard,
  http_x402: Globe,
};

export type IntegrationIconProps = LucideProps & {
  integration: IntegrationId;
};

export function IntegrationIcon({ integration, className, ...props }: IntegrationIconProps) {
  const Icon = INTEGRATION_ICONS[integration];
  return <Icon aria-hidden="true" className={cn("size-4 shrink-0", className)} {...props} />;
}
