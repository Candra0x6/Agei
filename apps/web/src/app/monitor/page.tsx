import type { Metadata } from "next";
import { MonitorScreen } from "@/components/monitor/monitor-screen";
import { config } from "@/lib/config";
import "@/styles/paper-theme.css";

export const metadata: Metadata = { title: "Monitor" };

type MonitorSearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ searchParams }: { searchParams: MonitorSearchParams }) {
  const params = await searchParams;
  const mock = params.mock;
  const requested = (Array.isArray(mock) ? mock[0] : mock) === "1";
  return <MonitorScreen showMockPanel={requested || config.mockControls} />;
}
