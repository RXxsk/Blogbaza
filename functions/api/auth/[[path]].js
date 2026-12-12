// Cloudflare Pages Function: proxy Discord OAuth through the Pages origin.
// This keeps the HttpOnly session cookie scoped to v2betabaza.pages.dev.
const WORKER_ORIGIN = "https://blogbaza-api.rxxsk8.workers.dev";

export async function onRequest({ request }) {
  const incoming = new URL(request.url);
  const target = new URL(incoming.pathname + incoming.search, WORKER_ORIGIN);
  const forwarded = new Request(target.toString(), request);
  const manualRedirect = new Request(forwarded, { redirect: "manual" });
  const upstream = await fetch(manualRedirect);

  // Preserve the Worker response, especially Location and Set-Cookie headers.
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: upstream.headers,
  });
}
