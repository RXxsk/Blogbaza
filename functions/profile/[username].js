export async function onRequest(context) {
  if (context.request.method !== "GET" && context.request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  // Sirve la vista existente sin cambiar la URL /profile/:username.
  return context.env.ASSETS.fetch(new URL("/u", context.request.url));
}
