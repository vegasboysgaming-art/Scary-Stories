# Putting NOVA AI in front of people

Do these in order. Each step works without the ones after it.

1. [The website](#1-the-website): people can open it, sign up and use it in any browser.
2. [Install from the browser](#2-install-from-the-browser): an icon on the phone, with no store.
3. [Google and Safari search](#3-google-and-safari-search).
4. [Google Play](#4-google-play).
5. [The App Store](#5-the-app-store).

## 1. The website

Follow "Set up" and "Go live on Vercel" in the [README](../README.md), then connect your own domain in Vercel → **Settings → Domains**.
Set `NEXT_PUBLIC_SITE_URL` to that address and redeploy. Links in emails, search results and shared pages use it.

Before you tell anyone about it:

- Sign up with the address in `OWNER_EMAIL`, confirm it, and check that "Admin dashboard" is in the sidebar.
- Make one picture and one 15-second film. This is the first time real providers are used, so watch **Admin → Errors**.
- Set `CONTACT_EMAIL`, and read `/privacy` and `/terms`. They describe what the app does in plain words. They are drafts, not legal advice.
- Set spending limits with each AI provider. Everything people make for free is billed to you.

## 2. Install from the browser

- **iPhone:** open the site in Safari → Share → **Add to Home Screen**.
- **Android:** open it in Chrome → menu → **Install app**.
- **Computer:** Chrome and Edge show an install button in the address bar.

It opens in its own window with the NOVA icon. It needs a connection to work.

## 3. Google and Safari search

Safari has no index of its own: it shows results from the search engine chosen in its settings, which is usually Google.

1. In [Google Search Console](https://search.google.com/search-console), add your address as a property and choose the **HTML tag** method.
2. Copy only the `content` value into `GOOGLE_SITE_VERIFICATION`, redeploy, and press **Verify**.
3. Under **Sitemaps**, submit `sitemap.xml`.

Google decides if and when to list a page, and where it ranks. New sites can take days or weeks. Private pages are kept out of search.

## 4. Google Play

You need a [Play Console](https://play.google.com/console/signup) account, which has a one-time fee and an identity check.

1. Open [PWABuilder](https://www.pwabuilder.com), enter your address, and choose **Package for stores → Android**.
2. Pick a package name you'll keep forever, such as `com.yourname.nova`. **Keep the signing key it gives you somewhere safe.**
   Under the advanced settings, set the user agent suffix, if it offers one, to `NovaApp`.
3. In Play Console, create the app and upload the `.aab` file to a testing track first. New personal accounts must run a closed test
   before they can publish to everyone; Play Console shows the current rules.
4. In **App integrity**, copy the SHA-256 fingerprint of the app signing key. Set `ANDROID_PACKAGE_NAME` and `ANDROID_CERT_SHA256` and
   redeploy. `https://your-domain/.well-known/assetlinks.json` should then show them. Without this, the app shows an address bar.
5. Fill in the data safety form, the content rating and the AI-generated content questions. The privacy page has what you need. People can report
   posts from inside the app, and delete their account in **Settings → Data**.

## 5. The App Store

You need a Mac with Xcode and membership of the [Apple Developer Program](https://developer.apple.com/programs/), which is paid yearly.

1. On the Mac, choose a bundle ID you'll keep, such as `com.yourname.nova`.

   ```bash
   cd nova-ai/mobile
   npm install
   NOVA_SITE_URL="https://your-domain" NOVA_BUNDLE_ID="com.yourname.nova" npm run sync
   npm run open
   ```

2. In Xcode, select the **App** target → **Signing & Capabilities**. Choose your team and enter the same bundle ID. Then run it on your own iPhone.
3. To let links to your site open in the app, add the **Associated Domains** capability with `applinks:your-domain`, and set `APPLE_APP_ID` to
   `TEAMID.your.bundle.id` on the server.
4. In [App Store Connect](https://appstoreconnect.apple.com), create the app. In Xcode choose **Product → Archive → Distribute App**.
5. Try it with TestFlight, then fill in the privacy answers, age rating and screenshots. Give the reviewer an account to sign in with, and submit.

**Your App Store link** appears in App Store Connect under **App Information → View on App Store** once Apple has approved and released the app. It
doesn't exist before that.

### What Apple may object to

- **Minimum functionality (4.2).** Apple rejects apps that are only a website in a frame. This one is a full tool, but it does load from your
  site, so it could still be refused. In the review notes, describe the film maker, the voice studio and the editor.
- **In-app purchase (3.1.1).** Digital plans sold inside an app must normally use Apple's own payments. The app version therefore hides prices and
  buying. People can use a plan they bought on the website. Don't add links to buy without checking the current rules for each country.
- **Sign-in (4.8).** Social sign-in buttons are hidden in the app, so only email sign-in needs to work there.
- **Content people post (1.2).** Reporting and hiding are built in. Reports arrive in **Admin → Reports**; look at them daily.
