import { Check, ExternalLink, X } from "lucide-react";
import { isProviderConfigured, PROVIDERS } from "@/lib/ai/registry";
import { MEDIA_PROVIDERS, mediaReady } from "@/lib/media/registry";
import type { MediaProvider } from "@/lib/media/types";
import { requireAdminPage } from "@/lib/server/admin-page";
import type { Provider } from "@/lib/types";

export default async function ProvidersPage() {
  await requireAdminPage();
  const has = (name: string) => Boolean(process.env[name]);
  const chat = (Object.keys(PROVIDERS) as Provider[]).map((id) => ({ name: PROVIDERS[id].label, does: "Chat, code, research and documents", env: PROVIDERS[id].envVar, url: PROVIDERS[id].keyUrl, ready: isProviderConfigured(id) }));
  const media = (Object.keys(MEDIA_PROVIDERS) as MediaProvider[]).map((id) => ({ name: MEDIA_PROVIDERS[id].label, does: MEDIA_PROVIDERS[id].does, env: MEDIA_PROVIDERS[id].envVar, url: MEDIA_PROVIDERS[id].keyUrl, ready: mediaReady(id) }));
  const other = [
    { name: "Stripe", does: "Selling plans", env: "STRIPE_SECRET_KEY", url: "https://dashboard.stripe.com/apikeys", ready: has("STRIPE_SECRET_KEY") },
    { name: "Stripe webhook", does: "Turning a plan on after someone pays", env: "STRIPE_WEBHOOK_SECRET", url: "https://dashboard.stripe.com/webhooks", ready: has("STRIPE_WEBHOOK_SECRET") },
    { name: "Background jobs", does: "Finishing films after people leave the page", env: "CRON_SECRET", url: null, ready: has("CRON_SECRET") },
    { name: "Owner", does: "The account that always runs this site", env: "OWNER_EMAIL", url: null, ready: has("OWNER_EMAIL") },
  ];
  const list = (title: string, note: string, rows: { name: string; does: string; env: string; url: string | null; ready: boolean }[]) => (
    <section className="mb-8">
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      <p className="mb-3 text-[15px] text-ink-2">{note}</p>
      <ul className="divide-y divide-line rounded-2xl border border-line bg-raised">
        {rows.map((r) => (
          <li key={r.env} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
            <span className="min-w-0 flex-1">
              <span className="font-medium">{r.name}</span>
              <span className="block text-sm text-ink-2">{r.does}</span>
            </span>
            <code className="text-[13px] text-ink-3">{r.env}</code>
            <span className={`flex w-28 items-center gap-1.5 text-sm ${r.ready ? "" : "text-ink-3"}`}>
              {r.ready ? <Check size={15} className="text-accent" /> : <X size={15} />} {r.ready ? "Key added" : "Not set up"}
            </span>
            {r.url && (
              <a href={r.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-sm text-accent hover:underline">
                Get a key <ExternalLink size={12} />
              </a>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
  return (
    <>
      <h1 className="font-display mb-1 text-2xl font-semibold">Connections</h1>
      <p className="mb-6 max-w-2xl text-ink-2">Keys are set on the server where this site is hosted, under these names, and are never shown here. After adding one, redeploy or restart. “Key added” means a key is there; it’s only proven when something is made with it.</p>
      {list("Images, video, voices and music", "fal on its own covers every studio. The others add more models.", media)}
      {list("Chat and writing", "At least one is needed. Test a model from Chat models.", chat)}
      {list("Everything else", "Needed before you open the site to customers.", other)}
    </>
  );
}
