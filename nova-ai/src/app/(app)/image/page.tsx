import type { Metadata } from "next";
import { ImageStudio } from "@/components/studio/image";

export const metadata: Metadata = { title: "Image Studio" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <ImageStudio query={await searchParams} />;
}
