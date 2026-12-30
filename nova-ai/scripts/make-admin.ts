/** Gives an existing account administrator access: npm run make-admin -- you@example.com */
import { createClient } from "@supabase/supabase-js";

async function main() {
  const email = process.argv[2];
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!email) throw new Error("Usage: npm run make-admin -- you@example.com");
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env.local.");
  const { data, error } = await createClient(url, key).rpc("make_admin", { admin_email: email });
  if (error) throw new Error(error.message);
  console.log(data);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
