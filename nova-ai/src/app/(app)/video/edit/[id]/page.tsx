import type { Metadata } from "next";
import { EditorPage } from "@/components/studio/editor";

export const metadata: Metadata = { title: "Video editor" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ add?: string }> }) {
  const { id } = await params;
  return <EditorPage key={id} id={id} add={(await searchParams).add} />;
}
