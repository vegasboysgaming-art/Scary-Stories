import type { Metadata } from "next";
import { Plans } from "@/components/studio/plans";

export const metadata: Metadata = { title: "Plans" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <Plans query={await searchParams} />;
}
