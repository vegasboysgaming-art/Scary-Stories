/**
 * An empty page that code previews run in. src/proxy.ts gives it a policy that puts it in its own origin, with no
 * network, no cookies and no reach into the rest of the site. It only accepts a project from the page around it.
 */
const PAGE = `<!doctype html><meta charset="utf-8"><title>Preview</title><script>
addEventListener("message", (e) => {
  if (e.source !== parent || typeof e.data?.html !== "string") return;
  document.open(); document.write(e.data.html); document.close();
}, { once: true });
parent.postMessage({ nova: "ready" }, "*");
</script>`;

export const dynamic = "force-static";
export const GET = () => new Response(PAGE, { headers: { "Content-Type": "text/html; charset=utf-8" } });
