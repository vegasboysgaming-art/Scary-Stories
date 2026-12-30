import type { Metadata } from "next";
import { Creations } from "@/components/studio/creations";

export const metadata: Metadata = { title: "My Creations" };

export default async function Page({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  const { open } = await searchParams;
  return <Creations key={open} show={open} />;
}
