import type { Metadata } from "next";
import { MusicStudio } from "@/components/studio/music";

export const metadata: Metadata = { title: "Music Studio" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <MusicStudio query={await searchParams} />;
}
