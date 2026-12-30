import type { Metadata } from "next";
import { Research } from "@/components/studio/research";

export const metadata: Metadata = { title: "Research" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <Research query={await searchParams} />;
}
