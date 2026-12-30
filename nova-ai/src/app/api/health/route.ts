import { adminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const { error } = await adminClient().from("app_settings").select("id").single();
  return Response.json({ ok: !error }, { status: error ? 503 : 200 });
}
