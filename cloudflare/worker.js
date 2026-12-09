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

function parseContentRow(row) {
  try {
    const item = JSON.parse(row.payload_json);
    return {
      ...item,
      id: item.id || row.id,
      views: Number.isFinite(Number(item.views)) ? Number(item.views) : (row.views || 0),
    };
  } catch {
    return null;
  }
}

async function listContent(db, type, limit = 100) {
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 200);
  const result = await db.prepare(
    `SELECT id, payload_json, created_at, views
     FROM content
     WHERE type = ? AND published = 1
     ORDER BY COALESCE(created_at, '') DESC, id DESC
     LIMIT ?`
  ).bind(type, safeLimit).all();

  return (result.results || []).map(parseContentRow).filter(Boolean);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\\/+$/, "") || "/";

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (!env.DB) {
      return json({
        success: false,
        message: "No se encontró el binding D1 DB",
      }, 500);
    }

    try {
      if (path === "/api/health" && request.method === "GET") {
        const result = await env.DB.prepare("SELECT 1 AS connected").first();
        const tables = await env.DB.prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name"
        ).all();

        return json({
          success: result?.connected === 1,
          status: "ok",
          service: "blogbaza-api",
          database: "connected",
          tables: (tables.results || []).map((table) => table.name),
          timestamp: new Date().toISOString(),
        });
      }

      if (request.method === "GET") {
        const typeRoutes = {
          "/api/noticias": "news",
          "/api/posts": "post",
          "/api/videos": "video",
          "/api/repos": "resource",
        };

        if (typeRoutes[path]) {
          const items = await listContent(env.DB, typeRoutes[path], url.searchParams.get("limit"));
          return json(items);
        }

        if (path.startsWith("/api/posts/")) {
          const id = decodeURIComponent(path.slice("/api/posts/".length));
          if (!id || id.includes("/")) {
            return json({ success: false, error: "ID de publicación no válido" }, 400);
          }

          const row = await env.DB.prepare(
            "SELECT id, payload_json, views FROM content WHERE id = ? AND type = 'post' AND published = 1 LIMIT 1"
          ).bind(id).first();

          if (!row) {
            return json({ success: false, error: "Publicación no encontrada" }, 404);
          }

          const post = parseContentRow(row);
          return post ? json({ post }) : json({ success: false, error: "Contenido inválido" }, 500);
        }

        if (path === "/api/destacado") {
          const [noticias, posts, videos] = await Promise.all([
            listContent(env.DB, "news", 3),
            listContent(env.DB, "post", 100),
            listContent(env.DB, "video", 6),
          ]);

          const heroPost = posts.find((item) => item.destacado === true) || posts[0] || null;
          const postsDestacados = posts.filter((item) => item.destacado === true).slice(0, 3);
          return json({
            heroPost,
            noticias,
            postsDestacados: postsDestacados.length ? postsDestacados : posts.slice(0, 3),
            videosDestacados: videos,
          });
        }
      }

      return json({ success: false, error: "Ruta no encontrada" }, 404);
    } catch (error) {
      console.error("Blogbaza API error:", error);
      return json({
        success: false,
        error: "Error interno consultando Blogbaza",
      }, 500);
    }
  },
};
