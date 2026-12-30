# NOVA AI

One AI studio on the web: chat, films, images, voices, music, code, research and documents, with accounts, plans, a community and an
admin dashboard. Built with Next.js, React, TypeScript, Tailwind and Supabase. It installs like an app from the browser, and `mobile/` holds the iPhone project.

To put it in front of people, including search engines and the app stores, see [docs/publishing.md](docs/publishing.md).

## What you need

| Account | Why | Cost |
| --- | --- | --- |
| [Supabase](https://supabase.com) | Sign-in, database and file storage | Free tier is enough to start |
| One AI provider, e.g. [Anthropic](https://platform.claude.com/settings/keys) | Writes answers, stories, code and research | Pay per use; add billing credit |
| [fal](https://fal.ai/dashboard/keys) | Makes images, video, voices, lip sync, sound and music. One key covers every studio | Pay per use; add billing credit |
| [Vercel](https://vercel.com) | Hosting, when you go live | Check that its plan terms fit your use |
| [Stripe](https://dashboard.stripe.com/register) | Takes payment for plans. Optional: without it, nothing is sold | A fee per payment |
| An email sender, e.g. [Resend](https://resend.com) | Confirmation and reset emails, when you go live | Free tiers exist |

You also need Node.js 22 or newer.

## Set up

1. **Create a Supabase project.**
2. **Create the database.** In Supabase, open **SQL Editor** and run each file in `supabase/migrations` once, in this order:
   `20261230000000_init.sql`, `20261231000000_plans.sql`, then `20270101000000_studio.sql`.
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
   | `FAL_KEY` | fal → Dashboard → Keys |
   | `OWNER_EMAIL` | The address you'll sign up with |

   `.env.local` is ignored by git. Never put a secret in a variable starting with `NEXT_PUBLIC_`: those are sent to browsers.
5. **Start it.**

   ```bash
   npm install
   npm run dev
   ```

6. **Become the owner.** Sign up at http://localhost:3000 with the address in `OWNER_EMAIL` and confirm the email. "Admin dashboard" appears in the
   sidebar. Then use **Admin → Chat models → Test** to check your key, and **Admin → Connections** to see what is set up.

A studio whose provider has no key says so. Nothing is ever faked.

## The owner

The confirmed account with the address in `OWNER_EMAIL` is always an administrator, and no other administrator can demote, suspend or delete it.
It has the top plan for free: every tool, model and size, with no credit, hourly or storage limits, and it is never sent to a checkout.
You still pay the AI providers for what you make. `npm run make-admin -- someone@example.com` makes other administrators.

## Plans and limits

Everything is measured in credits. A plan can have a limit for any **5-hour session**, for a **week** and for a **month**, or none of them. The session and the
week start with the first thing someone makes, and refill 5 hours and 7 days later.

| | Free | Pro | Creator | Ultra |
| --- | --- | --- | --- | --- |
| Every 5 hours | | 500 | 2,500 | 5,000 |
| A week | | 1,000 | 5,000 | 12,000 |
| A month | 150 | | | |

A 15-second 480p film takes roughly 140 credits on Free. A film that reaches a 5-hour limit pauses and can be carried on later.
All of this can be changed in **Admin → Plans**, and what each model costs in **Admin → Media models**. **The numbers are starting points, not provider prices.**
Compare them with your provider bills before you choose prices.

The database checks every limit before anything is sent to a provider, holds the credits, and gives them back if it fails. Signing up again with the same
address doesn't refill the free allowance; a different address does.

To sell plans, start in Stripe's test mode:

1. **Developers → API keys.** Copy the secret key into `STRIPE_SECRET_KEY`.
2. **Developers → Webhooks → Add endpoint.** Use `https://your-domain/api/stripe/webhook` and select `customer.subscription.created`,
   `customer.subscription.updated` and `customer.subscription.deleted`. Copy its signing secret (`whsec_…`) into `STRIPE_WEBHOOK_SECRET`.
3. **Settings → Billing → Customer portal.** Save it once, with cancelling, changing cards and switching between your plans allowed.
4. Redeploy, then set each price in **Admin → Plans → Set price**. No prices are filled in for you.
5. Subscribe with Stripe's test card `4242 4242 4242 4242`. Then swap in the live keys and set the prices again.

## What people can't make

`src/lib/ai/rules.ts` holds the rules: no sexual content, none of any kind involving minors, no faking real people, no self-harm, threats, hate, weapons, hacking or fraud.
They apply to every account, administrators and the owner included.

- The assistant and every writing tool are given the rules, and personal instructions can't override them.
- Before an image, video, voice, song, film or community post is made, the small-tasks chat model checks the request. If it breaks a rule, or the check can't run, nothing is made and nothing is charged.
- **Admin → Reports** lists what was refused and by whom.

The check reads words, not pictures, and no check is perfect. The AI companies' own filters still apply on top, and people can report posts.

## How a film is made

1. A chat model writes the story, the cast and a storyboard, which you can edit.
2. Each character and place gets a reference picture, so they look the same in every scene.
3. Every scene is filmed at 480p, or the smallest size the connected model has.
4. Voices are recorded, one steady voice per character, and lips are matched to them. Sound and music go on.
5. The finished cut is upscaled to the size you chose, up to real 4K on Ultra. You can also stop at 480p, watch it, and press **Upscale** afterwards.

## Go live on Vercel

1. Import the repository and set **Root Directory** to `nova-ai`.
2. Add the same environment variables, with `NEXT_PUBLIC_SITE_URL` set to your real address.
3. In Supabase, change the Site URL to that address and add `https://your-domain/**` as a redirect URL.
4. In Supabase, set up custom SMTP under **Authentication → Emails**. The built-in sender is only for testing and
   will not deliver to the public.
5. In **Admin → Settings**, set a monthly budget. Also set a spending limit with your AI provider: the app's figure is an estimate,
   and replies already in progress when the budget is reached will finish.

6. Set `CRON_SECRET` to any long random text. `vercel.json` then finishes films whose owner closed the page, once a day. On a Vercel plan that allows it,
   change the schedule to `* * * * *` so that happens within a minute.

Replies and film steps can take up to 5 minutes; check that your Vercel plan allows functions to run that long. Joining and exporting films runs ffmpeg on the
server. This has been tested on Linux but not on Vercel, so try a long film there first. If it runs out of time or memory, use a host that runs containers.

## Changing things

- **Name:** set `NEXT_PUBLIC_APP_NAME` and `NEXT_PUBLIC_ASSISTANT_NAME`, then rebuild. The logo is in `src/components/logo.tsx`
  and `src/app/icon.svg` (plus the PNG icons in `public/` and `src/app/apple-icon.png`). Colours are at the top of `src/app/globals.css`.
- **AI provider:** set the provider's key, restart, then **Admin → Chat models → Add model → Look up**. Anthropic, OpenAI, Gemini,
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
- Uploads: images, PDF, Word (.docx) and text or code files, up to 25 MB. For Excel, use Import in a NOVA spreadsheet. PowerPoint can be exported to, not read.
- Shared links are snapshots: later messages aren't added, and attached files are listed by name only.
- Administrators see usage, not conversations. Anyone with access to the Supabase project can read the database.

## How it's organised

| Path | What's there |
| --- | --- |
| `src/app/api` | Server routes; all AI calls and permission checks |
| `src/lib/ai` | Provider adapters behind one `streamModel()` function |
| `src/lib/server` | Chat, films, media jobs, limits, billing, authorisation |
| `src/lib/media` | Image, video and audio providers |
| `mobile` | The iPhone app project |
| `src/components`, `src/store` | Interface and client state |
| `supabase/migrations` | Tables, row-level security, storage rules |

Every table has row-level security, so the database itself refuses access to another person's chats, files or memories.

## Tests

```bash
npm run typecheck && npm run lint && npm test
```

The database security tests need Docker and a local Supabase (`npx supabase start`) with its keys in `.env.local`; without that they are skipped.
Provider and film tests run against stand-in servers (`tests/mock-*.ts`), so they need no key and cost nothing. Don't run the app at the same time: both would
take jobs from the same queue. The app itself never uses it.
