import type { Metadata } from "next";
import { StudioScreen } from "@/components/studio/studio-screen";

export const metadata: Metadata = {
  title: "Studio",
};

export default function StudioPage() {
  return <StudioScreen />;
}
