import type { Metadata } from "next";
import { AudioStudio } from "@/components/studio/audio";

export const metadata: Metadata = { title: "Audio Studio" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <AudioStudio query={await searchParams} />;
}
