# NOVA AI

An AI assistant platform: streaming chat, files, web search, memory, sharing and an admin dashboard.
Next.js, React, TypeScript, Tailwind and Supabase, with a choice of AI providers.

## What you need

| Account | Why | Cost |
| --- | --- | --- |
| [Supabase](https://supabase.com) | Sign-in, database and file storage | Free tier is enough to start |
| One AI provider, e.g. [Anthropic](https://platform.claude.com/settings/keys) | Writes the answers | Pay per use; add billing credit |
| [Vercel](https://vercel.com) | Hosting, when you go live | Check that its plan terms fit your use |
| [Stripe](https://dashboard.stripe.com/register) | Takes payment for Pro. Optional: without it, people get the free allowance only | A fee per payment |
| An email sender, e.g. [Resend](https://resend.com) | Confirmation and reset emails, when you go live | Free tiers exist |

You also need Node.js 22 or newer.

## Set up

1. **Create a Supabase project.**
2. **Create the database.** In Supabase, open **SQL Editor** and run each file in `supabase/migrations` once, in this order:
   `20261230000000_init.sql`, then `20261231000000_plans.sql`.
3. **Set the sign-in addresses.** Under **Authentication → URL Configuration**, set the Site URL to
   `http://localhost:3000` and add the redirect URL `http://localhost:3000/**`.
   Under **Authentication → Sign In / Providers → Email**, keep "Confirm email" on and set the minimum password length to 8.
4. **Add your keys.** Copy `.env.example` to `.env.local` and fill in:

   | Variable | Where to find it |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → Data API |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API Keys |
   | `SUPABASE_SECRET_KEY` | Same page. Server only; it bypasses all access rules |
   | `ANTHROPIC_API_KEY` (or another provider's) | The provider's API keys page |

   `.env.local` is ignored by git. Never put a secret in a variable starting with `NEXT_PUBLIC_`: those are sent to browsers.
5. **Start it.**

   ```bash
   npm install
   npm run dev
   ```

6. **Make yourself the administrator.** Create an account at http://localhost:3000, confirm the email, then run:

   ```bash
   npm run make-admin -- you@example.com
   ```

   Reload, and "Admin dashboard" appears in the sidebar. Open **Admin → Models** and press **Test** next to a model to check your key.

## Free allowance and Pro

Each person gets a small free allowance, once, sized for about one creation (3,000 tokens the model writes, including its thinking).
After that they need Pro, which has a larger allowance that refills each billing period (300,000 tokens). Change both in
**Admin → Settings**. A reply that crosses the limit is allowed to finish. Administrators aren't limited, and **Admin → Users**
can give someone Pro for free. Signing up again with the same email address doesn't refill the free allowance; a different address does.

To sell Pro, start in Stripe's test mode:

1. **Product catalog → Add product.** Give it a recurring monthly price of your choice. Copy the price's ID (`price_…`) into `STRIPE_PRICE_ID`.
2. **Developers → API keys.** Copy the secret key into `STRIPE_SECRET_KEY`.
3. **Developers → Webhooks → Add endpoint.** Use `https://your-domain/api/stripe/webhook` and select `customer.subscription.created`,
   `customer.subscription.updated` and `customer.subscription.deleted`. Copy its signing secret (`whsec_…`) into `STRIPE_WEBHOOK_SECRET`.
4. **Settings → Billing → Customer portal.** Save it once, with cancelling and changing cards allowed.
5. Set `NEXT_PUBLIC_SITE_URL` to your real address, redeploy, and subscribe with Stripe's test card `4242 4242 4242 4242`.
6. Repeat steps 1 to 4 in live mode and swap in the live values.

Check that the Pro price covers what the allowance could cost you with your AI provider, including what the model reads.

## Go live on Vercel

1. Import the repository and set **Root Directory** to `nova-ai`.
2. Add the same environment variables, with `NEXT_PUBLIC_SITE_URL` set to your real address.
3. In Supabase, change the Site URL to that address and add `https://your-domain/**` as a redirect URL.
4. In Supabase, set up custom SMTP under **Authentication → Emails**. The built-in sender is only for testing and
   will not deliver to the public.
5. In **Admin → Settings**, set a monthly budget. Also set a spending limit with your AI provider: the app's figure is an estimate,
   and replies already in progress when the budget is reached will finish.

Replies can take up to 5 minutes; check that your Vercel plan allows functions to run that long.

## Changing things

- **Name:** set `NEXT_PUBLIC_APP_NAME` and `NEXT_PUBLIC_ASSISTANT_NAME`, then rebuild. The logo is in `src/components/logo.tsx`
  and `src/app/icon.svg` (plus the PNG icons in `public/` and `src/app/apple-icon.png`). Colours are at the top of `src/app/globals.css`.
- **AI provider:** set the provider's key, restart, then **Admin → Models → Add model → Look up**. Anthropic, OpenAI, Gemini,
  OpenRouter and any OpenAI-compatible server are supported. Enter the prices too, or its cost will show as zero.
- **Google sign-in:** in Google Cloud Console → **APIs & Services → Credentials**, create an OAuth client ID of type "Web application".
  Under **Authorized redirect URIs** add `https://YOUR-PROJECT.supabase.co/auth/v1/callback`, copied exactly from Supabase →
  **Authentication → Sign In / Providers → Google**. Paste the client ID and secret on that Supabase page and switch Google on.
  Then set `NEXT_PUBLIC_OAUTH_PROVIDERS="google"` and rebuild. `Error 400: redirect_uri_mismatch` means that address is missing or
  differs by even one character. On Google's consent screen, publish the app so people other than your test users can sign in.
- **GitHub sign-in:** the same, with an OAuth app from GitHub → Settings → Developer settings. For both, use `"google,github"`.
- **Behaviour:** the system prompt is in `src/lib/ai/prompt.ts`; **Admin → Settings** can add to it without a deploy.

## Good to know

- Claude Opus 5.6 is the default model and requires 30-day data retention at Anthropic. Sonnet and Haiku cost less.
- Newer Claude models can decline some requests. The app asks Anthropic to retry those on its recommended fallback model.
- Voice input uses the browser's own speech recognition, which may send audio to the browser's maker. Where there is none, it uses OpenAI
  if `OPENAI_API_KEY` is set. Reading aloud picks the most natural
  woman's voice the device has, falling back to its default; people can choose another in Settings → General.
- Uploads: images, PDF, Word (.docx) and text or code files, up to 25 MB. Not Excel or PowerPoint; export those to CSV or PDF.
- Shared links are snapshots: later messages aren't added, and attached files are listed by name only.
- Administrators see usage, not conversations. Anyone with access to the Supabase project can read the database.

## How it's organised

| Path | What's there |
| --- | --- |
| `src/app/api` | Server routes; all AI calls and permission checks |
| `src/lib/ai` | Provider adapters behind one `streamModel()` function |
| `src/lib/server` | Chat pipeline, files, limits, authorisation |
| `src/components`, `src/store` | Interface and client state |
| `supabase/migrations` | Tables, row-level security, storage rules |

Every table has row-level security, so the database itself refuses access to another person's chats, files or memories.

## Tests

```bash
npm run typecheck && npm run lint && npm test
```

The database security tests need Docker and a local Supabase (`npx supabase start`) with its keys in `.env.local`; without that they are skipped.
Provider tests run against a stand-in server (`tests/mock-provider.ts`), so they need no key and cost nothing. The app itself never uses it.
