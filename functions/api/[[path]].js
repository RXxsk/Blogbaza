const WORKER_ORIGIN = "https://blogbaza-api.rxxsk8.workers.dev";

export async function onRequest({ request }) {
  const incomingUrl = new URL(request.url);
  const upstreamUrl = new URL(incomingUrl.pathname + incomingUrl.search, WORKER_ORIGIN);

  try {
    const upstreamRequest = new Request(upstreamUrl.toString(), request);
    return await fetch(upstreamRequest, { redirect: "manual" });
  } catch {
    return new Response(
      JSON.stringify({ success: false, error: "No se pudo conectar con la API de Blogbaza." }),
      {
        status: 502,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
          "Strict-Transport-Security": "max-age=31536000"
        }
      }
    );
  }
}
