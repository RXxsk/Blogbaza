// Cloudflare Pages Function: same-origin proxy for repository interactions.
// Forwards the Discord HttpOnly session cookie to the API Worker.
const WORKER_ORIGIN = "https://blogbaza-api.rxxsk8.workers.dev";

export async function onRequest({ request }) {
  const incoming = new URL(request.url);
  const target = new URL(incoming.pathname + incoming.search, WORKER_ORIGIN);
  const forwarded = new Request(target.toString(), request);
  const upstream = await fetch(new Request(forwarded, { redirect: "manual" }));

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: upstream.headers,
  });
}
