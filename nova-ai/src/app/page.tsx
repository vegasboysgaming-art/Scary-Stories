import { redirect } from "next/navigation";
import { Landing } from "@/components/landing";
import { createClient } from "@/lib/supabase/server";

export default async function Home() {
  const { data } = await (await createClient()).auth.getClaims();
  if (data?.claims) redirect("/home");
  return <Landing />;
}
