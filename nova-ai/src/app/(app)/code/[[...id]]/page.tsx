import type { Metadata } from "next";
import { CodePage } from "@/components/studio/code";

export const metadata: Metadata = { title: "Coding" };

export default async function Page({ params }: { params: Promise<{ id?: string[] }> }) {
  const id = (await params).id?.[0] ?? null;
  return <CodePage key={id} id={id} />;
}
