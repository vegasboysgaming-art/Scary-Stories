import type { Metadata } from "next";
import { VideoStudio } from "@/components/studio/video";

export const metadata: Metadata = { title: "Video Studio" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <VideoStudio query={await searchParams} />;
}
