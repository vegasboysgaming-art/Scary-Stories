import type { Metadata } from "next";
import { Community } from "@/components/studio/community";

export const metadata: Metadata = { title: "Community" };

export default async function Page({ params, searchParams }: { params: Promise<{ path?: string[] }>; searchParams: Promise<{ join?: string }> }) {
  const handle = (await params).path?.[0] ?? null;
  return <Community key={handle} handle={handle} join={Boolean((await searchParams).join)} />;
}
