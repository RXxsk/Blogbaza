const API_BASE = "https://blogbaza-api.rxxsk8.workers.dev";
const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
  "Strict-Transport-Security": "max-age=31536000"
};

const REPO_FALLBACK = "https://raw.githubusercontent.com/RXxsk/Blogbaza/version2/data/repos.json";
const EMULATOR_FALLBACK = "https://raw.githubusercontent.com/RXxsk/Blogbaza/version2/public/apis/emuladores.json";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function getItems(payload) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];
  for (const candidate of [payload.items, payload.data, payload.results, payload.repos, payload.emuladores]) {
    if (Array.isArray(candidate)) return candidate;
  }
  return [];
}

async function readJson(url) {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    cf: { cacheTtl: 120, cacheEverything: true }
  });
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response.json();
}

function hasUsableRepositoryImage(item) {
  return [
    item?.imageUrl,
    item?.bannerUrl,
    item?.coverUrl,
    item?.logoUrl,
    item?.avatar
  ].some((value) => Boolean(usableImage(value)));
}

function mergeRepositoryImageData(item, fallbackItem) {
  const merged = { ...fallbackItem, ...item };
  for (const field of ["imageUrl", "bannerUrl", "coverUrl", "logoUrl", "avatar"]) {
    merged[field] = usableImage(item?.[field]) || usableImage(fallbackItem?.[field]) ||
      item?.[field] || fallbackItem?.[field] || "";
  }
  return merged;
}

async function findRepository(id) {
  const sources = [
    { primary: API_BASE + "/api/repos", fallback: REPO_FALLBACK },
    { primary: API_BASE + "/api/emuladores", fallback: EMULATOR_FALLBACK }
  ];

  for (const source of sources) {
    let items = [];
    try {
      items = getItems(await readJson(source.primary));
    } catch {
      try {
        items = getItems(await readJson(source.fallback));
      } catch {
        items = [];
      }
    }
    const match = items.find((item) => String(item?._id ?? item?.id ?? "") === id);
    if (!match) continue;
    if (hasUsableRepositoryImage(match)) return match;

    // Si la API dinámica no incluye una imagen, recupera únicamente los campos
    // visuales del catálogo estático, sin reemplazar los datos actuales del elemento.
    try {
      const fallbackItems = getItems(await readJson(source.fallback));
      const fallbackMatch = fallbackItems.find((item) => String(item?._id ?? item?.id ?? "") === id);
      if (fallbackMatch) return mergeRepositoryImageData(match, fallbackMatch);
    } catch {}
    return match;
  }
  return null;
}

function usableImage(value) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : "";
  } catch {
    return "";
  }
}

export async function onRequest(context) {
  const requestUrl = new URL(context.request.url);
  const id = (requestUrl.searchParams.get("id") || "").trim();
  if (!id || id.length > 200) {
    return new Response("Falta el identificador de la publicación.", {
      status: 400,
      headers: { ...SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8" }
    });
  }

  const item = await findRepository(id);
  if (!item) {
    return new Response("No se encontró la publicación solicitada.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" }
    });
  }

  const title = String(item.titulo || item.title || "Publicación").trim();
  const category = String(item.categoria || item.category || item.categorySlug || "").trim().toLowerCase();
  const isEmulator = ["emuladores", "emulator", "emulators"].includes(category);
  const description = isEmulator
    ? "Mira este emulador: " + title + "."
    : String(item.descripcion || item.excerpt || item.extendedDesc || "Descubre esta publicación en El Tio Baza Blog.")
        .replace(/\\s+/g, " ").trim().slice(0, 300);
  const image = [
    item.imageUrl,
    item.bannerUrl,
    item.coverUrl,
    item.logoUrl,
    item.avatar
  ].map(usableImage).find(Boolean) || new URL("/banner/IMG-20260807-WA0001.jpg", requestUrl.origin).href;

  const canonicalUrl = requestUrl.href;
  const destination = new URL("/repos.html", requestUrl.origin);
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
<title>${safeTitle} | El Tio Baza Blog</title>
<meta name="description" content="${safeDescription}">
<meta name="theme-color" content="#107C10">
<meta name="msapplication-TileColor" content="#107C10">
<meta property="og:site_name" content="El Tio Baza Blog">
<meta property="og:type" content="website">
<meta property="og:url" content="${safeUrl}">
<meta property="og:title" content="${safeTitle}">
<meta property="og:description" content="${safeDescription}">
<meta property="og:image" content="${safeImage}">
<meta property="og:image:secure_url" content="${safeImage}">
<meta property="og:image:alt" content="${safeTitle}">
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
<p>Abriendo la publicación en El Tio Baza Blog…</p>
<a class="link" href="${safeDestination}">Ver publicación</a>
</main>
<script>window.location.replace(${JSON.stringify(destination.href)});</script>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=120, s-maxage=300",
      ...SECURITY_HEADERS
    }
  });
}
