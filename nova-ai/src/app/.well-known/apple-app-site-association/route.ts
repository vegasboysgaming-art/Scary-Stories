/** Lets links such as the ones in confirmation emails open in the iPhone app. */
export function GET() {
  const id = process.env.APPLE_APP_ID;
  if (!id) return new Response("Not found", { status: 404 });
  return Response.json({ applinks: { details: [{ appIDs: [id], components: [{ "/": "/auth/*" }, { "/": "/share/*" }, { "/": "/home" }] }] }, webcredentials: { apps: [id] } });
}
