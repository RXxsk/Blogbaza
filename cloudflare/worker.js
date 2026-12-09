const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (url.pathname === "/api/health" && request.method === "GET") {
      if (!env.DB) {
        return json({
          success: false,
          message: "No se encontró el binding D1 DB",
        }, 500);
      }

      try {
        const result = await env.DB
          .prepare("SELECT 1 AS connected")
          .first();

        return json({
          success: result?.connected === 1,
          status: "ok",
          service: "blogbaza-api",
          database: "connected",
          timestamp: new Date().toISOString(),
        });
      } catch (error) {
        console.error(error);
        return json({
          success: false,
          message: "Error consultando D1",
        }, 503);
      }
    }

    return json({ success: false, error: "Ruta no encontrada" }, 404);
  },
};
