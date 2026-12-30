import type { Metadata } from "next";
import { Creations } from "@/components/studio/creations";

export const metadata: Metadata = { title: "My Creations" };

export default function Page() {
  return <Creations />;
}
