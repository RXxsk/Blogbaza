const API_BASE = "https://blogbaza-api.rxxsk8.workers.dev";

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
  "Strict-Transport-Security": "max-age=31536000"
};

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function plainText(value) {
  return String(value ?? "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/p\s*>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function usableImage(value) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const parsed = new URL(value.trim());
    return ["https:", "http:"].includes(parsed.protocol) ? parsed.href : "";
  } catch {
    return "";
  }
}

function findNewsImage(item, origin) {
  const direct = [
    item?.coverUrl, item?.cover_image, item?.coverImage,
    item?.imageUrl, item?.image_url, item?.imagen, item?.image,
    item?.thumbnail, item?.thumbnail_url, item?.avatar
  ];
  for (const candidate of direct) {
    const image = usableImage(candidate);
    if (image) return image;
  }

  const queue = [
    item?.sourceImages, item?.sourceMedia, item?.media, item?.images,
    item?.photos, item?.mediaDetails, item?.entities?.media,
    item?.extended_entities?.media, item?.tweet?.mediaDetails,
    item?.tweet?.photos, item?.legacy?.extended_entities?.media,
    item?.data?.media, item?.attachments?.media
  ];
  const seen = new Set();
  while (queue.length) {
    const current = queue.shift();
    if (!current || typeof current !== "object" || seen.has(current)) continue;
    seen.add(current);
    if (Array.isArray(current)) {
      queue.push(...current);
      continue;
    }
    for (const key of ["url", "media_url_https", "media_url", "mediaUrl", "image_url", "imageUrl", "src", "secure_url", "original", "large", "full", "thumbnail_url", "thumbnailUrl", "image", "photo", "thumbnail", "preview_image", "previewImage"]) {
      const image = usableImage(current[key]);
      if (image) return image;
    }
    for (const value of Object.values(current)) {
      if (value && typeof value === "object") queue.push(value);
    }
  }
  return new URL("/banner/IMGnews.jpg", origin).href;
}

async function getNews(id) {
  const response = await fetch(API_BASE + "/api/noticias/" + encodeURIComponent(id), {
    headers: { Accept: "application/json" },
    cf: { cacheTtl: 60, cacheEverything: true }
  });
  if (!response.ok) return null;
  const payload = await response.json();
  return payload?.news || null;
}

export async function onRequest(context) {
  const requestUrl = new URL(context.request.url);
  const id = (requestUrl.searchParams.get("id") || "").trim();
  if (!id || id.length > 200) {
    return new Response("Falta el identificador de la noticia.", {
      status: 400,
      headers: { ...SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8" }
    });
  }

  let item;
  try {
    item = await getNews(id);
  } catch (error) {
    console.error("No se pudo recuperar la noticia para compartir:", error);
  }
  if (!item) {
    return new Response("No se encontró la noticia solicitada.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" }
    });
  }

  const title = plainText(item.titulo || item.title || "Noticia de Baza NEWS").slice(0, 180);
  const description = plainText(
    item.subtitulo || item.description || item.summary || item.resumen ||
    item.content || item.contenido || item.body || "Lee esta noticia en Baza NEWS."
  ).slice(0, 300);
  const image = findNewsImage(item, requestUrl.origin);
  const canonicalUrl = requestUrl.href;
  const destination = new URL("/noticias.html", requestUrl.origin);
  destination.searchParams.set("id", id);

  const safeTitle = escapeHtml(title);
  const safeDescription = escapeHtml(description);
  const safeImage = escapeHtml(image);
  const safeUrl = escapeHtml(canonicalUrl);
  const safeDestination = escapeHtml(destination.href);

  const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safeTitle} | Baza NEWS</title>
<meta name="description" content="${safeDescription}">
<meta name="theme-color" content="#107C10">
<meta property="og:site_name" content="Baza NEWS">
<meta property="og:type" content="article">
<meta property="og:url" content="${safeUrl}">
<meta property="og:title" content="${safeTitle}">
<meta property="og:description" content="${safeDescription}">
<meta property="og:image" content="${safeImage}">
<meta property="og:image:secure_url" content="${safeImage}">
<meta property="og:image:alt" content="${safeTitle}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${safeTitle}">
<meta name="twitter:description" content="${safeDescription}">
<meta name="twitter:image" content="${safeImage}">
<link rel="canonical" href="${safeUrl}">
<style>
:root{color-scheme:dark}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#101713;color:#f4fff4;font:16px system-ui,sans-serif}.card{width:min(520px,calc(100% - 40px));padding:28px;border:1px solid #107c10;border-top:4px solid #16a34a;border-radius:16px;background:#18221b;box-shadow:0 18px 50px #0008}h1{font-size:1.35rem;margin:0 0 10px}p{color:#c8d8cb;line-height:1.55}.link{display:inline-block;margin-top:12px;padding:11px 16px;border-radius:9px;background:#107c10;color:white;text-decoration:none;font-weight:700}
</style>
</head>
<body>
<main class="card">
<h1>${safeTitle}</h1>
<p>Abriendo la noticia en Baza NEWS…</p>
<a class="link" href="${safeDestination}">Leer noticia</a>
</main>
<script>window.location.replace(${JSON.stringify(destination.href)});</script>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=60, s-maxage=180",
      ...SECURITY_HEADERS
    }
  });
}
