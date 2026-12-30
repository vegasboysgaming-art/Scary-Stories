/** Proves to Android that the Play Store app and this site have the same owner, so the app opens without a browser bar. */
export function GET() {
  const name = process.env.ANDROID_PACKAGE_NAME;
  const prints = process.env.ANDROID_CERT_SHA256?.split(",").map((s) => s.trim()).filter(Boolean);
  if (!name || !prints?.length) return new Response("Not found", { status: 404 });
  return Response.json([{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: name, sha256_cert_fingerprints: prints } }]);
}
