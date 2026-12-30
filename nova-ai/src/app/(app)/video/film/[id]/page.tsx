import type { Metadata } from "next";
import { FilmPage } from "@/components/studio/film";

export const metadata: Metadata = { title: "Film" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FilmPage key={id} id={id} />;
}
