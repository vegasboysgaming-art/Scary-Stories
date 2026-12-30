import type { Metadata } from "next";
import { Home } from "@/components/studio/home";

export const metadata: Metadata = { title: "Home" };

export default function Page() {
  return <Home />;
}
