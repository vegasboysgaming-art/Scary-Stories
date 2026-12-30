import type { Metadata } from "next";
import { DocumentsPage } from "@/components/studio/documents";

export const metadata: Metadata = { title: "Documents" };

export default async function Page({ params }: { params: Promise<{ id?: string[] }> }) {
  const id = (await params).id?.[0] ?? null;
  return <DocumentsPage key={id} id={id} />;
}
