import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Set your live address and your own bundle ID before the first upload to Apple.
 * The bundle ID can never change after that.
 *   NOVA_SITE_URL=https://your-domain NOVA_BUNDLE_ID=com.yourname.nova npm run sync
 */
const site = process.env.NOVA_SITE_URL;
if (!site?.startsWith("https://")) throw new Error("Set NOVA_SITE_URL to your live https:// address first.");

const config: CapacitorConfig = {
  appId: process.env.NOVA_BUNDLE_ID ?? "ai.novaapp.nova",
  appName: "NOVA AI",
  webDir: "www",
  server: { url: new URL("/home", site).href, errorPath: "index.html" },
  ios: {
    backgroundColor: "#08090f",
    contentInset: "never",
    // The site hides plan sales when it sees this, as Apple's payment rules require.
    appendUserAgent: "NovaApp/1.0",
    limitsNavigationsToAppBoundDomains: false,
  },
};
export default config;
