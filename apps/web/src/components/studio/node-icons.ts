import {
  ArrowLeftRight,
  BadgeCheck,
  Coins,
  GitBranch,
  Globe,
  HandCoins,
  type LucideIcon,
  Reply,
  Send,
  TrendingUp,
  Wallet,
  Zap,
} from "lucide-react";
import type { NodeType } from "@/lib/contracts";

export const NODE_ICONS: Record<NodeType, LucideIcon> = {
  trigger: Zap,
  respond: Reply,
  condition: GitBranch,
  qie_wallet: Wallet,
  qusdc_transfer: Send,
  qiedex_quote: TrendingUp,
  qiedex_swap: ArrowLeftRight,
  qie_id: BadgeCheck,
  api_request: Globe,
  x402_payment: Coins,
  x402_call: HandCoins,
};
