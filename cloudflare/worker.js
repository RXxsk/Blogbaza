const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Setup-Key",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
  "Strict-Transport-Security": "max-age=31536000",
};

const TYPE_MAP = {
  noticias: "news",
  news: "news",
  posts: "post",
  post: "post",
  videos: "video",
  video: "video",
  repos: "resource",
  resources: "resource",
  resource: "resource",
};

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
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
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
  // Los repositorios históricos pueden estar guardados con los alias
  // "repos" o "repo". La API pública los unifica con el tipo actual "resource".
  const result = type === "resource"
    ? await db.prepare(
        `SELECT id, payload_json, created_at, views
         FROM content
         WHERE type IN ('resource', 'repos', 'repo') AND published = 1
         ORDER BY COALESCE(created_at, '') DESC, id DESC
         LIMIT ?`
      ).bind(safeLimit).all()
    : await db.prepare(
        `SELECT id, payload_json, created_at, views
         FROM content
         WHERE type = ? AND published = 1
         ORDER BY COALESCE(created_at, '') DESC, id DESC
         LIMIT ?`
      ).bind(type, safeLimit).all();
  return (result.results || []).map(parseContentRow).filter(Boolean);
}


function isBlockedPublicHostname(value) {
  const host = String(value || "").toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  const blockedSuffixes = [".localhost", ".local", ".internal", ".test", ".invalid", ".example", ".home.arpa", ".lan", ".corp", ".intranet", ".onion"];
  return !host || !host.includes(".") || host === "localhost" || host.includes(":") ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
    blockedSuffixes.some(suffix => host === suffix.slice(1) || host.endsWith(suffix));
}

function validatePublicPageUrl(value) {
  let parsed;
  try { parsed = new URL(String(value || "").trim()); } catch { throw new Error("El enlace no es válido."); }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password ||
      parsed.port || isBlockedPublicHostname(parsed.hostname)) {
    throw new Error("Solo se permiten enlaces web públicos HTTP o HTTPS.");
  }
  return parsed;
}

function decodeHtmlEntities(value) {
  return String(value || "")
    .replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)));
}

function getHtmlAttribute(tag, name) {
  const attributes = tag.matchAll(/([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g);
  for (const match of attributes) {
    if (match[1].toLowerCase() === name.toLowerCase()) {
      return decodeHtmlEntities(match[2] ?? match[3] ?? match[4] ?? "");
    }
  }
  return "";
}


function getXPostId(value) {
  let parsed;
  try { parsed = new URL(value); } catch { return ""; }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  if (!["x.com", "twitter.com", "mobile.twitter.com", "m.twitter.com"].includes(host)) return "";
  const match = parsed.pathname.match(/\/(?:[^/]+)\/status(?:es)?\/(\d+)/i);
  return match ? match[1] : "";
}

async function fetchXPostFullText(tweetId) {
  const token = (Number(tweetId) / 1e15 * Math.PI).toString(36).replace(/(0+|\.)/g, "");
  const endpoint = "https://cdn.syndication.twimg.com/tweet-result?id=" +
    encodeURIComponent(tweetId) + "&lang=es&token=" + encodeURIComponent(token);
  const response = await fetch(endpoint, {
    headers: {
      "Accept": "application/json",
      "User-Agent": "Mozilla/5.0 (compatible; BlogbazaNewsSync/1.0)"
    },
    signal: AbortSignal.timeout(10000),
    cf: { cacheTtl: 0, cacheEverything: false }
  });
  if (!response.ok) throw new Error("X no permitió consultar el texto completo (HTTP " + response.status + ").");
  const contentType = (response.headers.get("Content-Type") || "").toLowerCase();
  if (!contentType.includes("json")) throw new Error("X no devolvió los datos completos de la publicación.");
  const data = await readResponseJsonLimited(response, 2 * 1024 * 1024);
  if (!data || data.__typename === "TweetTombstone" || data.__typename === "TweetUnavailable") {
    throw new Error("La publicación no está disponible públicamente.");
  }
  return String(data.full_text || data.text || data.legacy?.full_text || data.legacy?.text || "").trim();
}

async function fetchXPostMedia(tweetId) {
  const token = (Number(tweetId) / 1e15 * Math.PI).toString(36).replace(/(0+|\.)/g, "");
  const endpoint = "https://cdn.syndication.twimg.com/tweet-result?id=" + encodeURIComponent(tweetId) + "&lang=es&token=" + encodeURIComponent(token);
  const response = await fetch(endpoint, { headers:{ "Accept":"application/json", "User-Agent":"Mozilla/5.0 (compatible; BlogbazaMediaFinder/1.0)" }, signal:AbortSignal.timeout(10000), cf:{cacheTtl:0,cacheEverything:false} });
  if (!response.ok) throw new Error("X no permitió consultar esa publicación (HTTP " + response.status + ").");
  if (!(response.headers.get("Content-Type") || "").toLowerCase().includes("json")) throw new Error("X no devolvió los datos multimedia.");
  const data = await readResponseJsonLimited(response, 2 * 1024 * 1024);
  if (!data || data.__typename === "TweetTombstone" || data.__typename === "TweetUnavailable") throw new Error("La publicación no está disponible públicamente.");
  const entries = [...(Array.isArray(data.mediaDetails) ? data.mediaDetails : []), ...(Array.isArray(data.quoted_tweet?.mediaDetails) ? data.quoted_tweet.mediaDetails : [])];
  const media = [], seen = new Set();
  const add = item => { if (item && (item.url || item.poster) && !seen.has(item.url || item.poster)) { seen.add(item.url || item.poster); media.push(item); } };
  for (const item of entries) {
    const type = String(item?.type || "").toLowerCase();
    const posterUrl = item?.media_url_https || item?.media_url || "";
    if (type === "photo") {
      try { const u = new URL(posterUrl || item.url); if (["http:","https:"].includes(u.protocol) && u.hostname.toLowerCase() === "pbs.twimg.com") add({type:"image",url:u.toString(),alt:"Imagen de publicación de X",source:"X"}); } catch {}
    } else if (type === "video" || type === "animated_gif") {
      const variants = Array.isArray(item.video_info?.variants) ? item.video_info.variants : [];
      const best = variants.filter(v => v.url && /mp4/i.test(v.content_type || "")).sort((a,b) => Number(b.bitrate || 0)-Number(a.bitrate || 0))[0];
      try {
        const v = best?.url ? new URL(best.url) : null;
        const p = posterUrl ? new URL(posterUrl) : null;
        if (v && ["http:","https:"].includes(v.protocol) && v.hostname.toLowerCase() === "video.twimg.com") add({type:"video",url:v.toString(),mimeType:"video/mp4",poster:p?.hostname.toLowerCase()==="pbs.twimg.com"?p.toString():"",alt:"Video de publicación de X",source:"X"});
        else if (p && p.hostname.toLowerCase()==="pbs.twimg.com") add({type:"video",url:"",poster:p.toString(),alt:"Video de publicación de X",source:"X"});
      } catch {}
    }
  }
  for (const photo of Array.isArray(data.photos)?data.photos:[]) {
    try { const u=new URL(photo?.url || ""); if (["http:","https:"].includes(u.protocol) && u.hostname.toLowerCase()==="pbs.twimg.com") add({type:"image",url:u.toString(),alt:"Imagen de publicación de X",source:"X"}); } catch {}
  }
  return {media,images:media.filter(x=>x.type==="image"),videos:media.filter(x=>x.type==="video"&&x.url),sourceUrl:"https://x.com/i/status/"+tweetId,source:"x",postText:String(data.full_text||data.text||data.legacy?.full_text||data.legacy?.text||"").trim()};
}
async function extractXPostImage(tweetId) {
  const result = await fetchXPostMedia(tweetId);
  if (!result.media.length) throw new Error("La publicación de X no contiene imágenes o videos accesibles.");
  return result;
}
function addExtractedImage(list, seen, rawUrl, baseUrl, alt, source) {
  if (!rawUrl || typeof rawUrl !== "string") return;
  let value = decodeHtmlEntities(rawUrl.trim())
    .replace(/\\u002f/gi, "/").replace(/\\\//g, "/")
    .replace(/\\u003a/gi, ":").replace(/\\u0026/gi, "&")
    .replace(/^["']|["']$/g, "");
  if (!value || /^(data:|blob:|javascript:|about:|mailto:)/i.test(value)) return;
  if (value.startsWith("//")) value = new URL(baseUrl).protocol + value;
  let parsed;
  try { parsed = new URL(value, baseUrl); } catch { return; }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) return;
  parsed.hash = "";
  const normalized = parsed.toString();
  if (seen.has(normalized)) return;
  seen.add(normalized);
  list.push({ url: normalized, alt: String(alt || "").replace(/\s+/g, " ").slice(0, 180), source });
}

function parseSrcset(value) {
  const input = String(value || "").trim();
  if (!input) return [];
  const results = [];
  // The URL token is read first, followed by its optional density/width descriptor.
  const pattern = /(?:^|,)\s*(https?:\/\/[^\s,]+|\/\/[^\s,]+|[^\s,]+)(?:\s+\d+(?:\.\d+)?[wx])?\s*(?=,|$)/gi;
  let match;
  while ((match = pattern.exec(input)) !== null) {
    const candidate = match[1].trim();
    if (candidate && !/^data:/i.test(candidate)) results.push(candidate);
  }
  return results;
}

function collectJsonImageCandidates(value, images, seen, baseUrl, parentKey = "") {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) collectJsonImageCandidates(item, images, seen, baseUrl, parentKey);
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    const normalizedKey = key.toLowerCase();
    const imageContext = /image|thumbnail|poster|photo|picture|media|cover|ogimage|featured|background/.test(normalizedKey);
    if (typeof child === "string" && imageContext) {
      addExtractedImage(images, seen, child, baseUrl, "", "Datos estructurados");
    } else if (child && typeof child === "object") {
      collectJsonImageCandidates(child, images, seen, baseUrl, key);
    }
  }
}

function extractJsonImageStrings(source, baseUrl, images, seen) {
  const scripts = source.match(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi) || [];
  for (const script of scripts) {
    const type = (getHtmlAttribute(script.slice(0, script.indexOf(">") + 1), "type") || "").toLowerCase();
    const body = script.replace(/^<script\b[^>]*>/i, "").replace(/<\/script\s*>$/i, "").trim();
    if (!body || body.length > 1500000) continue;
    if (type.includes("ld+json") || type.includes("json") || /__NEXT_DATA__|__NUXT__|initialState|initial-state/i.test(script.slice(0, 500))) {
      try {
        const parsed = JSON.parse(body.replace(/^<!--|-->$/g, "").trim());
        collectJsonImageCandidates(parsed, images, seen, baseUrl);
      } catch {
        const pairs = body.matchAll(/["']([^"'\n]{1,40}(?:image|thumbnail|poster|photo|picture|cover|media)[^"'\n]{0,30})["']\s*:\s*["']((?:https?:)?\\?\/\\?\/[^"']+)["']/gi);
        for (const match of pairs) addExtractedImage(images, seen, match[2], baseUrl, "", "Datos estructurados");
      }
    }
  }
}

async function extractPageImages(sourceUrl) {
  const tweetId = getXPostId(sourceUrl);
  if (tweetId) {
    const result = await extractXPostImage(tweetId);
    return {
      sourceUrl: result.sourceUrl,
      images: result.images.map((image) => ({ ...image, alt: result.postText || image.alt }))
    };
  }

  let current = validatePublicPageUrl(sourceUrl);
  let response;
  for (let attempt = 0; attempt < 4; attempt++) {
    response = await fetch(current.toString(), {
      redirect: "manual",
      headers: {
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "es-MX,es;q=0.9,en;q=0.8",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
      },
      signal: AbortSignal.timeout(15000)
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("Location");
      if (!location || attempt === 3) throw new Error("El sitio redirige demasiadas veces.");
      current = validatePublicPageUrl(new URL(location, current).toString());
      continue;
    }
    break;
  }
  if (!response?.ok) throw new Error("No se pudo leer la página (HTTP " + (response?.status || "desconocido") + ").");
  const contentType = (response.headers.get("Content-Type") || "").toLowerCase();
  if (contentType.startsWith("image/")) {
    return { sourceUrl: current.toString(), images: [{ url: current.toString(), alt: "Imagen directa", source: "URL" }] };
  }
  if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
    throw new Error("El enlace no contiene una página web compatible.");
  }
  const declaredLength = Number(response.headers.get("Content-Length") || 0);
  if (declaredLength > 4 * 1024 * 1024) throw new Error("La página es demasiado grande para analizarla.");
  const html = await readResponseTextLimited(response, 4 * 1024 * 1024);
  if (html.length > 4 * 1024 * 1024) throw new Error("La página es demasiado grande para analizarla.");

  const images = [];
  const seen = new Set();
  const tagPattern = /<([a-z][\w:-]*)\b[^>]*>/gi;
  const tags = [];
  let tagMatch;
  while ((tagMatch = tagPattern.exec(html)) !== null) tags.push({ name: tagMatch[1].toLowerCase(), raw: tagMatch[0] });

  // Resolve relative paths against a page-declared base URL when present.
  let baseUrl = current.toString();
  const baseTag = tags.find((tag) => tag.name === "base" && getHtmlAttribute(tag.raw, "href"));
  if (baseTag) {
    try { baseUrl = new URL(getHtmlAttribute(baseTag.raw, "href"), current).toString(); } catch {}
  }

  for (const { name, raw } of tags) {
    if (name === "meta") {
      const key = (getHtmlAttribute(raw, "property") || getHtmlAttribute(raw, "name") ||
        getHtmlAttribute(raw, "itemprop") || getHtmlAttribute(raw, "http-equiv")).toLowerCase();
      const content = getHtmlAttribute(raw, "content");
      if (/^(og:image(?::url|:secure_url)?|twitter:image(?::src)?|image|thumbnailurl|contenturl|msapplication-tileimage)$/.test(key) ||
          /(?:^|:)image(?::url|:secure_url)?$/.test(key)) {
        addExtractedImage(images, seen, content, baseUrl, getHtmlAttribute(raw, "alt"), "Metadatos");
      }
    }

    if (name === "img" || name === "amp-img" || name === "input") {
      const alt = getHtmlAttribute(raw, "alt") || getHtmlAttribute(raw, "title") || getHtmlAttribute(raw, "aria-label");
      const attrs = [...raw.matchAll(/([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)];
      for (const attr of attrs) {
        const key = attr[1].toLowerCase();
        const value = attr[2] ?? attr[3] ?? attr[4] ?? "";
        if (["src", "data-src", "data-original", "data-lazy-src", "data-url", "data-image", "data-fallback-src",
          "data-original-src", "data-echo", "data-lazy", "data-actualsrc", "data-ks-lazyload", "data-thumb",
          "data-thumbnail", "data-img", "data-large-image", "data-zoom-image", "data-hi-res-src"].includes(key) ||
          (key.startsWith("data-") && /(?:src|image|thumb|poster|original|lazy|zoom)/.test(key))) {
          addExtractedImage(images, seen, value, baseUrl, alt, key === "src" ? "IMG" : "Carga diferida");
        }
        if (["srcset", "data-srcset", "data-lazy-srcset", "data-original-srcset"].includes(key)) {
          for (const candidate of parseSrcset(value)) addExtractedImage(images, seen, candidate, baseUrl, alt, "SRCSET");
        }
        if (key === "style") {
          const cssUrls = value.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi);
          for (const css of cssUrls) addExtractedImage(images, seen, css[2], baseUrl, alt, "CSS");
        }
      }
    }

    if (name === "source") {
      const alt = getHtmlAttribute(raw, "alt") || "";
      for (const attr of ["src", "srcset", "data-srcset", "data-src"]) {
        const value = getHtmlAttribute(raw, attr);
        for (const candidate of attr.includes("srcset") ? parseSrcset(value) : [value]) {
          addExtractedImage(images, seen, candidate, baseUrl, alt, "PICTURE");
        }
      }
    }

    if (name === "video") {
      addExtractedImage(images, seen, getHtmlAttribute(raw, "poster"), baseUrl, "Miniatura de video", "VIDEO");
    }

    if (name === "link") {
      const rel = getHtmlAttribute(raw, "rel").toLowerCase().split(/\s+/);
      const href = getHtmlAttribute(raw, "href");
      if (rel.includes("image_src") || /preload/i.test(rel.join(" ")) && /image/i.test(getHtmlAttribute(raw, "as"))) {
        addExtractedImage(images, seen, href, baseUrl, "", "LINK");
      }
    }

    if (name === "svg") {
      // SVG itself is not an image URL; nested <image> elements are handled by the general scan below.
      continue;
    }
  }

  const imageTags = html.match(/<image\b[^>]*>/gi) || [];
  for (const tag of imageTags) {
    addExtractedImage(images, seen, getHtmlAttribute(tag, "href") || getHtmlAttribute(tag, "xlink:href"), baseUrl, "", "SVG");
  }

  const cssPattern = /(?:background(?:-image)?\s*:\s*|background-image\s*:\s*)url\(\s*(['"]?)(.*?)\1\s*\)/gi;
  let cssMatch;
  while ((cssMatch = cssPattern.exec(html)) !== null) {
    addExtractedImage(images, seen, cssMatch[2], baseUrl, "Imagen de fondo", "CSS");
    if (images.length >= 150) break;
  }

  // Inspect a small number of same-origin stylesheets for CSS background images.
  const styleSheetUrls = tags
    .filter(({ name, raw }) => name === "link" &&
      getHtmlAttribute(raw, "rel").toLowerCase().split(/\s+/).includes("stylesheet"))
    .map(({ raw }) => getHtmlAttribute(raw, "href"))
    .filter(Boolean)
    .slice(0, 4);
  const pageHost = new URL(current).hostname.toLowerCase();
  await Promise.allSettled(styleSheetUrls.map(async (href) => {
    if (images.length >= 150) return;
    let styleUrl;
    try {
      styleUrl = validatePublicPageUrl(new URL(href, baseUrl).toString());
      if (styleUrl.hostname.toLowerCase() !== pageHost) return;
      const styleResponse = await fetch(styleUrl.toString(), {
        redirect: "error",
        headers: { "Accept": "text/css,*/*;q=0.1", "User-Agent": "Mozilla/5.0 (compatible; BlogbazaImageFinder/1.0)" },
        signal: AbortSignal.timeout(6000)
      });
      if (!styleResponse.ok) return;
      const styleLength = Number(styleResponse.headers.get("Content-Length") || 0);
      if (styleLength > 700 * 1024) return;
      const cssText = await readResponseTextLimited(styleResponse, 700 * 1024);
      if (cssText.length > 700 * 1024) return;
      const urls = cssText.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi);
      for (const match of urls) {
        addExtractedImage(images, seen, match[2], styleUrl, "Imagen de hoja de estilos", "CSS externo");
        if (images.length >= 150) break;
      }
    } catch {}
  }));

  extractJsonImageStrings(html, baseUrl, images, seen);

  if (!images.length) {
    throw new Error("No encontramos imágenes accesibles. El sitio puede cargar sus imágenes con JavaScript, exigir cookies o bloquear consultas automáticas.");
  }
  return { sourceUrl: current.toString(), images: images.slice(0, 150) };
}
const EMULATION_REVIVAL_CATEGORIES = [
  {slug:"apps",name:"Apps"},{slug:"emulators",name:"Emulators"},{slug:"experimental-apps",name:"Experimental Apps"},
  {slug:"frontends",name:"Frontends"},{slug:"gzdoom-mods",name:"GZDoom Mods"},{slug:"media-apps",name:"Media Apps"},
  {slug:"ports",name:"Ports"},{slug:"utilities",name:"Utilities"}
];
function normalizeEmulationCategory(item) {
  const rawSlug=String(item?.categorySlug||"").trim().toLowerCase();
  const rawName=String(item?.category||"").trim().toLowerCase();
  let slug=(rawSlug||rawName.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")).replace(/[\s_]+/g,"-");
  const aliases={app:"apps",apps:"apps",application:"apps",emulator:"emulators",emulators:"emulators",experimental:"experimental-apps","experimental-app":"experimental-apps","experimental-apps":"experimental-apps",frontend:"frontends",frontends:"frontends",gzdoom:"gzdoom-mods","gzdoom-mod":"gzdoom-mods","gzdoom-mods":"gzdoom-mods",media:"media-apps","media-app":"media-apps","media-apps":"media-apps",port:"ports",ports:"ports",utility:"utilities",utilities:"utilities"};
  slug=aliases[slug]||slug;
  if(item?.isExperimental===true && ["apps","app","application"].includes(slug)) slug="experimental-apps";
  return EMULATION_REVIVAL_CATEGORIES.find(category=>category.slug===slug)||null;
}
async function getEmulatorCatalog() {
  const sourceUrl="https://emulationrevival.github.io/api/catalog.json";
  const upstream=await fetch(sourceUrl,{headers:{Accept:"application/json"},cf:{cacheTtl:300,cacheEverything:true}});
  if(!upstream.ok) throw new Error("No se pudo consultar el catálogo de Emulation Revival (HTTP "+upstream.status+")");
  const catalog=await readResponseJsonLimited(upstream, 5 * 1024 * 1024);
  const items=(Array.isArray(catalog.items)?catalog.items:[]).map(item=>{
    const category=normalizeEmulationCategory(item); if(!category) return null;
    const id=String(item.id||item.appId||"");
    return {id,titulo:item.title||"Sin título",title:item.title||"Sin título",categoria:category.slug==="emulators"?"emuladores":category.slug,category:category.slug==="emulators"?"emuladores":category.slug,categorySlug:category.slug,categoryLabel:category.name,tipo:category.slug==="emulators"?"emulador":category.slug,descripcion:item.description||"",version:item.version||"",fecha:item.releaseDate||"",firstReleaseDate:item.firstReleaseDate||"",releaseTag:item.releaseTag||"",desarrollador:(item.contributors?.developers||[]).map(person=>person.name).filter(Boolean).join(", "),by:(item.contributors?.porters||[]).map(person=>person.name).filter(Boolean).join(", "),maintainers:(item.contributors?.maintainers||[]).map(person=>person.name).filter(Boolean).join(", "),compatibilidad:item.compatibility||"",requisitos:Array.isArray(item.requirements)?item.requirements.join(" · "):(item.requirements||""),features:Array.isArray(item.features)?item.features.join(" · "):(item.features||""),downloads:Array.isArray(item.downloads)?item.downloads.filter(download=>download?.url).map(download=>({label:download.label||"Download",url:download.url})):[],downloadUrl:item.downloadUrl||item.downloads?.find(download=>download.url)?.url||"",setupGuideUrl:item.setupGuideUrl||"",tutorialUrl:item.tutorialUrl||"",releaseNotesUrl:item.releaseNotesUrl||"",previewUrl:item.previewUrl||"",webUrl:item.sourceCodeUrl||item.pageUrl||"",sourceUrl:item.sourceCodeUrl||item.pageUrl||"",imageUrl:item.imageUrl||"",logoUrl:item.imageUrl||"",bannerUrl:item.imageUrl||"",source:"Emulation Revival",sourcePage:item.pageUrl||"https://emulationrevival.github.io/xbox-dev-mode/"};
  }).filter(item=>item&&item.id&&item.title);
  return {source:sourceUrl,updatedAt:catalog.generatedAt||new Date().toISOString(),items};
}

const YOUTUBE_CHANNEL_ID = "UCdja-Nsn6r0PAznV1yfNLbA";
const YOUTUBE_CHANNEL_URL = "https://www.youtube.com/@tiobaza/videos";

function findJsonValue(source, key) {
  const match = source.match(new RegExp('"' + key + '"\s*:\s*"([^"]+)"'));
  return match ? match[1] : "";
}

function extractAssignedJson(source, variableName) {
  const marker = variableName + " =";
  const startAt = source.indexOf(marker);
  if (startAt < 0) return null;
  const start = source.indexOf("{", startAt + marker.length);
  if (start < 0) return null;
  let depth = 0, quoted = false, escaped = false;
  for (let i = start; i < source.length; i++) {
    const char = source[i];
    if (quoted) { if (escaped) escaped = false; else if (char === "\\") escaped = true; else if (char === '"' ) quoted = false; continue; }
    if (char === '"' ) quoted = true;
    else if (char === "{") depth++;
    else if (char === "}" && --depth === 0) { try { return JSON.parse(source.slice(start, i + 1)); } catch { return null; } }
  }
  return null;
}

function youtubeText(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (value.simpleText) return value.simpleText;
  if (Array.isArray(value.runs)) return value.runs.map((run) => run.text || "").join("");
  if (value.content) return youtubeText(value.content);
  return "";
}

function walkYoutube(value, callback) {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) { for (const entry of value) walkYoutube(entry, callback); return; }
  callback(value);
  for (const child of Object.values(value)) walkYoutube(child, callback);
}

function normalizeYoutubeVideos(data) {
  const found = new Map();
  walkYoutube(data, (node) => {
    const renderer = node.videoRenderer || node.gridVideoRenderer;
    if (renderer && renderer.videoId) {
      const badges = JSON.stringify(renderer.badges || []) + JSON.stringify(renderer.thumbnailOverlays || []);
      const liveMetadata = youtubeText(renderer.publishedTimeText) + " " + youtubeText(renderer.badge?.label);
      const live = /LIVE|EN VIVO|UPCOMING|ESTRENO/i.test(badges) || /STREAMED|TRANSMITID[OA]|EMITID[OA]\s+EN DIRECTO|TRANSMISIÓN EN DIRECTO/i.test(liveMetadata) || renderer.isLiveContent === true || !!renderer.upcomingEventData;
      if (!live) {
        const id = renderer.videoId;
        const title = youtubeText(renderer.title) || "Video de YouTube";
        const duration = youtubeText(renderer.lengthText || renderer.thumbnailOverlays?.[0]?.thumbnailOverlayTimeStatusRenderer?.text);
        const published = youtubeText(renderer.publishedTimeText);
        const thumbnail = renderer.thumbnail?.thumbnails?.slice(-1)[0]?.url || "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg";
        found.set(id, { id, youtubeId:id, titulo:title, title, autor:"Baza Gamer Blood", author:"Baza Gamer Blood", fecha:published, date:published, duracion:duration, duration, thumbnail, youtubeUrl:"https://www.youtube.com/watch?v=" + id, url:"https://www.youtube.com/watch?v=" + id });
      }
    }
    const lockup = node.lockupViewModel;
    if (lockup && lockup.contentId && !found.has(lockup.contentId)) {
      const id = lockup.contentId;
      const metadata = lockup.metadata?.lockupMetadataViewModel || {};
      const title = youtubeText(metadata.title) || youtubeText(lockup.title) || "";
      const details = JSON.stringify(metadata.metadata || {});
      const thumbnail = lockup.contentImage?.thumbnailViewModel?.image?.sources?.slice(-1)[0]?.url || "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg";
      const durationMatch = JSON.stringify(lockup.contentImage || {}).match(/"text":"(\d{1,2}:\d{2}(?::\d{2})?)"/);
      const duration = durationMatch ? durationMatch[1] : "";
      const publishedMatch = details.match(/(?:\d+\s+(?:second|minute|hour|day|week|month|year)s? ago|hace\s+\d+\s+(?:segundos?|minutos?|horas?|días?|semanas?|meses?|años?))/i);
      const published = publishedMatch ? publishedMatch[0] : "";
      const isLive = /\bLIVE\b|EN VIVO|STREAMED|TRANSMISIÓN EN DIRECTO/i.test(details);
      if (title && !isLive) found.set(id, { id, youtubeId:id, titulo:title, title, autor:"Baza Gamer Blood", author:"Baza Gamer Blood", fecha:published, date:published, duracion:duration, duration, thumbnail, youtubeUrl:"https://www.youtube.com/watch?v=" + id, url:"https://www.youtube.com/watch?v=" + id });
    }
  });
  return Array.from(found.values());
}

function findYoutubeContinuation(data) {
  let token = "";
  walkYoutube(data, (node) => {
    if (!token && node.continuationCommand?.token) token = node.continuationCommand.token;
    if (!token && node.nextContinuationData?.continuation) token = node.nextContinuationData.continuation;
    if (!token && node.reloadContinuationData?.continuation) token = node.reloadContinuationData.continuation;
  });
  return token;
}

async function getYoutubeVideoPage(continuation) {
  const pageResponse = await fetch(YOUTUBE_CHANNEL_URL, { headers: { "User-Agent":"Mozilla/5.0 (compatible; Blogbaza/1.0)", "Accept-Language":"es-MX,es;q=0.9,en;q=0.8" }, cf: { cacheTtl:900, cacheEverything:true } });
  if (!pageResponse.ok) throw new Error("YouTube respondió HTTP " + pageResponse.status);
  const html = await readResponseTextLimited(pageResponse, 5 * 1024 * 1024);
  const apiKey = findJsonValue(html, "INNERTUBE_API_KEY");
  const clientVersion = findJsonValue(html, "INNERTUBE_CLIENT_VERSION");
  const initialData = extractAssignedJson(html, "ytInitialData");
  if (!apiKey || !clientVersion || !initialData) throw new Error("YouTube no entregó los datos públicos de la pestaña Videos");
  let payload = initialData;
  if (continuation) {
    const context = { client: { clientName:"WEB", clientVersion, hl:"es", gl:"MX" } };
    const response = await fetch("https://www.youtube.com/youtubei/v1/browse?key=" + encodeURIComponent(apiKey), {
      method:"POST", headers:{ "Content-Type":"application/json", "Origin":"https://www.youtube.com", "Referer":YOUTUBE_CHANNEL_URL, "User-Agent":"Mozilla/5.0", "X-YouTube-Client-Name":"1", "X-YouTube-Client-Version":clientVersion },
      body:JSON.stringify({ context, continuation }), cf:{ cacheTtl:900, cacheEverything:true }
    });
    if (!response.ok) throw new Error("La paginación de YouTube respondió HTTP " + response.status);
    payload = await readResponseJsonLimited(response, 5 * 1024 * 1024);
  }
  return { items:normalizeYoutubeVideos(payload), continuation:findYoutubeContinuation(payload) || null, source:"youtube-public-web", channelId:YOUTUBE_CHANNEL_ID };
}

async function ensureEmulatorVisibilityTable(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS emulator_visibility (
    id TEXT PRIMARY KEY,
    visible INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  )`).run();
}

async function ensureEmulatorCategoryVisibilityTable(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS emulator_category_visibility (category_slug TEXT PRIMARY KEY, visible INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL)').run();
}

function bytesToBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function base64UrlToBytes(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function hmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function createToken(user, secret) {
  const now = Math.floor(Date.now() / 1000);
  const header = bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payload = bytesToBase64Url(new TextEncoder().encode(JSON.stringify({
    sub: user.id,
    username: user.username,
    role: user.role,
    iat: now,
    exp: now + 60 * 60 * 12,
  })));
  const unsigned = header + "." + payload;
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(secret), new TextEncoder().encode(unsigned));
  return unsigned + "." + bytesToBase64Url(new Uint8Array(signature));
}

async function verifyToken(token, secret) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  try {
    const valid = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(secret),
      base64UrlToBytes(parts[2]),
      new TextEncoder().encode(parts[0] + "." + parts[1])
    );
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(parts[1])));
    if (!payload.sub || !payload.exp || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
    key,
    256
  );
  return "pbkdf2$100000$" + bytesToBase64Url(salt) + "$" + bytesToBase64Url(new Uint8Array(bits));
}

async function verifyPassword(password, stored) {
  try {
    const [scheme, iterationsText, saltText, hashText] = stored.split("$");
    if (scheme !== "pbkdf2") return false;
    const iterations = Number(iterationsText);
    if (!Number.isInteger(iterations) || iterations !== 100000) return false;
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: base64UrlToBytes(saltText), iterations, hash: "SHA-256" },
      key,
      256
    );
    const actual = new Uint8Array(bits);
    const expected = base64UrlToBytes(hashText);
    if (actual.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
    return diff === 0;
  } catch {
    return false;
  }
}

async function readResponseBytesLimited(response, maxBytes) {
  const limit = Number(maxBytes);
  if (!response?.body || !Number.isSafeInteger(limit) || limit < 0) throw new Error('Respuesta upstream sin stream válido.');
  const declaredHeader = response.headers.get('Content-Length');
  if (declaredHeader !== null) {
    const declared = Number(declaredHeader);
    if (Number.isFinite(declared) && declared > limit) {
      try { await response.body.cancel(); } catch {}
      throw new Error('La respuesta upstream supera el tamaño permitido.');
    }
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!(value instanceof Uint8Array)) throw new Error('Chunk upstream no válido.');
      total += value.byteLength;
      if (total > limit) {
        try { await reader.cancel(); } catch {}
        throw new Error('La respuesta upstream supera el tamaño permitido.');
      }
      chunks.push(value);
    }
  } catch (error) {
    try { await reader.cancel(); } catch {}
    throw error;
  } finally {
    try { reader.releaseLock(); } catch {}
  }
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.byteLength; }
  return output;
}

async function readResponseTextLimited(response, maxBytes) {
  const bytes = await readResponseBytesLimited(response, maxBytes);
  return new TextDecoder().decode(bytes);
}

async function readResponseJsonLimited(response, maxBytes) {
  const text = await readResponseTextLimited(response, maxBytes);
  return JSON.parse(text);
}
async function readBody(request) {
  const body = await readBodyLimited(request, 1024 * 1024);
  return body?.__tooLarge ? null : body;
}
async function readBodyLimited(request, maxBytes) {
  const limit = Number(maxBytes);
  if (!Number.isSafeInteger(limit) || limit < 0) return null;
  const declaredHeader = request.headers.get("Content-Length");
  if (declaredHeader !== null) {
    const declared = Number(declaredHeader);
    if (Number.isFinite(declared) && declared > limit) return { __tooLarge: true };
  }
  if (!request.body) return null;

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let raw = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!(value instanceof Uint8Array)) {
        try { await reader.cancel(); } catch {}
        return null;
      }
      totalBytes += value.byteLength;
      if (totalBytes > limit) {
        try { await reader.cancel(); } catch {}
        return { __tooLarge: true };
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
    return JSON.parse(raw);
  } catch {
    try { await reader.cancel(); } catch {}
    return null;
  } finally {
    try { reader.releaseLock(); } catch {}
  }
}

async function ensureAdminTokenRevocationsTable(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS admin_token_revocations (
    token_hash TEXT PRIMARY KEY,
    expires_at INTEGER NOT NULL,
    revoked_at TEXT NOT NULL
  )`).run();
}

async function hashAdminToken(token) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return bytesToBase64Url(new Uint8Array(digest));
}

async function requireAdmin(request, env) {
  if (!env.AUTH_SECRET || !env.DB) return null;
  const token = readCookie(request, ADMIN_SESSION_COOKIE);
  if (!token || token.length > 4096) return null;
  const session = await verifyToken(token, env.AUTH_SECRET);
  // Las sesiones de Discord nunca deben autorizar rutas administrativas.
  if (!session || session.role !== "admin" || session.provider === "discord") return null;
  await ensureAdminTokenRevocationsTable(env.DB);
  const tokenHash = await hashAdminToken(token);
  const revoked = await env.DB.prepare("SELECT token_hash FROM admin_token_revocations WHERE token_hash=? LIMIT 1").bind(tokenHash).first();
  if (revoked) return null;
  return { ...session, tokenHash };
}

async function adminCount(db) {
  const row = await db.prepare("SELECT COUNT(*) AS total FROM admin_users").first();
  return Number(row?.total || 0);
}

async function consumeAdminLoginAttempt(db, request, username) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS admin_login_attempts (
    attempt_key TEXT PRIMARY KEY,
    window_started_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  )`).run();

  const clientIp = String(request.headers.get("CF-Connecting-IP") || "unknown").slice(0, 128);
  const normalizedUsername = String(username || "").trim().toLowerCase().slice(0, 128);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(clientIp + "|" + normalizedUsername)
  );
  const attemptKey = bytesToBase64Url(new Uint8Array(digest));
  const now = Math.floor(Date.now() / 1000);
  const windowSeconds = 15 * 60;

  await db.prepare("DELETE FROM admin_login_attempts WHERE updated_at < ?")
    .bind(now - 24 * 60 * 60).run();

  const row = await db.prepare(`INSERT INTO admin_login_attempts (attempt_key, window_started_at, attempts, updated_at)
    VALUES (?, ?, 1, ?)
    ON CONFLICT(attempt_key) DO UPDATE SET
      attempts = CASE WHEN admin_login_attempts.window_started_at <= ? THEN 1 ELSE admin_login_attempts.attempts + 1 END,
      window_started_at = CASE WHEN admin_login_attempts.window_started_at <= ? THEN excluded.window_started_at ELSE admin_login_attempts.window_started_at END,
      updated_at = excluded.updated_at
    RETURNING attempts, window_started_at`)
    .bind(attemptKey, now, now, now - windowSeconds, now - windowSeconds).first();

  return { attemptKey, attempts: Number(row?.attempts || 1), retryAfter: Math.max(1, Number(row?.window_started_at || now) + windowSeconds - now) };
}

async function clearAdminLoginAttempts(db, attemptKey) {
  if (!attemptKey) return;
  await db.prepare("DELETE FROM admin_login_attempts WHERE attempt_key = ?").bind(attemptKey).run();
}

 // DISCORD_AUTH_ROUTES_V1
const DISCORD_REDIRECT_URI = "https://v2betabaza.pages.dev/api/auth/discord/callback";
const BLOGBAZA_ORIGIN = "https://v2betabaza.pages.dev";
const DISCORD_SESSION_COOKIE = "bb_discord_session";
const DISCORD_STATE_COOKIE = "bb_discord_oauth_state";
const ADMIN_SESSION_COOKIE = "__Host-bb_admin_session";

function isTrustedAdminWrite(request) {
  const origin = request.headers.get("Origin");
  if (origin) return origin === BLOGBAZA_ORIGIN;
  return request.headers.get("Sec-Fetch-Site") === "same-origin";
}

function adminSessionCookie(token, maxAge = 60 * 60 * 12) {
  return [ADMIN_SESSION_COOKIE + "=" + token, "Path=/", "HttpOnly", "Secure", "SameSite=Lax", "Max-Age=" + maxAge].join("; ");
}

function isTrustedProfileWrite(request) {
  const origin = request.headers.get("Origin");
  if (origin) return origin === BLOGBAZA_ORIGIN;
  return request.headers.get("Sec-Fetch-Site") === "same-origin";
}

function readCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index >= 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return "";
}
function authCookie(name, value, options = {}) {
  const parts = [`${name}=${value}`, "Path=" + (options.path || "/"), "HttpOnly", "Secure", "SameSite=Lax"];
  if (options.maxAge !== undefined) parts.push("Max-Age=" + options.maxAge);
  return parts.join("; ");
}
function authRedirect(path, cookies = []) {
  const headers = new Headers({
    Location: BLOGBAZA_ORIGIN + path,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "SAMEORIGIN",
    "Strict-Transport-Security": "max-age=31536000"
  });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 302, headers });
}
async function createDiscordSession(user, secret) {
  const now = Math.floor(Date.now() / 1000);
  const header = bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payload = bytesToBase64Url(new TextEncoder().encode(JSON.stringify({
    sub: user.id, username: user.username, global_name: user.global_name || null,
    avatar: user.avatar || null, provider: "discord", iat: now, exp: now + 60 * 60 * 24 * 30
  })));
  const unsigned = header + "." + payload;
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(secret), new TextEncoder().encode(unsigned));
  return unsigned + "." + bytesToBase64Url(new Uint8Array(signature));
}
async function verifyDiscordSession(token, secret) {
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const valid = await crypto.subtle.verify("HMAC", await hmacKey(secret), base64UrlToBytes(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(parts[1])));
    if (payload.provider !== "discord" || !payload.sub || !payload.exp || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch { return null; }
}
async function ensureDiscordUsersTable(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS discord_users (
    discord_id TEXT PRIMARY KEY, username TEXT NOT NULL, global_name TEXT, avatar TEXT,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  )`).run();
}

async function ensureDiscordProfilesTable(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS discord_profiles (
    discord_id TEXT PRIMARY KEY,
    profile_username TEXT NOT NULL UNIQUE,
    avatar_url TEXT,
    banner_url TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`).run();
  const columns = await db.prepare("PRAGMA table_info(discord_profiles)").all();
  const names = new Set((columns.results || []).map(column => column.name));
  if (!names.has("id")) await db.prepare("ALTER TABLE discord_profiles ADD COLUMN id TEXT").run();
  await db.prepare("UPDATE discord_profiles SET id=? || lower(hex(randomblob(16))) WHERE id IS NULL OR id=''").bind("profile_").run();
  await db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_discord_profiles_public_id ON discord_profiles(id)").run();
}


async function ensureProfileCustomizationTable(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS discord_profile_customizations (discord_id TEXT PRIMARY KEY, status_text TEXT NOT NULL DEFAULT "", bio TEXT NOT NULL DEFAULT "", banner_color TEXT NOT NULL DEFAULT "#315f91", banner_gradient TEXT NOT NULL DEFAULT "#6686aa", banner_drawing TEXT NOT NULL DEFAULT "[]", accent_color TEXT NOT NULL DEFAULT "#107c10", socials_json TEXT NOT NULL DEFAULT "{}", visibility TEXT NOT NULL DEFAULT "public", avatar_adult INTEGER NOT NULL DEFAULT 0, banner_adult INTEGER NOT NULL DEFAULT 0, alias TEXT NOT NULL DEFAULT "", updated_at TEXT NOT NULL)').run();
  const columns = await db.prepare("PRAGMA table_info(discord_profile_customizations)").all();
  const names = new Set((columns.results || []).map(column => column.name));
  if (!names.has("status_expires_at")) await db.prepare("ALTER TABLE discord_profile_customizations ADD COLUMN status_expires_at TEXT").run();
  if (!names.has("status_duration")) await db.prepare("ALTER TABLE discord_profile_customizations ADD COLUMN status_duration TEXT NOT NULL DEFAULT 'never'").run();
  if (!names.has("banner_zoom")) await db.prepare("ALTER TABLE discord_profile_customizations ADD COLUMN banner_zoom REAL NOT NULL DEFAULT 1").run();
  if (!names.has("banner_position_x")) await db.prepare("ALTER TABLE discord_profile_customizations ADD COLUMN banner_position_x REAL NOT NULL DEFAULT 50").run();
  if (!names.has("banner_position_y")) await db.prepare("ALTER TABLE discord_profile_customizations ADD COLUMN banner_position_y REAL NOT NULL DEFAULT 50").run();
  if (!names.has("alias")) await db.prepare("ALTER TABLE discord_profile_customizations ADD COLUMN alias TEXT NOT NULL DEFAULT ''").run();
  for (const column of ["bio_visibility","status_visibility","socials_visibility","avatar_visibility","banner_visibility"]) {
    if (!names.has(column)) await db.prepare(`ALTER TABLE discord_profile_customizations ADD COLUMN ${column} TEXT NOT NULL DEFAULT 'public'`).run();
  }
  await db.prepare('CREATE TABLE IF NOT EXISTS profile_moderation_events (id TEXT PRIMARY KEY, discord_id TEXT NOT NULL, field_name TEXT NOT NULL, created_at TEXT NOT NULL, reason TEXT NOT NULL)').run();
}
function profileTextViolation(value) {
  const normalized = String(value || "").normalize("NFKC").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase().replace(/[0-9@]/g, c => ({"0":"o","1":"i","3":"e","4":"a","5":"s","7":"t","@":"a"}[c] || c)).replace(/[._-]+/g, " ");
  const blocked = ["pornografia","pornografico","pornografica","porn","porno","xxx","nsfw","nudes","desnudo","desnuda","desnudos","desnudas","desnudez","sexo","sexual","erotico","erotica","onlyfans","camgirl","prostitucion","prostituta","prostituto","putas","puta","puto","pene","vagina","verga","chingar","follar","masturbacion","orgasmo","escort"];
  return blocked.some(term => (" " + normalized.replace(/[^a-záéíóúñ]+/g, " ") + " ").includes(" " + term + " "));
}
function validateProfileSocials(value) {
  const input = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const allowed = {youtube:["youtube.com","youtu.be"],discord:["discord.com","discord.gg"],github:["github.com"],instagram:["instagram.com"],x:["x.com","twitter.com"],tiktok:["tiktok.com"],twitch:["twitch.tv"],facebook:["facebook.com"]};
  const result = {};
  for (const key of Object.keys(allowed)) {
    const raw = String(input[key] || "").trim(); if (!raw) continue;
    if (raw.length > 300) throw new Error("Uno de los enlaces sociales es demasiado largo.");
    let parsed; try { parsed = new URL(raw); } catch { throw new Error("Revisa los enlaces de tus redes sociales."); }
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || !allowed[key].some(domain => host === domain || host.endsWith("." + domain))) throw new Error("El enlace de " + key + " no pertenece a un dominio oficial permitido.");
    result[key] = parsed.toString();
  }
  return result;
}
function validateProfileColor(value, fallback) {
  const color = String(value || "").trim(); return /^#[0-9a-f]{6}$/i.test(color) ? color : fallback;
}

function validateProfileDrawing(value) {
  let drawing;
  try {
    drawing = typeof value === "string" ? JSON.parse(value || "[]") : (value || []);
  } catch {
    throw new Error("El dibujo del banner no tiene un formato válido.");
  }
  if (!Array.isArray(drawing) || drawing.length > 80) {
    throw new Error("El dibujo del banner supera el límite permitido.");
  }
  let totalPoints = 0;
  const normalized = drawing.map((stroke) => {
    if (!stroke || typeof stroke !== "object" || Array.isArray(stroke) ||
        !/^#[0-9a-f]{6}$/i.test(String(stroke.color || ""))) {
      throw new Error("Uno de los trazos del banner no es válido.");
    }
    const width = Number(stroke.width);
    if (!Number.isFinite(width) || width < 1 || width > 18 ||
        !Array.isArray(stroke.points) || stroke.points.length < 1) {
      throw new Error("Uno de los trazos del banner no es válido.");
    }
    totalPoints += stroke.points.length;
    if (totalPoints > 5000) throw new Error("El dibujo del banner contiene demasiados puntos.");
    const points = stroke.points.map((point) => {
      const x = Number(point?.x), y = Number(point?.y);
      if (!point || typeof point !== "object" || !Number.isFinite(x) || !Number.isFinite(y) ||
          x < 0 || x > 1 || y < 0 || y > 1) {
        throw new Error("El dibujo del banner contiene coordenadas no válidas.");
      }
      return { x, y };
    });
    return { color: String(stroke.color), width, points };
  });
  const serialized = JSON.stringify(normalized);
  if (serialized.length > 24000) throw new Error("El dibujo del banner supera el límite permitido.");
  return serialized;
}

function validateProfileImageUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (raw.length > 2048) throw new Error("El enlace de imagen es demasiado largo.");
  let parsed;
  try { parsed = new URL(raw); } catch { throw new Error("Introduce un enlace de imagen válido."); }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password ||
      (parsed.port && parsed.port !== "443") || isBlockedPublicHostname(parsed.hostname)) {
    throw new Error("Las imágenes deben usar un enlace HTTPS público y válido.");
  }
  return parsed.toString();
}

// REPO_INTERACTIONS_V1
async function ensureRepoInteractionTables(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS repo_hearts (
    repo_id TEXT NOT NULL, discord_id TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    PRIMARY KEY (repo_id, discord_id)
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS repo_votes (
    repo_id TEXT NOT NULL, discord_id TEXT NOT NULL, created_at TEXT NOT NULL,
    PRIMARY KEY (repo_id, discord_id)
  )`).run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_repo_hearts_active ON repo_hearts(repo_id, active)").run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_repo_votes_repo ON repo_votes(repo_id)").run();
}

async function consumeActionRateLimit(db, actorId, action, limit, windowSeconds) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS api_action_rate_limits (
    actor_id TEXT NOT NULL,
    action TEXT NOT NULL,
    window_start INTEGER NOT NULL,
    request_count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (actor_id, action)
  )`).run();
  const now = Math.floor(Date.now() / 1000);
  const windowStart = Math.floor(now / windowSeconds) * windowSeconds;
  const retryAfter = Math.max(1, windowStart + windowSeconds - now);
  const row = await db.prepare(`INSERT INTO api_action_rate_limits (actor_id, action, window_start, request_count)
    VALUES (?, ?, ?, 1)
    ON CONFLICT(actor_id, action) DO UPDATE SET
      window_start = excluded.window_start,
      request_count = CASE
        WHEN api_action_rate_limits.window_start = excluded.window_start
          THEN MIN(api_action_rate_limits.request_count + 1, ?)
        ELSE 1
      END
    RETURNING request_count`)
    .bind(String(actorId).slice(0, 200), String(action).slice(0, 60), windowStart, limit + 1)
    .first();
  return { allowed: Number(row?.request_count || 0) <= limit, retryAfter };
}

async function ensureRepoReportsTable(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS repo_reports (
    id TEXT PRIMARY KEY, repo_id TEXT NOT NULL, repo_title TEXT NOT NULL,
    discord_id TEXT NOT NULL, reason TEXT NOT NULL, details TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  )`).run();
  // Migra instalaciones antiguas cuya restricción impedía volver a reportar otro día.
  const indexes = await db.prepare("PRAGMA index_list(repo_reports)").all();
  let hasOldUniqueRule = false;
  for (const index of indexes.results || []) {
    if (!Number(index.unique)) continue;
    const safeName = String(index.name || "").replace(/'/g, "''");
    const columns = await db.prepare("PRAGMA index_info('" + safeName + "')").all();
    const names = (columns.results || []).map(column => column.name);
    if (names.length === 2 && names.includes("repo_id") && names.includes("discord_id")) { hasOldUniqueRule = true; break; }
  }
  if (hasOldUniqueRule) {
    await db.batch([
      db.prepare(`CREATE TABLE IF NOT EXISTS repo_reports_migration (
        id TEXT PRIMARY KEY, repo_id TEXT NOT NULL, repo_title TEXT NOT NULL, discord_id TEXT NOT NULL,
        reason TEXT NOT NULL, details TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open',
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      )`),
      db.prepare(`INSERT OR IGNORE INTO repo_reports_migration
        (id,repo_id,repo_title,discord_id,reason,details,status,created_at,updated_at)
        SELECT id,repo_id,repo_title,discord_id,reason,details,status,created_at,updated_at FROM repo_reports`),
      db.prepare("DROP TABLE repo_reports"),
      db.prepare("ALTER TABLE repo_reports_migration RENAME TO repo_reports")
    ]);
  }
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_repo_reports_status_created ON repo_reports(status, created_at DESC)").run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_repo_reports_user_day ON repo_reports(discord_id, created_at)").run();
  const dailyLimitsTable = await db.prepare("SELECT 1 AS found FROM sqlite_master WHERE type='table' AND name='repo_report_daily_limits' LIMIT 1").first();
  await db.prepare(`CREATE TABLE IF NOT EXISTS repo_report_daily_limits (
    discord_id TEXT NOT NULL, report_day TEXT NOT NULL, repo_id TEXT NOT NULL,
    PRIMARY KEY (discord_id, report_day, repo_id)
  )`).run();
  if (!dailyLimitsTable) {
    const priorReports = await db.prepare("SELECT discord_id,repo_id,created_at FROM repo_reports").all();
    const reservations = (priorReports.results || []).map(row => {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit"
      }).formatToParts(new Date(row.created_at));
      const day = Object.fromEntries(parts.map(part => [part.type, part.value]));
      return db.prepare("INSERT OR IGNORE INTO repo_report_daily_limits (discord_id,report_day,repo_id) VALUES (?,?,?)")
        .bind(row.discord_id, day.year + "-" + day.month + "-" + day.day, row.repo_id);
    });
    for (let offset = 0; offset < reservations.length; offset += 100) {
      await db.batch(reservations.slice(offset, offset + 100));
    }
  }
}

async function ensureSupportTables(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS site_notifications (
    id TEXT PRIMARY KEY, discord_id TEXT NOT NULL, type TEXT NOT NULL, title TEXT NOT NULL,
    message TEXT NOT NULL, url TEXT NOT NULL DEFAULT '', ticket_id TEXT, notice_id TEXT, report_id TEXT,
    read_at TEXT, created_at TEXT NOT NULL, expires_at TEXT
  )`).run();
  try { await db.prepare("ALTER TABLE site_notifications ADD COLUMN report_id TEXT").run(); } catch { /* La columna ya existe. */ }
  await db.prepare(`CREATE TABLE IF NOT EXISTS report_tickets (
    id TEXT PRIMARY KEY, report_id TEXT NOT NULL UNIQUE, discord_id TEXT NOT NULL,
    subject TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL, closed_at TEXT
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS report_ticket_messages (
    id TEXT PRIMARY KEY, ticket_id TEXT NOT NULL, sender_type TEXT NOT NULL,
    sender_id TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS report_ticket_typing (
    ticket_id TEXT NOT NULL, sender_type TEXT NOT NULL, updated_at TEXT NOT NULL,
    PRIMARY KEY(ticket_id,sender_type)
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS admin_notices (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, message TEXT NOT NULL, url TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL, expires_at TEXT NOT NULL
  )`).run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_site_notifications_user_created ON site_notifications(discord_id,created_at DESC)").run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_site_notifications_ticket ON site_notifications(ticket_id)").run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_site_notifications_expires ON site_notifications(expires_at)").run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_admin_notices_expiry ON admin_notices(expires_at)").run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_ticket_messages_sender_rate ON report_ticket_messages(ticket_id,sender_type,sender_id,created_at)").run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket_created ON report_ticket_messages(ticket_id,created_at)").run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_report_tickets_user_status ON report_tickets(discord_id,status,updated_at DESC)").run();
}
async function createSiteNotification(db, v) {
  await db.prepare(`INSERT INTO site_notifications
    (id,discord_id,type,title,message,url,ticket_id,notice_id,report_id,created_at,expires_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`).bind(
      crypto.randomUUID(),String(v.discordId),String(v.type),String(v.title).slice(0,120),
      String(v.message).slice(0,1600),String(v.url||"").slice(0,500),
      v.ticketId||null,v.noticeId||null,v.reportId||null,new Date().toISOString(),
      v.expiresAt||new Date(Date.now()+90*86400000).toISOString()
    ).run();
}
async function cleanupSupportData(db) {
  const now=new Date().toISOString();
  await db.prepare("DELETE FROM site_notifications WHERE expires_at IS NOT NULL AND expires_at<=?").bind(now).run();
  await db.prepare("DELETE FROM admin_notices WHERE expires_at<=?").bind(now).run();
}

function validInteractionRepoId(value) {
  const id = String(value || "").trim();
  return id.length > 0 && id.length <= 180 && /^[a-zA-Z0-9._:-]+$/.test(id) ? id : "";
}
async function getRepoInteractionSummary(db, ids, discordId) {
  if (!ids.length) return {};
  const placeholders = ids.map(() => "?").join(",");
  const [hearts, votes, mineHearts, mineVotes] = await Promise.all([
    db.prepare(`SELECT repo_id, COUNT(*) AS total FROM repo_hearts WHERE active = 1 AND repo_id IN (${placeholders}) GROUP BY repo_id`).bind(...ids).all(),
    db.prepare(`SELECT repo_id, COUNT(*) AS total FROM repo_votes WHERE repo_id IN (${placeholders}) GROUP BY repo_id`).bind(...ids).all(),
    discordId ? db.prepare(`SELECT repo_id FROM repo_hearts WHERE active = 1 AND discord_id = ? AND repo_id IN (${placeholders})`).bind(discordId, ...ids).all() : Promise.resolve({ results: [] }),
    discordId ? db.prepare(`SELECT repo_id FROM repo_votes WHERE discord_id = ? AND repo_id IN (${placeholders})`).bind(discordId, ...ids).all() : Promise.resolve({ results: [] })
  ]);
  const heartCounts = new Map((hearts.results || []).map(row => [row.repo_id, Number(row.total) || 0]));
  const voteCounts = new Map((votes.results || []).map(row => [row.repo_id, Number(row.total) || 0]));
  const liked = new Set((mineHearts.results || []).map(row => row.repo_id));
  const voted = new Set((mineVotes.results || []).map(row => row.repo_id));
  return Object.fromEntries(ids.map(id => [id, {
    hearts: heartCounts.get(id) || 0, votes: voteCounts.get(id) || 0,
    hearted: liked.has(id), voted: voted.has(id)
  }]));
}

async function handleDiscordAuth(request, env, path) {
  const clearState = authCookie(DISCORD_STATE_COOKIE, "", { path: "/api/auth/discord", maxAge: 0 });
  const clearSession = authCookie(DISCORD_SESSION_COOKIE, "", { maxAge: 0 });

  if (path === "/api/auth/discord/start" && request.method === "GET") {
    if (!env.DISCORD_CLIENT_ID || !env.DISCORD_CLIENT_SECRET || !env.AUTH_SECRET) {
      return json({ success: false, error: "La autenticación de Discord no está configurada completamente." }, 503);
    }
    const state = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
    const authorize = new URL("https://discord.com/oauth2/authorize");
    authorize.searchParams.set("client_id", env.DISCORD_CLIENT_ID);
    authorize.searchParams.set("response_type", "code");
    authorize.searchParams.set("redirect_uri", DISCORD_REDIRECT_URI);
    authorize.searchParams.set("scope", "identify");
    authorize.searchParams.set("state", state);
    const headers = new Headers({
      Location: authorize.toString(),
      "Cache-Control": "no-store",
      "Strict-Transport-Security": "max-age=31536000"
    });
    headers.append("Set-Cookie", authCookie(DISCORD_STATE_COOKIE, state, { path: "/api/auth/discord", maxAge: 600 }));
    return new Response(null, { status: 302, headers });
  }

  if (path === "/api/auth/discord/callback" && request.method === "GET") {
    const url = new URL(request.url);
    const code = url.searchParams.get("code") || "";
    const state = url.searchParams.get("state") || "";
    const savedState = readCookie(request, DISCORD_STATE_COOKIE);
    if (url.searchParams.get("error")) return authRedirect("/repos.html?discord=cancelled", [clearState]);
    if (!code || !state || !savedState || state !== savedState) return authRedirect("/repos.html?discord=state_error", [clearState]);
    if (!env.DISCORD_CLIENT_ID || !env.DISCORD_CLIENT_SECRET || !env.AUTH_SECRET) return authRedirect("/repos.html?discord=config_error", [clearState]);

    const tokenResponse = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: env.DISCORD_CLIENT_ID, client_secret: env.DISCORD_CLIENT_SECRET,
        grant_type: "authorization_code", code, redirect_uri: DISCORD_REDIRECT_URI
      })
    });
    if (!tokenResponse.ok) {
      console.error("Discord OAuth token exchange failed:", tokenResponse.status);
      return authRedirect("/repos.html?discord=token_error", [clearState]);
    }
    const tokenData = await tokenResponse.json();
    if (!tokenData.access_token || tokenData.token_type?.toLowerCase() !== "bearer") return authRedirect("/repos.html?discord=token_error", [clearState]);

    const identityResponse = await fetch("https://discord.com/api/users/@me", {
      headers: { Authorization: "Bearer " + tokenData.access_token }
    });
    if (!identityResponse.ok) {
      console.error("Discord identity lookup failed:", identityResponse.status);
      return authRedirect("/repos.html?discord=identity_error", [clearState]);
    }
    const discordUser = await identityResponse.json();
    if (!/^\d{17,20}$/.test(String(discordUser.id || "")) || !discordUser.username) return authRedirect("/repos.html?discord=identity_error", [clearState]);

    await ensureDiscordUsersTable(env.DB);
    const now = new Date().toISOString();
    await env.DB.prepare(`INSERT INTO discord_users (discord_id, username, global_name, avatar, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(discord_id) DO UPDATE SET username=excluded.username, global_name=excluded.global_name,
      avatar=excluded.avatar, updated_at=excluded.updated_at`).bind(
      String(discordUser.id), String(discordUser.username).slice(0, 100),
      discordUser.global_name ? String(discordUser.global_name).slice(0, 100) : null,
      discordUser.avatar ? String(discordUser.avatar).slice(0, 255) : null, now, now
    ).run();

    const session = await createDiscordSession({
      id: String(discordUser.id), username: String(discordUser.username),
      global_name: discordUser.global_name || null, avatar: discordUser.avatar || null
    }, env.AUTH_SECRET);
    return authRedirect("/repos.html?discord=connected", [
      clearState, authCookie(DISCORD_SESSION_COOKIE, session, { maxAge: 60 * 60 * 24 * 30 })
    ]);
  }

  if (path === "/api/auth/discord/me" && request.method === "GET") {
    const session = await verifyDiscordSession(readCookie(request, DISCORD_SESSION_COOKIE), env.AUTH_SECRET);
    if (!session) return json({ success: false, authenticated: false }, 401);
    let profile = null;
    if (env.DB) {
      await ensureDiscordProfilesTable(env.DB);
      await ensureProfileCustomizationTable(env.DB);
      const row = await env.DB.prepare("SELECT p.profile_username,p.avatar_url,p.banner_url,c.avatar_adult,c.banner_adult FROM discord_profiles p LEFT JOIN discord_profile_customizations c ON c.discord_id=p.discord_id WHERE p.discord_id = ?")
        .bind(String(session.sub)).first();
      profile = {
        username: row?.profile_username || session.username,
        avatarUrl: Number(row?.avatar_adult) ? "" : (row?.avatar_url || ""),
        bannerUrl: Number(row?.banner_adult) ? "" : (row?.banner_url || "")
      };
    }
    return json({ success: true, authenticated: true, user: {
      id: session.sub, username: session.username, globalName: session.global_name,
      avatar: session.avatar, provider: "discord", profile
    }});
  }
  if (path.startsWith("/api/profiles/") && request.method === "POST" && path.endsWith("/image-download")) {
    if (!env.DB) return json({success:false,error:"La base de datos no está disponible."},503);
    let username = "";
    try { username = decodeURIComponent(path.slice("/api/profiles/".length, -"/image-download".length)); } catch {}
    if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) return json({success:false,error:"Perfil no encontrado."},404);
    const body = await readBody(request);
    const kind = body?.kind === "avatar" ? "avatar" : body?.kind === "banner" ? "banner" : "";
    if (!kind) return json({success:false,error:"Tipo de imagen no válido."},400);
    const row = await env.DB.prepare("SELECT p.discord_id,p.avatar_url,p.banner_url,u.avatar AS discord_avatar,c.visibility,c.avatar_adult,c.banner_adult,c.avatar_visibility,c.banner_visibility FROM discord_profiles p LEFT JOIN discord_users u ON u.discord_id=p.discord_id LEFT JOIN discord_profile_customizations c ON c.discord_id=p.discord_id WHERE lower(p.profile_username)=lower(?) LIMIT 1").bind(username).first();
    if (!row || row.visibility === "private") return json({success:false,error:"Perfil no disponible."},404);
    const isAvatar = kind === "avatar";
    const isAdult = Number(isAvatar ? row.avatar_adult : row.banner_adult) === 1;
    const fieldVisibility = isAvatar ? row.avatar_visibility : row.banner_visibility;
    if (fieldVisibility === "private") return json({success:false,error:"Esta imagen es privada."},403);
    if (isAdult && body?.consent !== true) return json({success:false,error:"Debes confirmar que deseas acceder a esta imagen +18."},403);
    const discordAvatarUrl = row.discord_avatar ? "https://cdn.discordapp.com/avatars/" + encodeURIComponent(String(row.discord_id)) + "/" + encodeURIComponent(String(row.discord_avatar)) + (String(row.discord_avatar).startsWith("a_") ? ".gif" : ".png") + "?size=256" : "";
    let imageUrl = isAvatar ? (row.avatar_url || discordAvatarUrl) : (row.banner_url || "");
    try { imageUrl = validateProfileImageUrl(imageUrl); }
    catch { return json({success:false,error:"El enlace de la imagen no es válido."},400); }
    if (!imageUrl) return json({success:false,error:"No hay una imagen disponible para descargar."},404);
    let upstream = null;
    let targetUrl = imageUrl;
    for (let redirectCount = 0; redirectCount <= 4; redirectCount++) {
      try {
        upstream = await fetch(targetUrl,{
          headers:{Accept:"image/avif,image/webp,image/apng,image/svg+xml,image/*;q=0.8"},
          redirect:"manual",
          signal:AbortSignal.timeout(15000)
        });
      } catch {
        return json({success:false,error:"El servidor de imágenes tardó demasiado o interrumpió la conexión."},502);
      }
      if (![301,302,303,307,308].includes(upstream.status)) break;
      const location = upstream.headers.get("Location");
      if (!location || redirectCount === 4) return json({success:false,error:"El servidor de imágenes devolvió una redirección no válida."},502);
      try { targetUrl = validateProfileImageUrl(new URL(location,targetUrl).toString()); }
      catch { return json({success:false,error:"La redirección de la imagen no es segura."},502); }
    }
    if (!upstream || !upstream.ok) return json({success:false,error:"El servidor de imágenes no permitió obtener el archivo."},502);
    const contentType = String(upstream.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
    if (!contentType.startsWith("image/")) return json({success:false,error:"El enlace no devolvió un archivo de imagen."},502);
    const declaredLength = Number(upstream.headers.get("Content-Length") || 0);
    const maxBytes = 15 * 1024 * 1024;
    if (declaredLength > maxBytes) return json({success:false,error:"La imagen supera el límite de descarga de 15 MB."},413);
    const reader = upstream.body?.getReader();
    if (!reader) return json({success:false,error:"No se pudo leer el archivo de imagen."},502);
    const chunks = [];
    let totalBytes = 0;
    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        totalBytes += part.value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          return json({success:false,error:"La imagen supera el límite de descarga de 15 MB."},413);
        }
        chunks.push(part.value);
      }
    } catch {
      return json({success:false,error:"La descarga de la imagen se interrumpió."},502);
    }
    const extension = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : contentType.includes("gif") ? "gif" : contentType.includes("svg") ? "svg" : contentType.includes("avif") ? "avif" : contentType.includes("jpeg") ? "jpg" : "img";
    const filename = "blogbaza-" + kind + "." + extension;
    return new Response(new Blob(chunks,{type:contentType}),{status:200,headers:{
      "Content-Type":contentType,
      "Content-Disposition":'attachment; filename="' + filename + '"',
      "Content-Length":String(totalBytes),
      "Cache-Control":"no-store"
    }});
  }
  if (path.startsWith("/api/profiles/") && request.method === "POST" && path.endsWith("/banner")) {
    if (!env.DB) return json({success:false,error:"La base de datos no está disponible."},503);
    let username = "";
    try { username = decodeURIComponent(path.slice("/api/profiles/".length, -"/banner".length)); } catch {}
    if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) return json({success:false,error:"Perfil no encontrado."},404);
    const body = await readBody(request);
    if (body?.consent !== true) return json({success:false,error:"Debes confirmar que deseas ver el banner marcado como +18."},400);
    // Las tablas se preparan al habilitar/guardar el perfil; evitar repetir migraciones
    // en cada autorización de contenido +18.
    const row = await env.DB.prepare("SELECT p.discord_id,p.banner_url,p.avatar_url,u.avatar AS discord_avatar,c.visibility,c.banner_adult,c.banner_visibility,c.avatar_adult,c.avatar_visibility FROM discord_profiles p LEFT JOIN discord_users u ON u.discord_id=p.discord_id LEFT JOIN discord_profile_customizations c ON c.discord_id=p.discord_id WHERE lower(p.profile_username)=lower(?) LIMIT 1").bind(username).first();
    if (!row || row.visibility === "private") return json({success:false,error:"Perfil no disponible."},404);
    const showBanner = Number(row.banner_adult) && row.banner_visibility !== "private";
    const showAvatar = Number(row.avatar_adult) && row.avatar_visibility !== "private";
    if (!showBanner && !showAvatar) return json({success:false,error:"Este perfil no tiene contenido +18 disponible."},409);
    const discordAvatarUrl = row.discord_avatar ? "https://cdn.discordapp.com/avatars/" + encodeURIComponent(String(row.discord_id)) + "/" + encodeURIComponent(String(row.discord_avatar)) + (String(row.discord_avatar).startsWith("a_") ? ".gif" : ".png") + "?size=256" : "";
    return json({success:true,bannerUrl:showBanner ? (row.banner_url || "") : "",avatarUrl:showAvatar ? (row.avatar_url || discordAvatarUrl) : ""});
  }
  if (path.startsWith("/api/profiles/") && request.method === "GET") {
    if (!env.DB) return json({ success:false, error:"La base de datos no está disponible." }, 503);
    let username = ""; try { username = decodeURIComponent(path.slice("/api/profiles/".length)); } catch {}
    if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) return json({ success:false, error:"Perfil no encontrado." }, 404);
    // Las tablas de perfiles se preparan al habilitar/guardar el perfil; no repetir migraciones en cada visita pública.
    await ensureDiscordUsersTable(env.DB);
    const row = await env.DB.prepare("SELECT p.discord_id,p.profile_username,p.avatar_url,p.banner_url,du.avatar AS discord_avatar,c.status_text,c.status_expires_at,c.bio,c.banner_color,c.banner_gradient,c.banner_drawing,c.banner_zoom,c.banner_position_x,c.banner_position_y,c.accent_color,c.socials_json,c.visibility,c.avatar_adult,c.banner_adult,c.alias,c.bio_visibility,c.status_visibility,c.socials_visibility,c.avatar_visibility,c.banner_visibility FROM discord_profiles p LEFT JOIN discord_users du ON du.discord_id=p.discord_id LEFT JOIN discord_profile_customizations c ON c.discord_id=p.discord_id WHERE lower(p.profile_username)=lower(?) LIMIT 1").bind(username).first();
    if (!row) return json({ success:false, error:"Perfil no encontrado." }, 404);
    if (row.visibility === "private") return json({ success:false, code:"PROFILE_PRIVATE", error:"Este perfil es privado." }, 403);
    const expired = row.status_expires_at && Date.parse(row.status_expires_at) <= Date.now();
    if (expired) await env.DB.prepare("UPDATE discord_profile_customizations SET status_text='',status_expires_at=NULL,status_duration='never' WHERE discord_id=?").bind(row.discord_id).run();
    let socials = {}; try { socials = JSON.parse(row.socials_json || "{}"); } catch {}
    const discordAvatarUrl = row.discord_avatar
      ? "https://cdn.discordapp.com/avatars/" + encodeURIComponent(String(row.discord_id)) + "/" + encodeURIComponent(String(row.discord_avatar)) + (String(row.discord_avatar).startsWith("a_") ? ".gif" : ".png") + "?size=256"
      : "";
    return json({ success:true, profile:{ username:row.profile_username, alias:row.alias || "", avatarUrl:Number(row.avatar_adult) || row.avatar_visibility === "private" ? "" : (row.avatar_url || discordAvatarUrl), bannerUrl:Number(row.banner_adult) || row.banner_visibility === "private" ? "" : (row.banner_url || ""),
      bannerPreviewUrl:Number(row.banner_adult) && row.banner_visibility !== "private" ? (row.banner_url || "") : "", status:row.status_visibility === "private" || expired ? "" : (row.status_text || ""), statusExpiresAt:row.status_visibility === "private" || expired ? null : (row.status_expires_at || null), bio:row.bio_visibility === "private" ? "" : (row.bio || ""), bannerColor:row.banner_color || "#315f91", bannerGradient:row.banner_gradient || "#6686aa", bannerDrawing:row.banner_visibility === "private" ? "[]" : (row.banner_drawing || "[]"), bannerZoom:Math.min(2,Math.max(1,row.banner_zoom == null ? 1 : Number(row.banner_zoom))), bannerPositionX:Math.min(100,Math.max(0,row.banner_position_x == null ? 50 : Number(row.banner_position_x))), bannerPositionY:Math.min(100,Math.max(0,row.banner_position_y == null ? 50 : Number(row.banner_position_y))), accentColor:row.accent_color || "#107c10", socials:row.socials_visibility === "private" ? {} : socials, bioPrivate:row.bio_visibility === "private", avatarAdult:Boolean(row.avatar_adult), bannerAdult:row.banner_visibility === "private" ? false : Boolean(row.banner_adult) } });
  }
  if (path === "/api/auth/profile/status" && request.method === "DELETE") {
    const session = await verifyDiscordSession(readCookie(request, DISCORD_SESSION_COOKIE), env.AUTH_SECRET);
    if (!session) return json({ success:false, authenticated:false, error:"Inicia sesión para eliminar tu estado." }, 401);
    if (!isTrustedProfileWrite(request)) return json({ success:false, error:"Origen no permitido." }, 403);
    if (!env.DB) return json({ success:false, error:"La base de datos no está disponible." }, 503);
    await ensureProfileCustomizationTable(env.DB);
    await env.DB.prepare("UPDATE discord_profile_customizations SET status_text='',status_expires_at=NULL,status_duration='never',updated_at=? WHERE discord_id=?")
      .bind(new Date().toISOString(),String(session.sub)).run();
    return json({success:true,status:"",statusExpiresAt:null,statusDuration:"never"});
  }
  if (path === "/api/auth/profile/enable" && request.method === "POST") {
    const session = await verifyDiscordSession(readCookie(request, DISCORD_SESSION_COOKIE), env.AUTH_SECRET);
    if (!session) return json({ success:false, authenticated:false, error:"Inicia sesión con Discord para habilitar tu perfil." }, 401);
    if (!isTrustedProfileWrite(request)) return json({ success:false, error:"Origen no permitido." }, 403);
    if (!env.DB) return json({ success:false, error:"La base de datos no está disponible." }, 503);
    await ensureDiscordProfilesTable(env.DB);
    await ensureProfileCustomizationTable(env.DB);
    const discordId = String(session.sub);
    const existing = await env.DB.prepare("SELECT id,profile_username FROM discord_profiles WHERE discord_id=? LIMIT 1").bind(discordId).first();
    if (existing) return json({success:true,enabled:true,profileId:existing.id,username:existing.profile_username,alreadyEnabled:true});
    let username = String(session.username || "").trim().replace(/[^a-zA-Z0-9_.-]/g,"").slice(0,32);
    if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) username = "usuario" + discordId.slice(-6);
    const duplicate = await env.DB.prepare("SELECT discord_id FROM discord_profiles WHERE lower(profile_username)=lower(?) LIMIT 1").bind(username).first();
    if (duplicate) username = (username.slice(0,24) + "_" + discordId.slice(-6)).slice(0,32);
    const now = new Date().toISOString();
    const profileId = "profile_" + crypto.randomUUID();
    try {
      // El registro y sus personalizaciones iniciales se crean en una sola transacción.
      await env.DB.batch([
        env.DB.prepare("INSERT INTO discord_profiles (id,discord_id,profile_username,avatar_url,banner_url,created_at,updated_at) VALUES (?,?,?,NULL,NULL,?,?)")
          .bind(profileId,discordId,username,now,now),
        env.DB.prepare("INSERT INTO discord_profile_customizations (discord_id,status_text,status_expires_at,status_duration,bio,banner_color,banner_gradient,banner_drawing,accent_color,socials_json,visibility,avatar_adult,banner_adult,updated_at) VALUES (?, '', NULL, 'never', '', '#315f91', '#6686aa', '[]', '#107c10', '{}', 'public', 0, 0, ?) ON CONFLICT(discord_id) DO NOTHING")
          .bind(discordId,now)
      ]);
    } catch (error) {
      const message = String(error?.message || "");
      if (/unique|constraint/i.test(message)) {
        // Si otra petición de la misma sesión habilitó el perfil primero,
        // responder con el registro existente en lugar de mostrar un falso error.
        const concurrentProfile = await env.DB.prepare("SELECT id,profile_username FROM discord_profiles WHERE discord_id=? LIMIT 1").bind(discordId).first();
        if (concurrentProfile) return json({success:true,enabled:true,profileId:concurrentProfile.id,username:concurrentProfile.profile_username,alreadyEnabled:true});
        return json({success:false,error:"No se pudo reservar ese nombre de usuario. Inténtalo de nuevo."},409);
      }
      throw error;
    }
    return json({success:true,enabled:true,profileId,username},201);
  }
  if (path === "/api/auth/profile" && request.method === "DELETE") {
    const session = await verifyDiscordSession(readCookie(request, DISCORD_SESSION_COOKIE), env.AUTH_SECRET);
    if (!session) return json({success:false,authenticated:false,error:"Inicia sesión para eliminar tu perfil."},401);
    if (!isTrustedProfileWrite(request)) return json({success:false,error:"Origen no permitido."},403);
    if (!env.DB) return json({success:false,error:"La base de datos no está disponible."},503);
    await ensureDiscordProfilesTable(env.DB);
    await ensureProfileCustomizationTable(env.DB);
    const discordId = String(session.sub);
    // D1 batch ejecuta ambas eliminaciones en una sola transacción.
    const results = await env.DB.batch([
      env.DB.prepare("DELETE FROM discord_profile_customizations WHERE discord_id=?").bind(discordId),
      env.DB.prepare("DELETE FROM discord_profiles WHERE discord_id=?").bind(discordId)
    ]);
    return json({success:true,deleted:Number(results?.[1]?.meta?.changes || 0)>0,discordConnectionPreserved:true});
  }
  if (path === "/api/auth/profile" && (request.method === "GET" || request.method === "PUT")) {
    const session = await verifyDiscordSession(readCookie(request, DISCORD_SESSION_COOKIE), env.AUTH_SECRET);
    if (!session) return json({ success: false, authenticated: false, error: "Inicia sesión para acceder a tu perfil." }, 401);
    if (!env.DB) return json({ success: false, error: "La base de datos no está disponible." }, 503);
    if (request.method === "PUT") {
      if (!isTrustedProfileWrite(request)) return json({ success: false, error: "Origen no permitido." }, 403);
      const body = await readBody(request);
      const profileUsername = String(body?.username || "").trim();
      if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(profileUsername)) {
        return json({ success: false, error: "El nombre debe tener entre 3 y 32 caracteres y solo puede incluir letras, números, puntos, guiones y guiones bajos." }, 400);
      }
      let avatarUrl = "", bannerUrl = "", socials = {};
      try { avatarUrl = validateProfileImageUrl(body?.avatarUrl); bannerUrl = validateProfileImageUrl(body?.bannerUrl); socials = validateProfileSocials(body?.socials); }
      catch (error) { return json({ success:false, error:error.message || "Uno de los enlaces no es válido." }, 400); }
      const statusText = String(body?.status || "").trim().slice(0,80);
      const statusDuration = ["1h","4h","8h","24h","7d","never"].includes(String(body?.statusDuration || "never")) ? String(body?.statusDuration || "never") : "never";
      const statusExpiresAt = !statusText || statusDuration === "never" ? null : new Date(Date.now() + ({ "1h":3600000, "4h":14400000, "8h":28800000, "24h":86400000, "7d":604800000 }[statusDuration])).toISOString();
      const bio = String(body?.bio || "").trim().slice(0,280);
      const alias = String(body?.alias || "").trim().slice(0,40);
      const offendingField = profileTextViolation(statusText) ? "estado" : (profileTextViolation(bio) ? "biografía" : (profileTextViolation(alias) ? "alias" : ""));
      if (offendingField) {
        await ensureProfileCustomizationTable(env.DB);
        await env.DB.prepare("INSERT INTO profile_moderation_events (id,discord_id,field_name,created_at,reason) VALUES (?,?,?,?,?)")
          .bind(crypto.randomUUID(),String(session.sub),offendingField,new Date().toISOString(),"Contenido explícito o sexual bloqueado").run();
        return json({success:false,moderation:true,error:"No se puede publicar ese texto. Las palabras sexuales, pornográficas u ofensivas están prohibidas. Si intentas evadir las reglas, podrías recibir sanciones o un baneo."},422);
      }
      const visibility = body?.visibility === "private" ? "private" : "public";
      const fieldVisibility = value => value === "private" ? "private" : "public";
      const bioVisibility = fieldVisibility(body?.bioVisibility);
      const statusVisibility = fieldVisibility(body?.statusVisibility);
      const socialsVisibility = fieldVisibility(body?.socialsVisibility);
      const avatarVisibility = fieldVisibility(body?.avatarVisibility);
      const bannerVisibility = fieldVisibility(body?.bannerVisibility);
      const bannerColor = validateProfileColor(body?.bannerColor,"#315f91");
      const bannerGradient = validateProfileColor(body?.bannerGradient,"#6686aa");
      const accentColor = validateProfileColor(body?.accentColor,"#107c10");
      const bannerZoom = Math.min(2,Math.max(1,Number.isFinite(Number(body?.bannerZoom))?Number(body.bannerZoom):1));
      const bannerPositionX = Math.min(100,Math.max(0,Number.isFinite(Number(body?.bannerPositionX))?Number(body.bannerPositionX):50));
      const bannerPositionY = Math.min(100,Math.max(0,Number.isFinite(Number(body?.bannerPositionY))?Number(body.bannerPositionY):50));
      let bannerDrawing = "[]";
      try { bannerDrawing = validateProfileDrawing(body?.bannerDrawing); }
      catch(error) { return json({success:false,error:error.message || "El dibujo del banner no es válido."},400); }
      await ensureDiscordProfilesTable(env.DB); await ensureProfileCustomizationTable(env.DB);
      const duplicateUsername = await env.DB.prepare("SELECT discord_id FROM discord_profiles WHERE lower(profile_username)=lower(?) AND discord_id<>? LIMIT 1")
        .bind(profileUsername,String(session.sub)).first();
      if (duplicateUsername) return json({success:false,error:"Ese nombre de usuario ya está en uso. Prueba con otro."},409);
      const now = new Date().toISOString();
      const enabledProfile = await env.DB.prepare("SELECT id FROM discord_profiles WHERE discord_id=? LIMIT 1").bind(String(session.sub)).first();
      if (!enabledProfile) return json({success:false,error:"Primero habilita tu perfil para poder guardar los cambios."},409);
      try {
        // El nombre/avatar/portada y las personalizaciones se guardan juntos:
        // si cualquiera de las dos sentencias falla, D1 revierte el lote completo.
        await env.DB.batch([
          env.DB.prepare("UPDATE discord_profiles SET profile_username=?,avatar_url=?,banner_url=?,updated_at=? WHERE discord_id=?")
            .bind(profileUsername,avatarUrl || null,bannerUrl || null,now,String(session.sub)),
          env.DB.prepare("INSERT INTO discord_profile_customizations (discord_id,status_text,status_expires_at,status_duration,bio,banner_color,banner_gradient,banner_drawing,banner_zoom,banner_position_x,banner_position_y,accent_color,socials_json,visibility,avatar_adult,banner_adult,alias,bio_visibility,status_visibility,socials_visibility,avatar_visibility,banner_visibility,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(discord_id) DO UPDATE SET status_text=excluded.status_text,status_expires_at=excluded.status_expires_at,status_duration=excluded.status_duration,bio=excluded.bio,banner_color=excluded.banner_color,banner_gradient=excluded.banner_gradient,banner_drawing=excluded.banner_drawing,banner_zoom=excluded.banner_zoom,banner_position_x=excluded.banner_position_x,banner_position_y=excluded.banner_position_y,accent_color=excluded.accent_color,socials_json=excluded.socials_json,visibility=excluded.visibility,avatar_adult=excluded.avatar_adult,banner_adult=excluded.banner_adult,alias=excluded.alias,bio_visibility=excluded.bio_visibility,status_visibility=excluded.status_visibility,socials_visibility=excluded.socials_visibility,avatar_visibility=excluded.avatar_visibility,banner_visibility=excluded.banner_visibility,updated_at=excluded.updated_at")
            .bind(String(session.sub),statusText,statusExpiresAt,statusDuration,bio,bannerColor,bannerGradient,bannerDrawing,bannerZoom,bannerPositionX,bannerPositionY,accentColor,JSON.stringify(socials),visibility,body?.avatarAdult?1:0,body?.bannerAdult?1:0,alias,bioVisibility,statusVisibility,socialsVisibility,avatarVisibility,bannerVisibility,now)
        ]);
      } catch (error) {
        const message = String(error?.message || "");
        if (/unique|constraint/i.test(message)) return json({ success: false, error: "Ese nombre de usuario ya está en uso. Prueba con otro." }, 409);
        throw error;
      }
      return json({success:true,profile:{id:enabledProfile.id,username:profileUsername,alias,avatarUrl,bannerUrl,status:statusText,statusExpiresAt,statusDuration,bio,bannerColor,bannerGradient,bannerDrawing,bannerZoom,bannerPositionX,bannerPositionY,accentColor,socials,visibility,avatarAdult:Boolean(body?.avatarAdult),bannerAdult:Boolean(body?.bannerAdult)}});
    }
    await ensureDiscordProfilesTable(env.DB);
    await ensureProfileCustomizationTable(env.DB);
    const row = await env.DB.prepare("SELECT p.id,p.profile_username,p.avatar_url,p.banner_url,c.status_text,c.status_expires_at,c.status_duration,c.bio,c.banner_color,c.banner_gradient,c.banner_drawing,c.banner_zoom,c.banner_position_x,c.banner_position_y,c.accent_color,c.socials_json,c.visibility,c.avatar_adult,c.banner_adult,c.alias,c.bio_visibility,c.status_visibility,c.socials_visibility,c.avatar_visibility,c.banner_visibility FROM discord_profiles p LEFT JOIN discord_profile_customizations c ON c.discord_id=p.discord_id WHERE p.discord_id = ?")
      .bind(String(session.sub)).first();
    const statusExpired = row?.status_expires_at && Date.parse(row.status_expires_at) <= Date.now();
    if (statusExpired) await env.DB.prepare("UPDATE discord_profile_customizations SET status_text='',status_expires_at=NULL,status_duration='never' WHERE discord_id=?").bind(String(session.sub)).run();
    let socials = {}; try { socials = JSON.parse(row?.socials_json || "{}"); } catch {}
    const discordAvatar = session.avatar
      ? "https://cdn.discordapp.com/avatars/" + encodeURIComponent(String(session.sub)) + "/" + encodeURIComponent(String(session.avatar)) + ".png?size=256"
      : "https://cdn.discordapp.com/embed/avatars/0.png";
    if (!row) return json({success:true,enabled:false,profile:null});
    return json({ success: true, enabled:true, profile: {
      id: row.id,
      username: row.profile_username,
      alias: row.alias || "",
      avatarUrl: row.avatar_url || "",
      bannerUrl: row.banner_url || "",
      defaultAvatarUrl: discordAvatar,
      status:statusExpired ? "" : (row.status_text || ""), statusExpiresAt:statusExpired ? null : (row.status_expires_at || null), statusDuration:statusExpired ? "never" : (row.status_duration || "never"), bio:row.bio || "",
      bannerColor:row.banner_color || "#315f91", bannerGradient:row.banner_gradient || "#6686aa",
      bannerDrawing:row.banner_drawing || "[]", bannerZoom:Math.min(2,Math.max(1,row.banner_zoom == null ? 1 : Number(row.banner_zoom))), bannerPositionX:Math.min(100,Math.max(0,row.banner_position_x == null ? 50 : Number(row.banner_position_x))), bannerPositionY:Math.min(100,Math.max(0,row.banner_position_y == null ? 50 : Number(row.banner_position_y))), accentColor:row.accent_color || "#107c10",
      socials, visibility:row.visibility || "public",
      bioVisibility:row.bio_visibility || "public", statusVisibility:row.status_visibility || "public", socialsVisibility:row.socials_visibility || "public", avatarVisibility:row.avatar_visibility || "public", bannerVisibility:row.banner_visibility || "public",
      avatarAdult:Boolean(row.avatar_adult), bannerAdult:Boolean(row.banner_adult)
    }});
  }

  if (path === "/api/auth/discord/logout" && request.method === "POST") {
    if (!isTrustedProfileWrite(request)) return json({ success: false, error: "Origen no permitido." }, 403);
    return new Response(JSON.stringify({ success: true }), {
      status: 200, headers: {
        "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store",
        "Set-Cookie": clearSession
      }
    });
  }
  return null;
}


async function ensureNewsSourceTables(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS news_sources (
    id TEXT PRIMARY KEY, platform TEXT NOT NULL, handle TEXT NOT NULL,
    display_name TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL, last_synced_at TEXT, last_error TEXT,
    imported_count INTEGER NOT NULL DEFAULT 0, UNIQUE(platform, handle)
  )`).run();
  try { await db.prepare("ALTER TABLE news_sources ADD COLUMN feed_url TEXT").run(); } catch {}
  await db.prepare("UPDATE news_sources SET feed_url='https://vandal.elespanol.com/xml.cgi' WHERE platform='rss' AND handle='vandal' AND (feed_url IS NULL OR feed_url='')").run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS news_source_posts (
    source_id TEXT NOT NULL, external_id TEXT NOT NULL, content_id TEXT NOT NULL,
    published_at TEXT, imported_at TEXT NOT NULL, PRIMARY KEY(source_id, external_id)
  )`).run();
  await db.prepare("CREATE TABLE IF NOT EXISTS news_source_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)").run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS news_source_locks (
    source_id TEXT PRIMARY KEY, lock_token TEXT NOT NULL, expires_at TEXT NOT NULL
  )`).run();
  try { await db.prepare("ALTER TABLE news_sources ADD COLUMN last_deleted_count INTEGER NOT NULL DEFAULT 0").run(); } catch {}
  try { await db.prepare("ALTER TABLE news_sources ADD COLUMN last_deleted_at TEXT").run(); } catch {}
  await db.prepare(`CREATE TABLE IF NOT EXISTS news_source_events (
    id TEXT PRIMARY KEY, source_id TEXT NOT NULL, event_type TEXT NOT NULL,
    affected_count INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, details TEXT
  )`).run();
  const seeded = await db.prepare("INSERT OR IGNORE INTO news_source_meta (key, value) VALUES ('default_seeded', '1')").run();
  if (seeded.meta?.changes) {
    await db.prepare("INSERT OR IGNORE INTO news_sources (id, platform, handle, display_name, active, created_at) VALUES (?, 'x', 'InfoXbox_', 'InfoXbox', 1, ?)")
      .bind("x_infoxbox_", new Date().toISOString()).run();
  }
}
function parseXProfileTimeline(html) {
  const scripts = [...String(html || "").matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
  const documents = [];
  for (const match of scripts) {
    const attrs = match[1] || "";
    const body = (match[2] || "").trim();
    if (!body || body.length > 5 * 1024 * 1024) continue;
    if (/__NEXT_DATA__/i.test(attrs) || /application\/(?:ld\+)?json/i.test(attrs) ||
        /__NEXT_DATA__|initialState|timeline/i.test(body.slice(0, 500))) {
      try { documents.push(JSON.parse(body.replace(/^<!--|-->$/g, "").trim())); } catch {}
    }
  }
  const marker = html.indexOf('id="__NEXT_DATA__"');
  if (marker >= 0 && !documents.length) {
    const start = html.indexOf(">", marker) + 1;
    const end = html.indexOf("</script", start);
    if (start > 0 && end > start) {
      try { documents.push(JSON.parse(html.slice(start, end))); } catch {}
    }
  }

  const tweets = [], seen = new Set(), visited = new Set();
  const addTweet = (candidate) => {
    if (!candidate || typeof candidate !== "object") return;
    const legacy = candidate.legacy || candidate;
    const user = candidate.user || candidate.core?.user_results?.result?.legacy ||
      candidate.core?.user_results?.result || legacy.user || {};
    const id = String(candidate.rest_id || legacy.id_str || legacy.id || candidate.id_str || candidate.id || "");
    const text = String(legacy.full_text || legacy.text || candidate.full_text || candidate.text || "").trim();
    const screenName = String(user.screen_name || user.screenName || "").replace(/^@/, "");
    if (!/^\d{5,}$/.test(id) || !text || seen.has(id)) return;
    if (screenName && screenName.toLowerCase() !== "infoxbox_" && !/^[a-z0-9_]{1,15}$/i.test(screenName)) return;
    seen.add(id);
    tweets.push({
      ...legacy, id_str:id, full_text:text,
      created_at:legacy.created_at || candidate.created_at || candidate.createdAt,
      user:{ ...user, screen_name:screenName || "InfoXbox_" },
      mediaDetails:legacy.extended_entities?.media || candidate.extended_entities?.media ||
        legacy.entities?.media || candidate.entities?.media ||
        candidate.mediaDetails || candidate.media?.items || [],
      photos:candidate.photos || legacy.photos || []
    });
  };
  const visit = (value, depth = 0) => {
    if (!value || typeof value !== "object" || depth > 30 || visited.has(value)) return;
    visited.add(value);
    if (Array.isArray(value)) { for (const child of value) visit(child, depth + 1); return; }
    if (value.rest_id || value.id_str || (value.id && (value.full_text || value.text || value.legacy))) addTweet(value);
    for (const child of Object.values(value)) visit(child, depth + 1);
  };
  for (const document of documents) visit(document);
  if (!tweets.length) throw new Error("X respondió, pero no se encontraron publicaciones reconocibles en su timeline.");
  return { tweets };
}

function decodeNewsXml(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)));
}

function htmlToNewsPlainText(value, preserveParagraphs = false) {
  let text = decodeNewsXml(value)
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<\/(?:p|div|section|article|li|blockquote|h[1-6])\s*>/gi, "\n\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ");
  if (preserveParagraphs) {
    return text.split(/\r?\n/).map(line => line.replace(/[\t ]+/g, " ").trim())
      .join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  return text.replace(/\s+/g, " ").trim();
}

function splitInfoXboxPostText(value) {
  const text = String(value || "").replace(/\r\n?/g, "\n").trim();
  if (!text) return { title:"", description:"" };
  const separator = text.search(/\n[\t ]*\n/);
  if (separator >= 0) {
    return {
      title: text.slice(0, separator).trim(),
      description: text.slice(separator).replace(/^\n[\t ]*\n+/, "").trim()
    };
  }
  const firstLineEnd = text.indexOf("\n");
  return firstLineEnd >= 0
    ? { title:text.slice(0, firstLineEnd).trim(), description:text.slice(firstLineEnd + 1).trim() }
    : { title:text, description:"" };
}

function parseXProfileRss(xml, handle) {
  const entries = String(xml || "").match(/<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)>/gi) || [];
  const tweets = [], seen = new Set();
  for (const entry of entries) {
    const readTag = (name) => {
      const match = entry.match(new RegExp("<(?:[\\w.-]+:)?" + name + "\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?" + name + "\\s*>", "i"));
      return match ? decodeNewsXml(match[1]).trim() : "";
    };
    const linkMatch = entry.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
    const link = decodeNewsXml(linkMatch?.[1] || readTag("link") || readTag("guid"));
    const idMatch = link.match(/\/status(?:es)?\/(\d+)/i) || readTag("guid").match(/(\d{5,})/);
    const id = idMatch?.[1] || "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const description = readTag("description") || readTag("encoded") || readTag("content");
    const title = readTag("title");
    const isInfoXbox = String(handle || "").toLowerCase() === "infoxbox_";
    const text = isInfoXbox
      ? htmlToNewsPlainText(description || title, true)
      : htmlToNewsPlainText(title && title.length > 8 ? title : description);
    const images = [];
    const imageMatches = [
      ...entry.matchAll(/<(?:media:content|media:thumbnail|enclosure)\b[^>]*(?:url|href)=["']([^"']+)["'][^>]*\/?>/gi),
      ...description.matchAll(/<img\b[^>]*src=["']([^"']+)["']/gi)
    ];
    for (const match of imageMatches) {
      try {
        const image = new URL(decodeNewsXml(match[1]));
        if (["pbs.twimg.com","video.twimg.com"].includes(image.hostname.toLowerCase()) && !images.some(item => item.url === image.href)) {
          images.push({ url:image.href, source:"X" });
        }
      } catch {}
    }
    const date = readTag("pubDate") || readTag("published") || readTag("updated");
    tweets.push({
      id_str:id, full_text:text, created_at:date || new Date().toISOString(),
      user:{ screen_name:handle }, photos:images.map(image => ({ url:image.url })),
      mediaDetails:[], sourceUrl:link || "https://x.com/" + handle + "/status/" + id
    });
  }
  if (!tweets.length) throw new Error("La fuente RSS alternativa no devolvió publicaciones válidas.");
  return { tweets };
}

function validateRssFeedUrl(value) {
  let url;
  try { url = new URL(String(value || "").trim()); } catch { throw new Error("Introduce una URL RSS válida."); }
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443") || isBlockedPublicHostname(url.hostname)) throw new Error("El RSS debe usar HTTPS y una dirección pública válida.");
  url.hash = "";
  return url;
}
function decodeRssResponseText(bytes, contentType = "") {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const sample = new TextDecoder("ascii").decode(data.slice(0, 512));
  const headerCharset = String(contentType).match(/charset\s*=\s*["']?([^;"'\s]+)/i)?.[1];
  const xmlCharset = sample.match(/<\?xml[^>]*encoding\s*=\s*["']([^"']+)["']/i)?.[1];
  const declared = String(headerCharset || xmlCharset || "").trim().toLowerCase();
  const bomUtf8 = data.length >= 3 && data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf;
  const bomUtf16Le = data.length >= 2 && data[0] === 0xff && data[1] === 0xfe;
  const bomUtf16Be = data.length >= 2 && data[0] === 0xfe && data[1] === 0xff;
  const charset = bomUtf8 ? "utf-8" : bomUtf16Le ? "utf-16le" : bomUtf16Be ? "utf-16be" :
    declared === "latin1" || declared === "iso-8859-1" ? "windows-1252" :
    declared || "utf-8";
  try {
    const decoded = new TextDecoder(charset, { fatal: true }).decode(data);
    if (!decoded.includes("\ufffd")) return decoded;
  } catch {}
  // Algunos feeds declaran UTF-8 aunque envían bytes Windows-1252/Latin-1.
  try {
    const fallback = new TextDecoder("windows-1252").decode(data);
    if (!fallback.includes("\ufffd")) return fallback;
  } catch {}
  return new TextDecoder("utf-8").decode(data);
}

async function fetchRssNewsFeed(feedUrl) {
  let url=validateRssFeedUrl(feedUrl),response;
  for(let redirects=0;redirects<=4;redirects++){
    response=await fetch(url.toString(),{redirect:"manual",headers:{"Accept":"application/rss+xml,application/atom+xml,application/xml,text/xml;q=0.9,*/*;q=0.8","Accept-Language":"es-MX,es;q=0.9","User-Agent":"Mozilla/5.0 (compatible; BlogbazaNewsRSS/1.0)"},signal:AbortSignal.timeout(15000),cf:{cacheTtl:300,cacheEverything:false}});
    if(![301,302,303,307,308].includes(response.status))break;
    const location=response.headers.get("Location");
    if(!location||redirects===4)throw new Error("El RSS redirige demasiadas veces o no indica el destino.");
    url=validateRssFeedUrl(new URL(location,url).toString());
  }
  if(!response?.ok)throw new Error("El RSS respondió HTTP "+(response?.status||"desconocido")+".");
  const rssBytes = await readResponseBytesLimited(response, 5 * 1024 * 1024);
  if(rssBytes.byteLength>5*1024*1024)throw new Error("El RSS supera el tamaño permitido.");
  const xml=decodeRssResponseText(rssBytes,response.headers.get("Content-Type") || "");
  if(!/<(?:rss|feed|rdf:RDF)\b/i.test(xml))throw new Error("La dirección no devolvió un documento RSS o Atom reconocible.");
  const entries=xml.match(/<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)>/gi)||[],items=[],seen=new Set();
  const decodeField=value=>decodeNewsXml(value).trim();
  for(const entry of entries.slice(0,100)){
    const read=name=>{const re=new RegExp("<(?:[\\w.-]+:)?" + name + "\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?" + name + "\\s*>","i");const match=entry.match(re);return match?decodeField(match[1]):"";};
    const linkTag=entry.match(/<link\b[^>]*(?:href=["']([^"']+)["']|>([^<]+)<\/link\s*>)[^>]*\/?\s*>/i);
    const link=decodeField(linkTag?.[1]||linkTag?.[2]||read("link")||read("guid")||read("id"));
    const externalId=String(read("guid")||read("id")||link).trim();
    if(!externalId||seen.has(externalId))continue;seen.add(externalId);
    const title=htmlToNewsPlainText(read("title"));
    const rawDescription=read("encoded")||read("content")||read("description")||read("summary")||read("subtitle");
    const description=htmlToNewsPlainText(rawDescription,true);
    if(!title&&!description)continue;
    const photos=[],imageSeen=new Set();
    const addImage=raw=>{try{const image=new URL(decodeField(raw),link||url.toString());if(!["http:","https:"].includes(image.protocol)||image.username||image.password||imageSeen.has(image.href))return;imageSeen.add(image.href);photos.push({type:"image",url:image.href,source:"RSS"});}catch{}};
    for(const match of entry.matchAll(/<(?:media:content|media:thumbnail|enclosure)\b[^>]*(?:url|href)=["']([^"']+)["'][^>]*\/?\s*>/gi))addImage(match[1]);
    for(const match of rawDescription.matchAll(/<img\b[^>]*src=["']([^"']+)["']/gi))addImage(match[1]);
    const date=read("pubDate")||read("published")||read("updated")||read("date")||read("dc:date");
    const rssCategories=[...new Set([...entry.matchAll(/<(?:[\w.-]+:)?category\b([^>]*)>([\s\S]*?)<\/(?:[\w.-]+:)?category\s*>/gi)]
      .flatMap(match=>{const attribute=match[1].match(/\b(?:term|label)=["']([^"']+)["']/i)?.[1]||"";return [decodeField(attribute),decodeField(match[2])];})
      .flatMap(value=>value.split(/[\\s,;|]+/).map(category=>category.trim()).filter(Boolean))
      .map(category=>category.slice(0,60)))];
    items.push({id_str:externalId,full_text:[title,description].filter(Boolean).join("\n\n"),newsTitle:title,newsDescription:description,rssCategories,created_at:date||new Date().toISOString(),user:{screen_name:"RSS"},photos,mediaDetails:[],sourceUrl:link||url.toString()});
  }
  if(!items.length)throw new Error("El feed no contiene noticias con título o descripción válidos.");
  return {tweets:items,provider:"rss",providerUrl:url.toString()};
}

async function fetchXProfileTimeline(handle, options = {}) {
  const headers = {
    "Accept":"application/feed+json,application/json,application/rss+xml,application/atom+xml,application/xml,text/xml,text/html;q=0.9,*/*;q=0.8",
    "Accept-Language":"es-MX,es;q=0.9,en;q=0.8",
    "User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
  };
  const endpoint = "https://syndication.twitter.com/srv/timeline-profile/screen-name/" + encodeURIComponent(handle);
  const errors = [];
  const historyMode = options.history === true;
  if (!historyMode) for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await fetch(endpoint, { headers, signal:AbortSignal.timeout(12000), cf:{ cacheTtl:0, cacheEverything:false } });
      if (!response.ok) throw new Error(response.status === 429 ? "X limitó temporalmente las consultas (HTTP 429)." : "X respondió HTTP " + response.status + ".");
      const html = await readResponseTextLimited(response, 5 * 1024 * 1024);
      if (html.length > 5 * 1024 * 1024) throw new Error("La respuesta de X superó el tamaño permitido.");
      return { ...parseXProfileTimeline(html), provider:"x-syndication" };
    } catch (error) {
      errors.push("X intento " + attempt + ": " + String(error?.message || error));
      if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 700));
    }
  }

  const rssProviders = [
    { name:"rsshub-main", base:"https://rsshub.app", paths:[
      ...(historyMode ? [
        "/twitter/user/" + encodeURIComponent(handle) + "/count=100?format=json",
        "/twitter/user/" + encodeURIComponent(handle) + "/exclude_replies/count=100?format=json"
      ] : []),
      "/twitter/user/" + encodeURIComponent(handle) + "/count=20?format=json",
      "/twitter/user/" + encodeURIComponent(handle) + "/exclude_replies?format=json",
      "/twitter/user/" + encodeURIComponent(handle) + "?format=json",
      "/twitter/user/" + encodeURIComponent(handle)
    ]},
    { name:"rsshub-mirror", base:"https://rsshub.cups.moe", paths:[
      ...(historyMode ? [
        "/twitter/user/" + encodeURIComponent(handle) + "/exclude_replies/count=100?format=json",
        "/twitter/user/" + encodeURIComponent(handle) + "/count=100?format=json"
      ] : []),
      "/twitter/user/" + encodeURIComponent(handle) + "/exclude_replies/count=20?format=json",
      "/twitter/user/" + encodeURIComponent(handle) + "?format=json",
      "/twitter/user/" + encodeURIComponent(handle)
    ]}
  ];
  for (const provider of rssProviders) {
    for (const path of provider.paths) {
      const url = provider.base + path;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const response = await fetch(url, {
            headers, signal:AbortSignal.timeout(12000),
            cf:{ cacheTtl:0, cacheEverything:false }
          });
          if (!response.ok) throw new Error("HTTP " + response.status);
          const body = await readResponseTextLimited(response, 5 * 1024 * 1024);
          if (body.length > 5 * 1024 * 1024) throw new Error("La respuesta superó el tamaño permitido.");
          let tweets = [];
          const trimmed = body.trim();
          if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
            const feed = JSON.parse(trimmed);
            const items = Array.isArray(feed) ? feed :
              Array.isArray(feed.items) ? feed.items :
              Array.isArray(feed.feed?.items) ? feed.feed.items :
              Array.isArray(feed.item) ? feed.item : [];
            tweets = items.map(item => {
              const link = String(item.url || item.external_url || item.externalUrl || item.link || item.id || "");
              const id = link.match(/\/status(?:es)?\/(\d+)/i)?.[1] ||
                String(item.id || item.guid || "").match(/(\d{5,})/)?.[1] || "";
              const html = String(item.content_html || item.contentHtml || item.summary || item.description || "");
              const isInfoXbox = String(handle || "").toLowerCase() === "infoxbox_";
              const rawText = item.content_text || item.contentText ||
                (item.title && item.title.length > 8 ? item.title : html);
              const text = isInfoXbox
                ? htmlToNewsPlainText(rawText, true)
                : htmlToNewsPlainText(rawText);
              const imageUrls = [
                ...[...html.matchAll(/<img\b[^>]*src=["']([^"']+)["']/gi)].map(match => match[1]),
                ...(Array.isArray(item.attachments) ? item.attachments.map(media => media.url || media.image || "") : []),
                ...(Array.isArray(item.images) ? item.images.map(media => typeof media === "string" ? media : media.url || "") : [])
              ].filter(Boolean);
              if (!id || !text) return null;
              return {
                id_str:id, full_text:text,
                created_at:item.date_published || item.date_modified || item.published || item.updated || new Date().toISOString(),
                user:{screen_name:handle}, photos:imageUrls.map(url => ({url})),
                mediaDetails:[], sourceUrl:link
              };
            }).filter(Boolean);
          } else {
            tweets = parseXProfileRss(body, handle).tweets;
          }
          const unique = [...new Map(tweets.map(tweet => [tweet.id_str, tweet])).values()];
          if (!unique.length) throw new Error("El feed respondió, pero no contiene publicaciones con ID y texto válidos.");
          return { tweets:unique, provider:provider.name, providerUrl:url, attempts:attempt };
        } catch (error) {
          errors.push(provider.name + " " + path.split("?")[0] + " intento " + attempt + ": " + String(error?.message || error));
          if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 500));
        }
      }
    }
  }
  throw new Error("No se pudo obtener el timeline de @" + handle + ". " + errors.slice(0,10).join(" | "));
}
async function syncNewsSource(db, source, options = {}) {
  const handle = String(source.handle || "").replace(/^@/, "").trim();
  const isRss = String(source.platform || "").toLowerCase() === "rss";
  if (!isRss && !/^[A-Za-z0-9_]{1,15}$/.test(handle)) throw new Error("El usuario de X no es válido.");
  const timeline = options.timeline || (isRss ? await fetchRssNewsFeed(source.feed_url || (handle === "vandal" ? "https://vandal.elespanol.com/xml.cgi" : "")) : await fetchXProfileTimeline(handle, options));
  const candidates = timeline.tweets
    .filter(tweet => isRss || !tweet.user?.screen_name || String(tweet.user.screen_name).toLowerCase() === handle.toLowerCase())
    .filter(tweet => isRss || (!tweet.in_reply_to_status_id_str && !tweet.in_reply_to_user_id_str))
    .slice(0, options.history ? 100 : 50);
  if (!candidates.length) throw new Error("La fuente respondió, pero no hay publicaciones originales para importar.");
  let imported = 0, skipped = 0, imageErrors = 0;
  for (let offset = 0; offset < candidates.length; offset += 5) {
    const batch = candidates.slice(offset, offset + 5);
    const prepared = await Promise.all(batch.map(async tweet => {
      const externalId = String(tweet.id_str || tweet.id);
      let text = String(tweet.full_text || tweet.text || "").trim();
      // Algunos proveedores del timeline devuelven un resumen terminado en "...".
      // En ese caso consultar el endpoint individual de X para recuperar el texto íntegro.
      if (!isRss && /(?:\.\.\.|…)$/.test(text)) {
        try {
          const fullText = await fetchXPostFullText(externalId);
          if (fullText.length > text.length) text = fullText;
        } catch (error) {
          console.warn("Blogbaza: no se pudo ampliar el texto de X", externalId, error?.message || error);
        }
      }
      const url = tweet.sourceUrl || "https://x.com/" + handle + "/status/" + externalId;
      let sourceMedia = [];
      const media = [...(Array.isArray(tweet.mediaDetails)?tweet.mediaDetails:[]),...(Array.isArray(tweet.photos)?tweet.photos:[])];
      if (isRss) for (const entry of media) {
        const raw = typeof entry === "string" ? entry : entry?.url || entry?.media_url || "";
        try { const image = new URL(raw); if (["http:","https:"].includes(image.protocol) && !sourceMedia.some(item => item.url === image.href)) sourceMedia.push({type:"image",url:image.href,source:"Vandal RSS"}); } catch {}
      }
      for (const entry of isRss ? [] : media) {
        const raw = typeof entry === "string" ? entry : entry?.media_url_https || entry?.media_url || entry?.url || "";
        const type = String(entry?.type || "").toLowerCase();
        if (type === "video" || type === "animated_gif") {
          const variants = Array.isArray(entry.video_info?.variants)?entry.video_info.variants:[];
          const best = variants.filter(v=>v.url&&/mp4/i.test(v.content_type||"")).sort((a,b)=>Number(b.bitrate||0)-Number(a.bitrate||0))[0];
          try { const v=best?.url?new URL(best.url):null; const p=raw?new URL(raw):null;
            if(v&&v.hostname.toLowerCase()==="video.twimg.com") sourceMedia.push({type:"video",url:v.toString(),mimeType:"video/mp4",poster:p?.hostname.toLowerCase()==="pbs.twimg.com"?p.toString():"",source:"X"});
            else if(p?.hostname.toLowerCase()==="pbs.twimg.com") sourceMedia.push({type:"video",url:"",poster:p.toString(),source:"X"});
          } catch {}
        } else {
          try { const u=new URL(raw); if(["http:","https:"].includes(u.protocol)&&u.hostname.toLowerCase()==="pbs.twimg.com") sourceMedia.push({type:"image",url:u.toString(),source:"X"}); } catch {}
        }
      }
      sourceMedia=[...new Map(sourceMedia.filter(x=>x.url||x.poster).map(x=>[x.url||x.poster,x])).values()];
      const hasMediaHint=media.length>0||/pic\.twitter\.com|pbs\.twimg\.com|video\.twimg\.com/i.test(text);
      if (!isRss && (hasMediaHint || media.length)) {
        try { const recovered=await fetchXPostMedia(externalId); if(recovered.media.length) sourceMedia=recovered.media;
          if(recovered.postText.length>text.length&&/(?:\.\.\.|…)$/ .test(text)) text=recovered.postText;
        } catch(error) { if(hasMediaHint||media.length) imageErrors++; console.warn("Blogbaza: no se pudieron recuperar los medios de X",externalId,error?.message||error); }
      }
      const images=sourceMedia.filter(x=>x.type==="image");
      const videos=sourceMedia.filter(x=>x.type==="video"&&x.url);
      return { externalId, text, rssTitle:tweet.newsTitle || "", rssDescription:tweet.newsDescription || "", rssCategories:Array.isArray(tweet.rssCategories)?tweet.rssCategories:[], url, images, videos, sourceMedia, createdAt:tweet.created_at||new Date().toISOString() };
    }));
    for (const item of prepared) {
      if (!item.text) { skipped++; continue; }
      const exists = await db.prepare("SELECT content_id FROM news_source_posts WHERE source_id = ? AND external_id = ? LIMIT 1")
        .bind(source.id, item.externalId).first();
      if (exists) {
        const linkedContent = exists.content_id
          ? await db.prepare("SELECT id FROM content WHERE id=? AND type='news' LIMIT 1").bind(exists.content_id).first()
          : null;
        if (!linkedContent) {
          // El vínculo quedó huérfano: retirarlo permite que la noticia se importe de nuevo.
          await db.prepare("DELETE FROM news_source_posts WHERE source_id=? AND external_id=?")
            .bind(source.id, item.externalId).run();
        } else {
        // Reparar títulos truncados por el límite anterior de 110 caracteres
        // y completar imágenes faltantes sin sobrescribir títulos editados.
        if (exists.content_id) {
          const existingRow = await db.prepare("SELECT title, payload_json FROM content WHERE id = ? AND type = 'news' LIMIT 1")
            .bind(exists.content_id).first();
          if (existingRow) {
            try {
              const existingPayload = JSON.parse(existingRow.payload_json);
              const isInfoXbox = String(handle || "").toLowerCase() === "infoxbox_";
              const isRss = source.platform === "rss";
              const splitText = isInfoXbox ? splitInfoXboxPostText(item.text) : null;
              const sourceTitle = (isRss ? item.rssTitle : splitText?.title) || item.text.replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim() || "Publicación de @" + handle;
              const legacyTitle = item.text.split("https://")[0].replace(/\s+/g, " ").trim().slice(0, 110) || "Publicación de @" + handle;
              const currentTitle = String(existingPayload.titulo || existingPayload.title || existingRow.title || "").trim();
              let changed = false;
              const normalizedCurrentTitle = currentTitle.replace(/\s+/g, " ").trim().toLocaleLowerCase();
              const normalizedRssDescription = String(item.rssDescription || "").replace(/\s+/g, " ").trim().toLocaleLowerCase();
              const isLegacyRssTitle = isRss && item.rssTitle && (
                !currentTitle || currentTitle === item.text.trim() ||
                currentTitle === item.text.replace(/\s+/g, " ").trim() ||
                currentTitle === legacyTitle ||
                (normalizedCurrentTitle !== item.rssTitle.replace(/\s+/g, " ").trim().toLocaleLowerCase() &&
                  normalizedRssDescription.length >= 60 && normalizedCurrentTitle.includes(normalizedRssDescription.slice(0, 100)))
              );
              if (isLegacyRssTitle) {
                existingPayload.titulo = item.rssTitle;
                existingPayload.title = item.rssTitle;
                changed = true;
              }
              const legacyFullTextTitle = item.text.replace(/\s+/g, " ").trim();
              const isLegacyInfoXboxTitle = isInfoXbox && (
                currentTitle === legacyTitle || currentTitle === legacyFullTextTitle || currentTitle === item.text.trim()
              );
              if (existingPayload.sourcePlatform === "x" && (
                isLegacyInfoXboxTitle ||
                (!isInfoXbox && currentTitle === legacyTitle && sourceTitle.length > currentTitle.length)
              )) {
                existingPayload.titulo = sourceTitle;
                existingPayload.title = sourceTitle;
                changed = true;
              }
              const storedText = String(existingPayload.full_text || existingPayload.contenido || existingPayload.content || existingPayload.subtitulo || "");
              if (existingPayload.sourcePlatform === "x" && isLegacyInfoXboxTitle) {
                const completeDescription = splitText.description;
                if (storedText !== completeDescription) {
                  existingPayload.full_text = completeDescription;
                  existingPayload.subtitulo = completeDescription;
                  existingPayload.contenido = completeDescription;
                  existingPayload.content = completeDescription;
                  existingPayload.description = completeDescription;
                  existingPayload.sourceOriginalText = item.text;
                  changed = true;
                }
              } else if (existingPayload.sourcePlatform === "x" && item.text.length > storedText.length &&
                  (/(?:\.\.\.|…)\s*$/.test(storedText) || item.text.length > storedText.length + 3)) {
                existingPayload.full_text = item.text;
                existingPayload.subtitulo = item.text;
                existingPayload.contenido = item.text;
                existingPayload.content = item.text;
                changed = true;
              }
              if (isRss && existingPayload.sourcePlatform === "rss" && item.rssTitle) {
                const cleanCategories = Array.isArray(item.rssCategories) ? item.rssCategories : [];
                if (JSON.stringify(existingPayload.rssCategories || []) !== JSON.stringify(cleanCategories)) {
                  existingPayload.rssCategories = cleanCategories;
                  existingPayload.categories = cleanCategories;
                  changed = true;
                }
                const cleanTitle = String(item.rssTitle).trim();
                const cleanDescription = String(item.rssDescription || "").trim();
                if (existingPayload.titulo !== cleanTitle || existingPayload.title !== cleanTitle) {
                  existingPayload.titulo = cleanTitle;
                  existingPayload.title = cleanTitle;
                  changed = true;
                }
                if (existingPayload.rssTitle !== cleanTitle || existingPayload.newsTitle !== cleanTitle) {
                  existingPayload.rssTitle = cleanTitle;
                  existingPayload.newsTitle = cleanTitle;
                  changed = true;
                }
                if (existingPayload.newsDescription !== cleanDescription ||
                    existingPayload.full_text !== cleanDescription ||
                    existingPayload.subtitulo !== cleanDescription ||
                    existingPayload.contenido !== cleanDescription ||
                    existingPayload.content !== cleanDescription ||
                    existingPayload.description !== cleanDescription) {
                  existingPayload.newsDescription = cleanDescription;
                  existingPayload.full_text = cleanDescription;
                  existingPayload.subtitulo = cleanDescription;
                  existingPayload.contenido = cleanDescription;
                  existingPayload.content = cleanDescription;
                  existingPayload.description = cleanDescription;
                  changed = true;
                }
              }
              if (existingPayload.sourcePlatform === "x" && item.sourceMedia.length) {
                if (JSON.stringify(existingPayload.sourceMedia || []) !== JSON.stringify(item.sourceMedia)) {
                  existingPayload.sourceMedia = item.sourceMedia;
                  existingPayload.sourceImages = item.images;
                  existingPayload.sourceVideos = item.videos;
                  const recoveredImage = item.images[0]?.url || item.videos[0]?.poster || "";
                  if (recoveredImage) { existingPayload.coverUrl=recoveredImage; existingPayload.imagen=recoveredImage; existingPayload.image=recoveredImage; }
                  changed = true;
                }
              }
              if (changed) {
                await db.prepare("UPDATE content SET title = ?, payload_json = ?, updated_at = ? WHERE id = ? AND type = 'news'")
                  .bind(String(existingPayload.titulo || existingPayload.title || existingRow.title || ""), JSON.stringify(existingPayload), new Date().toISOString(), exists.content_id).run();
              }
            } catch {}
          }
        }
        skipped++;
        continue;
        }
      }
      const id = isRss ? "rss_" + Array.from(new TextEncoder().encode(item.externalId)).map(byte => byte.toString(16).padStart(2,"0")).join("").slice(0,180) : "x_" + item.externalId;
      const isInfoXbox = !isRss && String(handle || "").toLowerCase() === "infoxbox_";
      const splitText = isInfoXbox ? splitInfoXboxPostText(item.text) : null;
      const title = (isRss ? item.rssTitle : splitText?.title) || item.text.replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim() || "Publicación de @" + handle;
      const description = isRss ? item.rssDescription : isInfoXbox ? splitText.description : item.text;
      const image = item.images[0]?.url || "";
      const parsedDate = new Date(item.createdAt);
      const publishedAt = Number.isNaN(parsedDate.getTime()) ? new Date().toISOString() : parsedDate.toISOString();
      const now = new Date().toISOString();
      const previewImage = image || item.videos[0]?.poster || "";
      const payload = { id, titulo:title, title, ...(isRss ? { rssTitle:item.rssTitle, newsTitle:item.rssTitle, newsDescription:description, rssCategories:item.rssCategories, categories:item.rssCategories } : {}),
        full_text:description, subtitulo:description, contenido:description, content:description, description,
        ...(isInfoXbox ? { sourceOriginalText:item.text } : {}),
        fecha:publishedAt, date:publishedAt, autor:isRss ? "Vandal" : "@"+handle, author:isRss ? "Vandal" : "@"+handle,
        categoria:isRss ? "Gaming" : "Xbox", category:isRss ? "Gaming" : "Xbox", coverUrl:previewImage, imagen:previewImage, image:previewImage,
        sourcePlatform:isRss ? "rss" : "x", sourceHandle:isRss ? (source.display_name || "Vandal") : handle, sourceUrl:item.url, externalId:item.externalId,
        sourceImages:item.images, sourceVideos:item.videos, sourceMedia:item.sourceMedia };
      const inserted = await db.prepare("INSERT OR IGNORE INTO content (id,type,title,payload_json,created_at,updated_at,published,views) VALUES (?,'news',?,?,?,?,1,0)")
        .bind(id,title,JSON.stringify(payload),publishedAt,now).run();
      await db.prepare("INSERT OR IGNORE INTO news_source_posts (source_id,external_id,content_id,published_at,imported_at) VALUES (?,?,?,?,?)")
        .bind(source.id,item.externalId,id,publishedAt,now).run();
      if (inserted.meta?.changes) imported++; else skipped++;
    }
  }
  const now = new Date().toISOString();
  const actualCount = await db.prepare(
    "SELECT COUNT(DISTINCT p.content_id) AS total FROM news_source_posts p INNER JOIN content c ON c.id=p.content_id AND c.type='news' WHERE p.source_id=?"
  ).bind(source.id).first();
  const importedCount = Number(actualCount?.total) || 0;
  await db.prepare("UPDATE news_sources SET last_synced_at=?,last_error=NULL,imported_count=? WHERE id=?")
    .bind(now,importedCount,source.id).run();
  return { sourceId:source.id, handle, provider:timeline.provider, fetched:candidates.length, imported, skipped, importedCount, imageErrors, lastSyncedAt:now };
}
async function withNewsSourceSyncLock(db, source, task) {
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAt = new Date(now.getTime() + 20 * 60 * 1000).toISOString();
  const token = crypto.randomUUID();
  const acquired = await db.prepare(`INSERT INTO news_source_locks (source_id,lock_token,expires_at)
    VALUES (?,?,?) ON CONFLICT(source_id) DO UPDATE SET
    lock_token=excluded.lock_token, expires_at=excluded.expires_at
    WHERE news_source_locks.expires_at <= ?`)
    .bind(source.id, token, expiresAt, nowIso).run();
  if (!acquired.meta?.changes) return { locked:true };
  try { return await task(); }
  finally {
    await db.prepare("DELETE FROM news_source_locks WHERE source_id=? AND lock_token=?")
      .bind(source.id, token).run();
  }
}

async function syncActiveNewsSources(db) {
  await ensureNewsSourceTables(db);
  const result = await db.prepare("SELECT * FROM news_sources WHERE active=1 ORDER BY created_at ASC").all();
  const outcomes = [];
  for (const source of result.results || []) {
    try {
      const result = await withNewsSourceSyncLock(db, source, () => syncNewsSource(db, source));
      outcomes.push(result?.locked
        ? { success:false, busy:true, sourceId:source.id, handle:source.handle, error:"Esta fuente ya se está sincronizando." }
        : { success:true, ...result });
    }
    catch (error) {
      const message = String(error?.message || "Error de sincronización").slice(0,500);
      await db.prepare("UPDATE news_sources SET last_synced_at=?,last_error=? WHERE id=?")
        .bind(new Date().toISOString(),message,source.id).run();
      outcomes.push({ success:false, sourceId:source.id, handle:source.handle, error:message });
    }
  }
  return outcomes;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    if (path.startsWith("/api/auth/discord") || path.startsWith("/api/auth/profile") || path.startsWith("/api/profiles/")) {
      try {
        const authResponse = await handleDiscordAuth(request, env, path);
        if (authResponse) return authResponse;
      } catch (error) {
        console.error("Discord authentication error:", error?.message || error);
        return json({ success: false, error: "No se pudo completar el inicio de sesión con Discord." }, 500);
      }
    }


    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (!env.DB) {
      return json({ success: false, message: "No se encontró el binding D1 DB" }, 500);
    }

    try {
      if (path === "/api/health" && request.method === "GET") {
        const result = await env.DB.prepare("SELECT 1 AS connected").first();
        return json({
          success: result?.connected === 1,
          status: result?.connected === 1 ? "ok" : "degraded",
          service: "blogbaza-api",
          database: result?.connected === 1 ? "connected" : "unavailable",
          timestamp: new Date().toISOString(),
        });
      }

      if (path === "/api/setup" && request.method === "POST") {
        let setupStage = "validate-secrets";
        try {
          if (!env.ADMIN_SETUP_KEY || !env.AUTH_SECRET) {
            return json({ success: false, error: "Faltan secretos de configuración en Cloudflare" }, 503);
          }
          setupStage = "check-existing-admin";
          if (await adminCount(env.DB) > 0) {
            return json({ success: false, error: "La configuración inicial ya fue completada" }, 409);
          }
          setupStage = "validate-setup-key";
          const setupKey = request.headers.get("X-Setup-Key") || "";
          if (setupKey.length < 32 || setupKey !== env.ADMIN_SETUP_KEY) {
            return json({ success: false, error: "Clave de configuración incorrecta" }, 401);
          }
          setupStage = "read-request-body";
          const body = await readBody(request);
          const username = String(body?.username || "").trim();
          const password = String(body?.password || "");
          if (username !== "rx_user") {
            return json({ success: false, error: "El usuario inicial debe ser rx_user" }, 400);
          }
          if (password.length < 12 || password.length > 200) {
            return json({ success: false, error: "La contraseña debe tener entre 12 y 200 caracteres" }, 400);
          }
          setupStage = "generate-admin-id";
          const id = crypto.randomUUID();
          setupStage = "hash-password";
          const passwordHash = await hashPassword(password);
          setupStage = "insert-admin";
          await env.DB.prepare(
            "INSERT INTO admin_users (id, username, password_hash, role) VALUES (?, ?, ?, 'admin')"
          ).bind(id, username, passwordHash).run();
          return json({ success: true, message: "Administrador inicial creado. Retira ADMIN_SETUP_KEY de los secretos del Worker." }, 201);
        } catch (error) {
          console.error("Blogbaza setup failed:", {
            stage: setupStage,
            name: error?.name || "Error",
            message: error?.message || "Unknown error",
            stack: error?.stack || null,
          });
          return json({ success: false, error: "Error interno durante la configuración inicial", stage: setupStage }, 500);
        }
      }

      if (path === "/api/login" && request.method === "POST") {
        if (!isTrustedAdminWrite(request)) return json({ success: false, error: "Origen no permitido." }, 403);
        if (!env.AUTH_SECRET) return json({ success: false, error: "Autenticación no configurada" }, 503);
        if (!env.DB) return json({ success: false, error: "La base de datos no está disponible" }, 503);
        const body = await readBodyLimited(request, 8192);
        if (body?.__tooLarge) return json({ success: false, error: "Solicitud demasiado grande" }, 413);
        if (!body || typeof body !== "object") return json({ success: false, error: "Solicitud no válida" }, 400);
        const username = String(body.username || "").trim();
        const password = String(body.password || "");
        if (!username || !password) return json({ success: false, error: "Usuario y contraseña requeridos" }, 400);
        if (username.length > 128 || password.length > 1024) return json({ success: false, error: "Credenciales no válidas" }, 400);

        const attempt = await consumeAdminLoginAttempt(env.DB, request, username);
        if (attempt.attempts > 5) {
          return json({ success: false, error: "Demasiados intentos. Inténtalo de nuevo más tarde.", retryAfterSeconds: attempt.retryAfter }, 429);
        }

        const user = await env.DB.prepare(
          "SELECT id, username, password_hash, role FROM admin_users WHERE username = ? LIMIT 1"
        ).bind(username).first();
        const valid = user && user.role === "admin" ? await verifyPassword(password, user.password_hash) : false;
        if (!valid) return json({ success: false, error: "Credenciales incorrectas" }, 401);
        await clearAdminLoginAttempts(env.DB, attempt.attemptKey);
        const token = await createToken(user, env.AUTH_SECRET);
        return json(
          { success: true, user: { username: user.username, role: user.role } },
          200,
          { "Set-Cookie": adminSessionCookie(token), "Referrer-Policy": "no-referrer" }
        );
      }

      if (request.method === "GET") {
        if (path === "/api/youtube/videos") {
          const continuation = url.searchParams.get("continuation") || "";
          if (continuation.length > 12000) return json({ success:false, error:"Token de paginación no válido" }, 400);
          const page = await getYoutubeVideoPage(continuation);
          // El catálogo y sus páginas son públicos y no dependen de la sesión.
          // La clave de caché incluye la query de continuación, evitando mezclar páginas.
          return json({ success:true, ...page },200,{
            "Cache-Control":"public, max-age=0, s-maxage=300, stale-while-revalidate=60"
          });
        }
        if (path === "/api/emuladores") {
          const catalog = await getEmulatorCatalog();
          await ensureEmulatorVisibilityTable(env.DB);
          await ensureEmulatorCategoryVisibilityTable(env.DB);
          const [itemResult, categoryResult] = await Promise.all([
            env.DB.prepare("SELECT id, visible FROM emulator_visibility").all(),
            env.DB.prepare("SELECT category_slug, visible FROM emulator_category_visibility").all()
          ]);
          const itemVisibility = new Map((itemResult.results || []).map(row => [row.id, Number(row.visible) === 1]));
          const categoryVisibility = new Map((categoryResult.results || []).map(row => [row.category_slug, Number(row.visible) === 1]));
          const items = catalog.items.filter(item => itemVisibility.get(item.id) !== false && categoryVisibility.get(item.categorySlug) !== false);
          return json({success:true,source:catalog.source,updatedAt:catalog.updatedAt,total:items.length,items});
        }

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

        if (path.startsWith("/api/noticias/")) {
          const id = decodeURIComponent(path.slice("/api/noticias/".length));
          if (!id || id.includes("/") || id.length > 200) return json({ success: false, error: "ID de noticia no válido" }, 400);
          const row = await env.DB.prepare(
            "SELECT id, payload_json, views FROM content WHERE id = ? AND type = 'news' AND published = 1 LIMIT 1"
          ).bind(id).first();
          if (!row) return json({ success: false, error: "Noticia no encontrada" }, 404);
          const news = parseContentRow(row);
          return news ? json({ news }) : json({ success: false, error: "Contenido inválido" }, 500);
        }

        if (path.startsWith("/api/posts/")) {
          const id = decodeURIComponent(path.slice("/api/posts/".length));
          if (!id || id.includes("/")) return json({ success: false, error: "ID de publicación no válido" }, 400);
          const row = await env.DB.prepare(
            "SELECT id, payload_json, views FROM content WHERE id = ? AND type = 'post' AND published = 1 LIMIT 1"
          ).bind(id).first();
          if (!row) return json({ success: false, error: "Publicación no encontrada" }, 404);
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

      if (path === "/api/repos/reports" && request.method === "POST") {
        const origin = request.headers.get("Origin");
        if (origin && origin !== BLOGBAZA_ORIGIN) return json({ success: false, error: "Origen no permitido." }, 403);
        const viewer = await verifyDiscordSession(readCookie(request, DISCORD_SESSION_COOKIE), env.AUTH_SECRET);
        if (!viewer?.sub) return json({ success: false, error: "Inicia sesión con Discord para enviar un reporte.", code: "AUTH_REQUIRED" }, 401);
        const body = await readBodyLimited(request, 4096);
        if (body?.__tooLarge) return json({ success: false, error: "El reporte es demasiado grande." }, 413);
        const repoId = validInteractionRepoId(body?.repoId);
        const repoTitle = String(body?.repoTitle || "").trim().slice(0, 180);
        const reason = String(body?.reason || "").trim().toLowerCase();
        const details = String(body?.details || "").trim().slice(0, 1200);
        const allowedReasons = new Set(["incorrect_info", "broken_link", "security", "other"]);
        if (!repoId || !repoTitle || !allowedReasons.has(reason)) return json({ success: false, error: "Datos del reporte no válidos." }, 400);
        if (details.length < 10) return json({ success: false, error: "Describe el problema con al menos 10 caracteres." }, 400);
        await ensureRepoReportsTable(env.DB);
        const nowDate = new Date();
        const now = nowDate.toISOString();
        const dayParts = new Intl.DateTimeFormat("en-US", {
          timeZone: "America/Mexico_City",
          year: "numeric", month: "2-digit", day: "2-digit"
        }).formatToParts(nowDate);
        const dayPart = Object.fromEntries(dayParts.map(part => [part.type, part.value]));
        const reportDay = dayPart.year + "-" + dayPart.month + "-" + dayPart.day;
        // Conserva solo la huella del día actual: borrar un reporte no permite duplicarlo ese mismo día.
        await env.DB.prepare("DELETE FROM repo_report_daily_limits WHERE report_day < ?").bind(reportDay).run();
        const reservation = await env.DB.prepare(`INSERT OR IGNORE INTO repo_report_daily_limits (discord_id,report_day,repo_id)
          SELECT ?,?,? WHERE (SELECT COUNT(*) FROM repo_report_daily_limits WHERE discord_id=? AND report_day=?) < 2`)
          .bind(viewer.sub,reportDay,repoId,viewer.sub,reportDay).run();
        if (!Number(reservation.meta?.changes || 0)) {
          const sameRepo = await env.DB.prepare("SELECT 1 AS found FROM repo_report_daily_limits WHERE discord_id=? AND report_day=? AND repo_id=? LIMIT 1")
            .bind(viewer.sub,reportDay,repoId).first();
          if (sameRepo) return json({ success: false, error: "Ya reportaste este repositorio hoy. Podrás volver a reportarlo mañana." }, 409);
          return json({ success: false, error: "Has alcanzado el límite de 2 reportes de hoy. Inténtalo mañana." }, 429);
        }
        const id = crypto.randomUUID();
        try {
          await env.DB.prepare("INSERT INTO repo_reports (id,repo_id,repo_title,discord_id,reason,details,status,created_at,updated_at) VALUES (?,?,?,?,?,?,'open',?,?)")
            .bind(id,repoId,repoTitle,viewer.sub,reason,details,now,now).run();
        } catch (error) {
          await env.DB.prepare("DELETE FROM repo_report_daily_limits WHERE discord_id=? AND report_day=? AND repo_id=?")
            .bind(viewer.sub,reportDay,repoId).run();
          throw error;
        }
        return json({ success: true, reportId: id }, 201);
      }


      const userReportPreview=path.match(/^\/api\/reports\/([a-f0-9-]{36})$/i);
      if(userReportPreview && request.method==="GET") {
        const viewer=await verifyDiscordSession(readCookie(request,DISCORD_SESSION_COOKIE),env.AUTH_SECRET);
        if(!viewer?.sub) return json({success:false,error:"Inicia sesión con Discord."},401);
        const report=await env.DB.prepare("SELECT id,repo_id,repo_title,reason,details,status,created_at,updated_at FROM repo_reports WHERE id=? AND discord_id=? LIMIT 1").bind(userReportPreview[1],viewer.sub).first();
        if(!report) return json({success:false,error:"No se encontró el reporte o no tienes permiso para verlo."},404);
        return json({success:true,report});
      }

      if (path === "/api/notifications" && request.method === "GET") {
        const viewer=await verifyDiscordSession(readCookie(request,DISCORD_SESSION_COOKIE),env.AUTH_SECRET);
        if(!viewer?.sub) return json({success:false,error:"Inicia sesión con Discord.",code:"AUTH_REQUIRED"},401);
        await ensureSupportTables(env.DB); await cleanupSupportData(env.DB);
        const [notices,tickets]=await Promise.all([
          env.DB.prepare("SELECT id,type,title,message,url,ticket_id,notice_id,report_id,read_at,created_at,expires_at FROM site_notifications WHERE discord_id=? ORDER BY created_at DESC LIMIT 100").bind(viewer.sub).all(),
          env.DB.prepare(`SELECT t.id,t.report_id,t.subject,t.status,t.created_at,t.updated_at,
            (SELECT m.body FROM report_ticket_messages m WHERE m.ticket_id=t.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
            (SELECT m.sender_type FROM report_ticket_messages m WHERE m.ticket_id=t.id ORDER BY m.created_at DESC LIMIT 1) AS last_sender
            FROM report_tickets t WHERE t.discord_id=? ORDER BY t.updated_at DESC LIMIT 50`).bind(viewer.sub).all()
        ]);
        return json({success:true,notifications:notices.results||[],tickets:tickets.results||[]});
      }
      const notificationAction=path.match(/^\/api\/notifications\/([a-f0-9-]{36})\/(ack|read)$/i);
      if(notificationAction && request.method==="POST") {
        const viewer=await verifyDiscordSession(readCookie(request,DISCORD_SESSION_COOKIE),env.AUTH_SECRET);
        if(!viewer?.sub) return json({success:false,error:"Inicia sesión con Discord."},401);
        await ensureSupportTables(env.DB);
        const result=notificationAction[2]==="ack"
          ? await env.DB.prepare("DELETE FROM site_notifications WHERE id=? AND discord_id=?").bind(notificationAction[1],viewer.sub).run()
          : await env.DB.prepare("UPDATE site_notifications SET read_at=? WHERE id=? AND discord_id=?").bind(new Date().toISOString(),notificationAction[1],viewer.sub).run();
        return result.meta?.changes?json({success:true}):json({success:false,error:"Notificación no encontrada."},404);
      }
      const userTicket=path.match(/^\/api\/tickets\/([a-f0-9-]{36})$/i);
      if(userTicket && request.method==="GET") {
        const viewer=await verifyDiscordSession(readCookie(request,DISCORD_SESSION_COOKIE),env.AUTH_SECRET);
        if(!viewer?.sub) return json({success:false,error:"Inicia sesión con Discord."},401);
        await ensureSupportTables(env.DB);
        const ticket=await env.DB.prepare("SELECT id,report_id,subject,status,created_at,updated_at,closed_at FROM report_tickets WHERE id=? AND discord_id=? LIMIT 1").bind(userTicket[1],viewer.sub).first();
        if(!ticket) return json({success:false,error:"Ticket no encontrado."},404);
        const messages=await env.DB.prepare("SELECT id,sender_type,body,created_at FROM report_ticket_messages WHERE ticket_id=? ORDER BY created_at ASC LIMIT 200").bind(ticket.id).all();
        const adminTyping=await env.DB.prepare("SELECT updated_at FROM report_ticket_typing WHERE ticket_id=? AND sender_type='admin' LIMIT 1").bind(ticket.id).first();
        const typing=Boolean(adminTyping?.updated_at && Date.now()-Date.parse(adminTyping.updated_at)<7000);
        await env.DB.prepare("UPDATE site_notifications SET read_at=COALESCE(read_at,?) WHERE discord_id=? AND ticket_id=?").bind(new Date().toISOString(),viewer.sub,ticket.id).run();
        return json({success:true,ticket,messages:messages.results||[],typing});
      }
      const userTicketTyping=path.match(/^\/api\/tickets\/([a-f0-9-]{36})\/typing$/i);
      if(userTicketTyping && request.method==="POST") {
        const origin=request.headers.get("Origin"); if(origin && origin!==BLOGBAZA_ORIGIN) return json({success:false,error:"Origen no permitido."},403);
        const viewer=await verifyDiscordSession(readCookie(request,DISCORD_SESSION_COOKIE),env.AUTH_SECRET);
        if(!viewer?.sub) return json({success:false,error:"Inicia sesión con Discord."},401);
        await ensureSupportTables(env.DB);
        const ticket=await env.DB.prepare("SELECT id,status FROM report_tickets WHERE id=? AND discord_id=? LIMIT 1").bind(userTicketTyping[1],viewer.sub).first();
        if(!ticket) return json({success:false,error:"Ticket no encontrado."},404);
        if(ticket.status!=="open") return json({success:false,error:"Este ticket está cerrado."},409);
        const typingLimit = await consumeActionRateLimit(env.DB, viewer.sub + ":" + ticket.id, "ticket-typing-user", 180, 300);
        if (!typingLimit.allowed) return json({success:false,error:"Has actualizado el indicador de escritura demasiadas veces. Espera un momento."},429,{"Retry-After":String(typingLimit.retryAfter)});
        const body=await readBodyLimited(request,1024);
        if(body?.__tooLarge) return json({success:false,error:"Solicitud demasiado grande."},413);
        if(body?.typing===true) await env.DB.prepare("INSERT INTO report_ticket_typing(ticket_id,sender_type,updated_at) VALUES(?,'user',?) ON CONFLICT(ticket_id,sender_type) DO UPDATE SET updated_at=excluded.updated_at").bind(ticket.id,new Date().toISOString()).run();
        else await env.DB.prepare("DELETE FROM report_ticket_typing WHERE ticket_id=? AND sender_type='user'").bind(ticket.id).run();
        return json({success:true});
      }
      const userTicketMessages=path.match(/^\/api\/tickets\/([a-f0-9-]{36})\/messages$/i);
      if(userTicketMessages && request.method==="POST") {
        const origin=request.headers.get("Origin"); if(origin && origin!==BLOGBAZA_ORIGIN) return json({success:false,error:"Origen no permitido."},403);
        const viewer=await verifyDiscordSession(readCookie(request,DISCORD_SESSION_COOKIE),env.AUTH_SECRET);
        if(!viewer?.sub) return json({success:false,error:"Inicia sesión con Discord."},401);
        await ensureSupportTables(env.DB);
        const body=await readBodyLimited(request,4096); if(body?.__tooLarge) return json({success:false,error:"Mensaje demasiado grande."},413);
        const message=String(body?.message||"").trim(); if(!message || message.length>2000) return json({success:false,error:"El mensaje debe tener entre 1 y 2000 caracteres."},400);
        const ticket=await env.DB.prepare("SELECT id,status FROM report_tickets WHERE id=? AND discord_id=? LIMIT 1").bind(userTicketMessages[1],viewer.sub).first();
        if(!ticket) return json({success:false,error:"Ticket no encontrado."},404);
        if(ticket.status!=="open") return json({success:false,error:"Este ticket está cerrado."},409);
        const messageWindow=new Date(Date.now()-60*60*1000).toISOString();
        const messageCount=await env.DB.prepare("SELECT COUNT(*) AS total FROM report_ticket_messages WHERE ticket_id=? AND sender_type='user' AND sender_id=? AND created_at>=?").bind(ticket.id,viewer.sub,messageWindow).first();
        if(Number(messageCount?.total||0)>=10) return json({success:false,error:"Has enviado muchos mensajes. Espera un momento antes de volver a escribir."},429);
        const now=new Date().toISOString(),id=crypto.randomUUID();
        await env.DB.batch([
          env.DB.prepare("INSERT INTO report_ticket_messages (id,ticket_id,sender_type,sender_id,body,created_at) VALUES (?,?,'user',?,?,?)").bind(id,ticket.id,viewer.sub,message,now),
          env.DB.prepare("UPDATE report_tickets SET updated_at=? WHERE id=?").bind(now,ticket.id)
        ]);
        return json({success:true,message:{id,sender_type:"user",body:message,created_at:now}},201);
      }

      if (path === "/api/repos/interactions" && request.method === "GET") {
        const rawIds = url.searchParams.get("ids") || "";
        // 100 IDs de hasta 180 caracteres más separadores; rechaza entradas
        // desproporcionadas antes de dividirlas y reservar memoria.
        if (rawIds.length > 18200) return json({ success:false, error:"La lista de repositorios es demasiado larga." },400);
        const ids = [...new Set(rawIds.split(",").map(validInteractionRepoId).filter(Boolean))].slice(0, 100);
        const sessionToken = readCookie(request, DISCORD_SESSION_COOKIE);
        const viewer = sessionToken ? await verifyDiscordSession(sessionToken, env.AUTH_SECRET) : null;
        await ensureRepoInteractionTables(env.DB);
        const summary = await getRepoInteractionSummary(env.DB, ids, viewer?.sub || "");
        // Solo los agregados anónimos son compartibles. La respuesta con sesión
        // incluye hearted/voted por cuenta y conserva Cache-Control: no-store.
        const cacheHeaders = sessionToken ? {} : {
          "Cache-Control":"public, max-age=0, s-maxage=10, stale-while-revalidate=30"
        };
        return json({ success: true, interactions: summary },200,cacheHeaders);
      }

      if ((path === "/api/repos/interactions/heart" || path === "/api/repos/interactions/vote") && request.method === "POST") {
        const origin = request.headers.get("Origin");
        if (origin && origin !== BLOGBAZA_ORIGIN) return json({ success: false, error: "Origen no permitido." }, 403);
        const viewer = await verifyDiscordSession(readCookie(request, DISCORD_SESSION_COOKIE), env.AUTH_SECRET);
        if (!viewer?.sub) return json({ success: false, error: "Inicia sesión con Discord para participar.", code: "AUTH_REQUIRED" }, 401);
        const body = await readBody(request);
        const repoId = validInteractionRepoId(body?.repoId);
        if (!repoId) return json({ success: false, error: "Repositorio no válido." }, 400);
        await ensureRepoInteractionTables(env.DB);
        const isHeartAction = path.endsWith("/heart");
        const actionLimit = await consumeActionRateLimit(env.DB, viewer.sub, isHeartAction ? "repo-heart" : "repo-vote", isHeartAction ? 30 : 10, 600);
        if (!actionLimit.allowed) return json({ success:false, error:"Has realizado demasiadas acciones en poco tiempo. Inténtalo de nuevo más tarde." },429,{"Retry-After":String(actionLimit.retryAfter)});
        const now = new Date().toISOString();
        if (isHeartAction) {
          const result = await env.DB.prepare(`INSERT INTO repo_hearts (repo_id, discord_id, active, created_at, updated_at)
            VALUES (?, ?, 1, ?, ?)
            ON CONFLICT(repo_id, discord_id) DO UPDATE SET active = 1 - repo_hearts.active, updated_at = excluded.updated_at
            RETURNING active`).bind(repoId, viewer.sub, now, now).first();
          const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM repo_hearts WHERE repo_id = ? AND active = 1").bind(repoId).first();
          return json({ success: true, action: "heart", hearted: Number(result?.active) === 1, hearts: Number(count?.total) || 0 });
        }
        const inserted = await env.DB.prepare("INSERT OR IGNORE INTO repo_votes (repo_id, discord_id, created_at) VALUES (?, ?, ?)").bind(repoId, viewer.sub, now).run();
        if (!inserted.meta?.changes) return json({ success: false, error: "Ya has votado por este repositorio.", code: "ALREADY_VOTED" }, 409);
        const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM repo_votes WHERE repo_id = ?").bind(repoId).first();
        return json({ success: true, action: "vote", voted: true, votes: Number(count?.total) || 0 });
      }


      // Catálogo público de categorías de Repos: permite reflejar eliminaciones del panel Admin.
      if (path === "/api/taxonomy" && request.method === "GET") {
        const section = String(url.searchParams.get("section") || "").toLowerCase();
        const kind = String(url.searchParams.get("kind") || "category").toLowerCase();
        if (section !== "repos" || kind !== "category") {
          return json({success:false,error:"Sección o tipo de categoría no válido."},400);
        }
        await env.DB.prepare(`CREATE TABLE IF NOT EXISTS content_taxonomy (
          id TEXT PRIMARY KEY, section TEXT NOT NULL, kind TEXT NOT NULL,
          name TEXT NOT NULL, slug TEXT NOT NULL, created_at TEXT NOT NULL,
          UNIQUE(section, kind, slug)
        )`).run();
        const result = await env.DB.prepare(
          "SELECT id,section,kind,name,slug,created_at FROM content_taxonomy WHERE section='repos' AND kind='category' ORDER BY name COLLATE NOCASE"
        ).all();
        return json({success:true,items:result.results || []});
      }

      if (path === "/api/admin/logout" && request.method === "POST") {
        if (!isTrustedAdminWrite(request)) return json({ success: false, error: "Origen no permitido." }, 403);
        const admin = await requireAdmin(request, env);
        if (admin) {
          const now = Math.floor(Date.now() / 1000);
          await env.DB.prepare("DELETE FROM admin_token_revocations WHERE expires_at <= ?").bind(now).run();
          await env.DB.prepare("INSERT OR REPLACE INTO admin_token_revocations (token_hash,expires_at,revoked_at) VALUES (?,?,?)")
            .bind(admin.tokenHash, Number(admin.exp) || now, new Date().toISOString()).run();
        }
        return json({ success: true }, 200, { "Set-Cookie": adminSessionCookie("", 0) });
      }

      if (path.startsWith("/api/admin/")) {
        if (!["GET", "HEAD"].includes(request.method) && !isTrustedAdminWrite(request)) {
          return json({ success: false, error: "Origen no permitido." }, 403);
        }
        const admin = await requireAdmin(request, env);
        if (!admin) return json({ success: false, error: "Sesión no válida o expirada" }, 401);



        if (path === "/api/admin/session" && request.method === "GET") {
          return json({ success: true, user: { username: admin.username, role: admin.role }, expiresAt: admin.exp });
        }

        await ensureSupportTables(env.DB);
        await cleanupSupportData(env.DB);
        if(path==="/api/admin/tickets" && request.method==="GET") {
          const result=await env.DB.prepare(`SELECT t.id,t.report_id,t.discord_id,t.subject,t.status,t.created_at,t.updated_at,t.closed_at,
            r.repo_title,r.repo_id,d.username AS discord_username,d.global_name AS discord_global_name,d.avatar AS discord_avatar,
            (SELECT m.body FROM report_ticket_messages m WHERE m.ticket_id=t.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
            (SELECT m.sender_type FROM report_ticket_messages m WHERE m.ticket_id=t.id ORDER BY m.created_at DESC LIMIT 1) AS last_sender
            FROM report_tickets t LEFT JOIN repo_reports r ON r.id=t.report_id
            LEFT JOIN discord_users d ON d.discord_id=t.discord_id
            ORDER BY CASE WHEN t.status='open' THEN 0 ELSE 1 END,t.updated_at DESC LIMIT 200`).all();
          return json({success:true,items:result.results||[]});
        }
        const adminTicket=path.match(/^\/api\/admin\/tickets\/([a-f0-9-]{36})$/i);
        if(adminTicket && request.method==="GET") {
          const ticket=await env.DB.prepare("SELECT t.*,r.repo_title,r.repo_id,d.username AS discord_username,d.global_name AS discord_global_name,d.avatar AS discord_avatar FROM report_tickets t LEFT JOIN repo_reports r ON r.id=t.report_id LEFT JOIN discord_users d ON d.discord_id=t.discord_id WHERE t.id=? LIMIT 1").bind(adminTicket[1]).first();
          if(!ticket) return json({success:false,error:"Ticket no encontrado."},404);
          const messages=await env.DB.prepare("SELECT id,sender_type,sender_id,body,created_at FROM report_ticket_messages WHERE ticket_id=? ORDER BY created_at ASC LIMIT 200").bind(ticket.id).all();
          const userTyping=await env.DB.prepare("SELECT updated_at FROM report_ticket_typing WHERE ticket_id=? AND sender_type='user' LIMIT 1").bind(ticket.id).first();
          const typing=Boolean(userTyping?.updated_at && Date.now()-Date.parse(userTyping.updated_at)<7000);
          return json({success:true,ticket,messages:messages.results||[],typing});
        }
        const adminTicketTyping=path.match(/^\/api\/admin\/tickets\/([a-f0-9-]{36})\/typing$/i);
        if(adminTicketTyping && request.method==="POST") {
          const ticket=await env.DB.prepare("SELECT id,status FROM report_tickets WHERE id=? LIMIT 1").bind(adminTicketTyping[1]).first();
          if(!ticket) return json({success:false,error:"Ticket no encontrado."},404);
          if(ticket.status!=="open") return json({success:false,error:"Este ticket está cerrado."},409);
          const typingLimit = await consumeActionRateLimit(env.DB, "admin:" + admin.username + ":" + ticket.id, "ticket-typing-admin", 180, 300);
          if (!typingLimit.allowed) return json({success:false,error:"Has actualizado el indicador de escritura demasiadas veces. Espera un momento."},429,{"Retry-After":String(typingLimit.retryAfter)});
          const body=await readBodyLimited(request,1024);
          if(body?.__tooLarge) return json({success:false,error:"Solicitud demasiado grande."},413);
          if(body?.typing===true) await env.DB.prepare("INSERT INTO report_ticket_typing(ticket_id,sender_type,updated_at) VALUES(?,'admin',?) ON CONFLICT(ticket_id,sender_type) DO UPDATE SET updated_at=excluded.updated_at").bind(ticket.id,new Date().toISOString()).run();
          else await env.DB.prepare("DELETE FROM report_ticket_typing WHERE ticket_id=? AND sender_type='admin'").bind(ticket.id).run();
          return json({success:true});
        }
        const adminTicketMessages=path.match(/^\/api\/admin\/tickets\/([a-f0-9-]{36})\/messages$/i);
        if(adminTicketMessages && request.method==="POST") {
          const body=await readBodyLimited(request,4096); if(body?.__tooLarge) return json({success:false,error:"Mensaje demasiado grande."},413);
          const message=String(body?.message||"").trim(); if(!message || message.length>2000) return json({success:false,error:"El mensaje debe tener entre 1 y 2000 caracteres."},400);
          const ticket=await env.DB.prepare("SELECT id,discord_id,status,subject FROM report_tickets WHERE id=? LIMIT 1").bind(adminTicketMessages[1]).first();
          if(!ticket) return json({success:false,error:"Ticket no encontrado."},404);
          if(ticket.status!=="open") return json({success:false,error:"Este ticket está cerrado."},409);
          const now=new Date().toISOString(),id=crypto.randomUUID();
          await env.DB.batch([
            env.DB.prepare("INSERT INTO report_ticket_messages (id,ticket_id,sender_type,sender_id,body,created_at) VALUES (?,?,'admin','admin',?,?)").bind(id,ticket.id,message,now),
            env.DB.prepare("UPDATE report_tickets SET updated_at=? WHERE id=?").bind(now,ticket.id)
          ]);
          await createSiteNotification(env.DB,{discordId:ticket.discord_id,type:"ticket_reply",title:"Nueva respuesta de Blogbaza",message:"La administración respondió a tu ticket: "+ticket.subject,url:"/notifications.html?ticket="+ticket.id,ticketId:ticket.id});
          return json({success:true,message:{id,sender_type:"admin",body:message,created_at:now}},201);
        }
        const closeTicket=path.match(/^\/api\/admin\/tickets\/([a-f0-9-]{36})\/close$/i);
        if(closeTicket && request.method==="POST") {
          const ticket=await env.DB.prepare("SELECT id FROM report_tickets WHERE id=? LIMIT 1").bind(closeTicket[1]).first();
          if(!ticket) return json({success:false,error:"Ticket no encontrado."},404);
          const now=new Date().toISOString();
          await env.DB.batch([
            env.DB.prepare("DELETE FROM report_ticket_messages WHERE ticket_id=?").bind(ticket.id),
            env.DB.prepare("DELETE FROM site_notifications WHERE ticket_id=?").bind(ticket.id),
            env.DB.prepare("DELETE FROM report_ticket_typing WHERE ticket_id=?").bind(ticket.id),
            env.DB.prepare("UPDATE report_tickets SET status='closed',updated_at=?,closed_at=? WHERE id=?").bind(now,now,ticket.id)
          ]);
          return json({success:true,closed:true,conversationDeleted:true});
        }
        const openTicket=path.match(/^\/api\/admin\/repo-reports\/([a-f0-9-]{36})\/ticket$/i);
        if(openTicket && request.method==="POST") {
          await ensureRepoReportsTable(env.DB);
          const body=await readBodyLimited(request,4096); if(body?.__tooLarge) return json({success:false,error:"Mensaje demasiado grande."},413);
          const opening=String(body?.message||"").trim(); if(!opening || opening.length>2000) return json({success:false,error:"Escribe un mensaje inicial de hasta 2000 caracteres."},400);
          const report=await env.DB.prepare("SELECT id,discord_id,repo_title FROM repo_reports WHERE id=? LIMIT 1").bind(openTicket[1]).first();
          if(!report) return json({success:false,error:"Reporte no encontrado."},404);
          const existing=await env.DB.prepare("SELECT id,status FROM report_tickets WHERE report_id=? LIMIT 1").bind(report.id).first();
          if(existing) return json({success:false,error:existing.status==="open"?"Este reporte ya tiene un ticket abierto.":"Este reporte ya tuvo un ticket cerrado.",ticketId:existing.id},409);
          const id=crypto.randomUUID(),now=new Date().toISOString();
          try {
            await env.DB.batch([
              env.DB.prepare("INSERT INTO report_tickets (id,report_id,discord_id,subject,status,created_at,updated_at) VALUES (?,?,?,?,'open',?,?)").bind(id,report.id,report.discord_id,"Seguimiento: "+report.repo_title,now,now),
              env.DB.prepare("INSERT INTO report_ticket_messages (id,ticket_id,sender_type,sender_id,body,created_at) VALUES (?,?,'admin','admin',?,?)").bind(crypto.randomUUID(),id,opening,now)
            ]);
          } catch (error) {
            const racedTicket = await env.DB.prepare("SELECT id,status FROM report_tickets WHERE report_id=? LIMIT 1").bind(report.id).first();
            if (racedTicket) return json({success:false,error:racedTicket.status==="open"?"Este reporte ya tiene un ticket abierto.":"Este reporte ya tuvo un ticket cerrado.",ticketId:racedTicket.id},409);
            throw error;
          }
          await createSiteNotification(env.DB,{discordId:report.discord_id,type:"ticket_opened",title:"La administración abrió un ticket",message:"Hay un mensaje nuevo sobre tu reporte de "+report.repo_title,url:"/notifications.html?ticket="+id,ticketId:id});
          return json({success:true,ticketId:id},201);
        }
        if(path==="/api/admin/notices" && request.method==="GET") {
          const result=await env.DB.prepare("SELECT id,title,message,url,created_at,expires_at FROM admin_notices ORDER BY created_at DESC LIMIT 100").all();
          return json({success:true,items:result.results||[]});
        }
        if(path==="/api/admin/notices" && request.method==="POST") {
          const body=await readBodyLimited(request,4096); if(body?.__tooLarge) return json({success:false,error:"Aviso demasiado grande."},413);
          const title=String(body?.title||"").trim().slice(0,120),message=String(body?.message||"").trim().slice(0,1500),rawUrl=String(body?.url||"").trim();
          let noticeUrl="";
          if(rawUrl) { if(rawUrl.startsWith("/") && !rawUrl.startsWith("//")) noticeUrl=rawUrl.slice(0,500); else { try { const u=new URL(rawUrl); if(u.protocol!=="https:" || u.username || u.password) throw new Error(); noticeUrl=u.toString().slice(0,500); } catch { return json({success:false,error:"El enlace debe ser una ruta interna o URL HTTPS válida."},400); } } }
          if(title.length<3 || message.length<3) return json({success:false,error:"El título y el mensaje deben tener al menos 3 caracteres."},400);
          const days=Number(body?.expiresInDays||30); if(![7,30,90].includes(days)) return json({success:false,error:"La vigencia debe ser de 7, 30 o 90 días."},400);
          const id=crypto.randomUUID(),now=new Date().toISOString(),expires=new Date(Date.now()+days*86400000).toISOString();
          await env.DB.prepare("INSERT INTO admin_notices (id,title,message,url,created_at,expires_at) VALUES (?,?,?,?,?,?)").bind(id,title,message,noticeUrl,now,expires).run();
          await ensureDiscordUsersTable(env.DB);
          const users=await env.DB.prepare("SELECT discord_id FROM discord_users LIMIT 5000").all();
          const statements=(users.results||[]).map(user=>env.DB.prepare("INSERT INTO site_notifications (id,discord_id,type,title,message,url,notice_id,created_at,expires_at) VALUES (?,?,'admin_notice',?,?,?,?,?,?)").bind(crypto.randomUUID(),user.discord_id,title,message,noticeUrl,id,now,expires));
          for(let i=0;i<statements.length;i+=100) await env.DB.batch(statements.slice(i,i+100));
          return json({success:true,id,recipients:statements.length},201);
        }
        const deleteNotice=path.match(/^\/api\/admin\/notices\/([a-f0-9-]{36})$/i);
        if(deleteNotice && request.method==="DELETE") {
          await env.DB.batch([env.DB.prepare("DELETE FROM site_notifications WHERE notice_id=?").bind(deleteNotice[1]),env.DB.prepare("DELETE FROM admin_notices WHERE id=?").bind(deleteNotice[1])]);
          return json({success:true,deleted:true});
        }

        if (path === "/api/admin/repo-reports" && request.method === "GET") {
          await ensureRepoReportsTable(env.DB);
          const status = String(url.searchParams.get("status") || "").toLowerCase();
          const allowed = new Set(["open", "reviewing", "resolved", "dismissed"]);
          if (status && !allowed.has(status)) return json({ success: false, error: "Estado no válido." }, 400);
          const query = status
            ? env.DB.prepare("SELECT r.id,r.repo_id,r.repo_title,r.discord_id,r.reason,r.details,r.status,r.created_at,r.updated_at,t.id AS ticket_id,t.status AS ticket_status FROM repo_reports r LEFT JOIN report_tickets t ON t.report_id=r.id WHERE r.status=? ORDER BY r.created_at DESC LIMIT 200").bind(status)
            : env.DB.prepare("SELECT r.id,r.repo_id,r.repo_title,r.discord_id,r.reason,r.details,r.status,r.created_at,r.updated_at,t.id AS ticket_id,t.status AS ticket_status FROM repo_reports r LEFT JOIN report_tickets t ON t.report_id=r.id ORDER BY r.created_at DESC LIMIT 200");
          const result = await query.all();
          return json({ success: true, items: result.results || [] });
        }

        const repoReportMatch = path.match(/^\/api\/admin\/repo-reports\/([a-f0-9-]{36})$/i);
        if (repoReportMatch && (request.method === "PATCH" || request.method === "DELETE")) {
          await ensureRepoReportsTable(env.DB);
          const id = repoReportMatch[1];
          if (request.method === "DELETE") {
            const results = await env.DB.batch([
              env.DB.prepare("DELETE FROM report_ticket_messages WHERE ticket_id IN (SELECT id FROM report_tickets WHERE report_id=?)").bind(id),
              env.DB.prepare("DELETE FROM site_notifications WHERE ticket_id IN (SELECT id FROM report_tickets WHERE report_id=?)").bind(id),
              env.DB.prepare("DELETE FROM report_ticket_typing WHERE ticket_id IN (SELECT id FROM report_tickets WHERE report_id=?)").bind(id),
              env.DB.prepare("DELETE FROM report_tickets WHERE report_id=?").bind(id),
              env.DB.prepare("DELETE FROM repo_reports WHERE id=?").bind(id)
            ]);
            if (!results?.[4]?.meta?.changes) return json({ success: false, error: "Reporte no encontrado." }, 404);
            return json({ success: true, id, deleted: true });
          }
          const body = await readBodyLimited(request, 2048);
          if (body?.__tooLarge) return json({ success: false, error: "Solicitud demasiado grande." }, 413);
          const status = String(body?.status || "").toLowerCase();
          if (!["open", "reviewing", "resolved", "dismissed"].includes(status)) return json({ success: false, error: "Estado no válido." }, 400);
          const previous = await env.DB.prepare("SELECT id,discord_id,repo_title,status FROM repo_reports WHERE id=? LIMIT 1").bind(id).first();
          const result = await env.DB.prepare("UPDATE repo_reports SET status=?,updated_at=? WHERE id=?")
            .bind(status,new Date().toISOString(),id).run();
          if (!result.meta?.changes) return json({ success: false, error: "Reporte no encontrado." }, 404);
          if(previous && ["reviewing","resolved","dismissed"].includes(status) && previous.status!==status) {
            const statusLabels={reviewing:"En revisión",resolved:"Resuelto",dismissed:"Descartado"};
            await createSiteNotification(env.DB,{discordId:previous.discord_id,type:"report_status",title:"Reporte "+statusLabels[status],message:"El estado de tu reporte de "+previous.repo_title+" cambió a "+statusLabels[status]+".",url:"/notifications.html",reportId:previous.id});
          }
          return json({ success: true, id, status });
        }

        if (path === "/api/admin/maintenance/storage" && request.method === "GET") {
          const token = env.CLOUDFLARE_D1_READ_TOKEN;
          const accountId = env.CLOUDFLARE_ACCOUNT_ID;
          const databaseId = env.D1_DATABASE_ID;
          if (!token || !accountId || !databaseId) {
            return json({ success: false, configured: false, error: "Falta configurar CLOUDFLARE_D1_READ_TOKEN y CLOUDFLARE_ACCOUNT_ID como secretos/variables del Worker." }, 503);
          }
          const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/d1/database/${encodeURIComponent(databaseId)}`, {
            headers: { Authorization: "Bearer " + token, Accept: "application/json" },
            signal: AbortSignal.timeout(10000)
          });
          const payload = await response.json().catch(() => ({}));
          if (!response.ok || !payload.success) return json({ success: false, error: "Cloudflare no pudo consultar el almacenamiento D1." }, 502);
          return json({ success: true, database: payload.result?.name || "blogbaza-db", sizeBytes: Number(payload.result?.file_size) || 0, measuredAt: new Date().toISOString(), cachePurgeAvailable: Boolean(env.CLOUDFLARE_CACHE_PURGE_TOKEN && env.CLOUDFLARE_ZONE_ID) });
        }

        if (path === "/api/admin/maintenance/cache-purge" && request.method === "POST") {
          const token = env.CLOUDFLARE_CACHE_PURGE_TOKEN;
          const zoneId = env.CLOUDFLARE_ZONE_ID;
          if (!token || !zoneId) return json({ success: false, configured: false, error: "Falta configurar CLOUDFLARE_CACHE_PURGE_TOKEN y CLOUDFLARE_ZONE_ID en el Worker." }, 503);
          const response = await fetch(`https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(zoneId)}/purge_cache`, {
            method: "POST",
            headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ purge_everything: true }),
            signal: AbortSignal.timeout(15000)
          });
          const payload = await response.json().catch(() => ({}));
          if (!response.ok || !payload.success) return json({ success: false, error: "Cloudflare no pudo purgar la caché del sitio." }, 502);
          return json({ success: true, purged: true, message: "La purga de caché de Cloudflare fue solicitada." });
        }

        if (path === "/api/admin/maintenance/purge-reports" && request.method === "POST") {
          await ensureRepoReportsTable(env.DB);
          const body = await readBodyLimited(request, 2048);
          if (body?.__tooLarge) return json({ success: false, error: "Solicitud demasiado grande." }, 413);
          const days = Number(body?.olderThanDays);
          if (![30, 90, 180].includes(days)) return json({ success: false, error: "Selecciona una antigüedad permitida." }, 400);
          const cutoff = new Date(Date.now() - days * 86400000).toISOString();
          const oldReports = await env.DB.prepare("SELECT id FROM repo_reports WHERE status IN ('resolved','dismissed') AND updated_at < ?").bind(cutoff).all();
          const ids = (oldReports.results || []).map(row => row.id);
          const cleanupStatements = [];
          for (const reportId of ids) {
            cleanupStatements.push(
              env.DB.prepare("DELETE FROM report_ticket_messages WHERE ticket_id IN (SELECT id FROM report_tickets WHERE report_id=?)").bind(reportId),
              env.DB.prepare("DELETE FROM site_notifications WHERE ticket_id IN (SELECT id FROM report_tickets WHERE report_id=?)").bind(reportId),
              env.DB.prepare("DELETE FROM report_tickets WHERE report_id=?").bind(reportId)
            );
            if (cleanupStatements.length >= 99) await env.DB.batch(cleanupStatements.splice(0, 99));
          }
          if (cleanupStatements.length) await env.DB.batch(cleanupStatements);
          const result = await env.DB.prepare("DELETE FROM repo_reports WHERE status IN ('resolved','dismissed') AND updated_at < ?").bind(cutoff).run();
          return json({ success: true, deleted: Number(result.meta?.changes) || 0, reportsProcessed: ids.length, olderThanDays: days, cutoff });
        }

        if (path === "/api/admin/taxonomy" && (request.method === "GET" || request.method === "POST")) {
          await env.DB.prepare(`CREATE TABLE IF NOT EXISTS content_taxonomy (
            id TEXT PRIMARY KEY, section TEXT NOT NULL, kind TEXT NOT NULL,
            name TEXT NOT NULL, slug TEXT NOT NULL, created_at TEXT NOT NULL,
            UNIQUE(section, kind, slug)
          )`).run();
          if (request.method === "GET") {
            const section = String(url.searchParams.get("section") || "").toLowerCase();
            const kind = String(url.searchParams.get("kind") || "").toLowerCase();
            // Migración única: incorpora al catálogo las categorías que ya ofrecía
            // el publicador de Repos, sin duplicarlas ni volver a crearlas si se borran.
            if (section === "repos" && (!kind || kind === "category")) {
              await env.DB.prepare(`CREATE TABLE IF NOT EXISTS content_taxonomy_migrations (
                key TEXT PRIMARY KEY, applied_at TEXT NOT NULL
              )`).run();
              const migration = await env.DB.prepare(
                "SELECT key FROM content_taxonomy_migrations WHERE key='seed_legacy_repo_categories' LIMIT 1"
              ).first();
              if (!migration) {
                const now = new Date().toISOString();
                const defaults = [
                  ["legacy-repos-xbox", "Emuladores / Consolas", "xbox"],
                  ["legacy-repos-scripts", "BIOS & DEP", "scripts"],
                  ["legacy-repos-utilidades", "Utilidades PC", "utilidades"]
                ];
                for (const [id, name, slug] of defaults) {
                  await env.DB.prepare(
                    "INSERT OR IGNORE INTO content_taxonomy (id,section,kind,name,slug,created_at) VALUES (?,'repos','category',?,?,?)"
                  ).bind(id,name,slug,now).run();
                }
                await env.DB.prepare(
                  "INSERT OR IGNORE INTO content_taxonomy_migrations (key,applied_at) VALUES ('seed_legacy_repo_categories',?)"
                ).bind(now).run();
              }
            }
            // Registra la categoría predeterminada General en el catálogo de Posts.
            // Se ejecuta una sola vez y no modifica publicaciones ni recrea categorías borradas.
            if (section === "posts" && (!kind || kind === "category")) {
              await env.DB.prepare(`CREATE TABLE IF NOT EXISTS content_taxonomy_migrations (
                key TEXT PRIMARY KEY, applied_at TEXT NOT NULL
              )`).run();
              const migration = await env.DB.prepare(
                "SELECT key FROM content_taxonomy_migrations WHERE key='seed_default_posts_general' LIMIT 1"
              ).first();
              if (!migration) {
                const now = new Date().toISOString();
                await env.DB.prepare(
                  "INSERT OR IGNORE INTO content_taxonomy (id,section,kind,name,slug,created_at) VALUES ('default-posts-general','posts','category','General','general',?)"
                ).bind(now).run();
                await env.DB.prepare(
                  "INSERT OR IGNORE INTO content_taxonomy_migrations (key,applied_at) VALUES ('seed_default_posts_general',?)"
                ).bind(now).run();
              }
            }
            if (section && !["noticias", "posts", "repos"].includes(section)) return json({success:false,error:"Sección no válida."},400);
            if (kind && !["category", "tag", "api-category"].includes(kind)) return json({success:false,error:"Tipo de etiqueta no válido."},400);
            if (kind === "api-category" && !["noticias","repos"].includes(section)) return json({success:false,error:"Las categorías de API solo están disponibles para Noticias y Repositorios."},400);
            if (kind === "api-category" && section === "noticias") {
              const newsRows = await env.DB.prepare("SELECT payload_json FROM content WHERE type='news'").all();
              const unique = new Map();
              for (const row of newsRows.results || []) {
                try {
                  const payload = JSON.parse(row.payload_json || "{}");
                  const values = Array.isArray(payload.rssCategories) ? payload.rssCategories : [];
                  for (const raw of values) {
                    const name = String(raw || "").trim().replace(/\\s+/g," ").slice(0,60);
                    const slug = name.normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,64);
                    if (name && slug && !unique.has(slug)) unique.set(slug,{id:"api-news-"+slug,section:"noticias",kind:"api-category",name,slug,created_at:""});
                  }
                } catch {}
              }
              return json({success:true,items:[...unique.values()].sort((a,b)=>a.name.localeCompare(b.name,"es"))});
            }
            if (kind === "api-category" && section === "repos") {
              const upstream = await fetch("https://emulationrevival.github.io/api/catalog.json", {
                headers:{Accept:"application/json"},
                cf:{cacheTtl:300,cacheEverything:true}
              });
              if (!upstream.ok) return json({success:false,error:"No se pudo consultar el catálogo API de Repositorios."},502);
              const catalog = await readResponseJsonLimited(upstream, 5 * 1024 * 1024);
              const unique = new Map();
              for (const item of Array.isArray(catalog.items) ? catalog.items : []) {
                const rawName = String(item.category || item.categorySlug || "").trim();
                const name = rawName.replace(/\\s+/g," ").slice(0,60);
                const slug = String(item.categorySlug || name).normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,64);
                if (name && slug && !unique.has(slug)) unique.set(slug,{id:"api-repos-"+slug,section:"repos",kind:"api-category",name,slug,created_at:""});
              }
              return json({success:true,items:[...unique.values()].sort((a,b)=>a.name.localeCompare(b.name,"es"))});
            }
            const result = await env.DB.prepare(
              "SELECT id,section,kind,name,slug,created_at FROM content_taxonomy WHERE (?='' OR section=?) AND (?='' OR kind=?) ORDER BY section,kind,name COLLATE NOCASE"
            ).bind(section,section,kind,kind).all();
            return json({success:true,items:result.results || []});
          }
          const body = await readBody(request);
          const section = String(body?.section || "").toLowerCase();
          const kind = String(body?.kind || "").toLowerCase();
          const name = String(body?.name || "").trim().replace(/\s+/g," ").slice(0,60);
          const slug = name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,64);
          if (!["noticias","posts","repos"].includes(section) || !["category","tag"].includes(kind) || name.length < 2 || !slug) {
            return json({success:false,error:"Sección, tipo o nombre no válido."},400);
          }
          const id = crypto.randomUUID();
          try {
            await env.DB.prepare("INSERT INTO content_taxonomy (id,section,kind,name,slug,created_at) VALUES (?,?,?,?,?,?)")
              .bind(id,section,kind,name,slug,new Date().toISOString()).run();
          } catch {
            return json({success:false,error:"Ya existe una categoría o etiqueta con ese nombre en esta sección."},409);
          }
          return json({success:true,item:{id,section,kind,name,slug}},201);
        }
        const taxonomyMatch = path.match(/^\/api\/admin\/taxonomy\/([^/]+)$/);
        if (taxonomyMatch && (request.method === "PUT" || request.method === "DELETE")) {
          await env.DB.prepare(`CREATE TABLE IF NOT EXISTS content_taxonomy (
            id TEXT PRIMARY KEY, section TEXT NOT NULL, kind TEXT NOT NULL,
            name TEXT NOT NULL, slug TEXT NOT NULL, created_at TEXT NOT NULL,
            UNIQUE(section, kind, slug)
          )`).run();
          const id = decodeURIComponent(taxonomyMatch[1]);
          if (request.method === "DELETE") {
            const result = await env.DB.prepare("DELETE FROM content_taxonomy WHERE id=?").bind(id).run();
            return result.meta?.changes ? json({success:true,id}) : json({success:false,error:"Elemento no encontrado."},404);
          }
          const body = await readBody(request);
          const name = String(body?.name || "").trim().replace(/\s+/g," ").slice(0,60);
          const slug = name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,64);
          if (name.length < 2 || !slug) return json({success:false,error:"Nombre no válido."},400);
          const existingCategory = await env.DB.prepare("SELECT id,section,kind,name,slug FROM content_taxonomy WHERE id=? LIMIT 1").bind(id).first();
          if (!existingCategory) return json({success:false,error:"Elemento no encontrado."},404);
          try {
            const statements = [
              env.DB.prepare("UPDATE content_taxonomy SET name=?,slug=? WHERE id=?")
                .bind(name,slug,id)
            ];

            // Al renombrar una categoría manual de Repos, prepara los IDs afectados
            // y aplica todos los cambios en una única transacción D1.
            if (existingCategory.section === "repos" && existingCategory.kind === "category") {
              const rows = await env.DB.prepare(
                "SELECT id,payload_json FROM content WHERE type IN ('resource','repos','repo')"
              ).all();
              const normalizeCategorySlug = value => String(value || "").trim().normalize("NFD")
                .replace(/[\u0300-\u036f]/g,"").toLowerCase()
                .replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
              const matchingIds = [];
              for (const row of rows.results || []) {
                let item;
                try { item = JSON.parse(row.payload_json || "{}"); } catch { continue; }
                if (!item || typeof item !== "object" || Array.isArray(item)) continue;
                const savedValues = [item.categorySlug,item.categoria,item.category]
                  .filter(value => value !== undefined && value !== null);
                if (savedValues.some(value => normalizeCategorySlug(value) === existingCategory.slug)) {
                  matchingIds.push(row.id);
                }
              }
              statements.push(
                env.DB.prepare(`UPDATE content
                  SET payload_json=json_set(payload_json,'$.categoria',?,'$.category',?,'$.categorySlug',?),
                      updated_at=?
                  WHERE type IN ('resource','repos','repo')
                    AND json_type(payload_json)='object'
                    AND id IN (SELECT value FROM json_each(?))
                    AND EXISTS (SELECT 1 FROM content_taxonomy WHERE id=? AND slug=? AND name=?)`)
                  .bind(name,name,slug,new Date().toISOString(),JSON.stringify(matchingIds),id,slug,name)
              );
            }

            const results = await env.DB.batch(statements);
            if (!results[0]?.meta?.changes) return json({success:false,error:"Elemento no encontrado."},404);
            return json({success:true,id,name,slug,previousSlug:existingCategory.slug});
          } catch(error) {
            if (String(error?.message || "").toLowerCase().includes("unique")) {
              return json({success:false,error:"Ya existe otro elemento con ese nombre."},409);
            }
            throw error;
          }
        }

        if (path === "/api/admin/news-sources" && request.method === "GET") {
          await ensureNewsSourceTables(env.DB);
          const result = await env.DB.prepare("SELECT * FROM news_sources ORDER BY created_at ASC").all();
          return json({ success:true, items:result.results || [] });
        }
        if (path === "/api/admin/news-sources" && request.method === "POST") {
          await ensureNewsSourceTables(env.DB);
          const body = await readBody(request);
          if (String(body?.platform || "").toLowerCase() === "rss") {
            let feedUrl;
            try { feedUrl=validateRssFeedUrl(body?.feedUrl); } catch(error) { return json({success:false,error:error.message},400); }
            const normalizedUrl=feedUrl.toString();
            const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(normalizedUrl));
            const key=Array.from(new Uint8Array(digest)).map(byte=>byte.toString(16).padStart(2,"0")).join("").slice(0,32);
            const id="rss_"+key,displayName=String(body?.displayName||feedUrl.hostname).trim().slice(0,80)||feedUrl.hostname;
            const existingFeed=await env.DB.prepare("SELECT id FROM news_sources WHERE platform='rss' AND feed_url=? LIMIT 1").bind(normalizedUrl).first();
            if (existingFeed) return json({success:false,error:"Este RSS ya está registrado."},409);
            try { await env.DB.prepare("INSERT INTO news_sources (id,platform,handle,display_name,active,created_at,feed_url) VALUES (?,'rss',?,?,1,?,?)").bind(id,key,displayName,new Date().toISOString(),normalizedUrl).run(); }
            catch { return json({success:false,error:"Este RSS ya está registrado."},409); }
            return json({success:true,id,handle:key,platform:"rss",feedUrl:normalizedUrl,displayName},201);
          }
          const handle = String(body?.handle || "").replace(/^@/, "").trim();
          if (!/^[A-Za-z0-9_]{1,15}$/.test(handle)) return json({ success:false,error:"Usuario de X no válido." },400);
          const id = "x_" + handle.toLowerCase();
          try {
            await env.DB.prepare("INSERT INTO news_sources (id,platform,handle,display_name,active,created_at) VALUES (?,'x',?,?,1,?)")
              .bind(id,handle,String(body?.displayName || handle).slice(0,80),new Date().toISOString()).run();
          } catch { return json({ success:false,error:"Esta fuente ya está registrada." },409); }
          return json({ success:true,id,handle,platform:"x" },201);
        }
        const resetVandalMatch = path.match(/^\/api\/admin\/news-sources\/([^/]+)\/reset-vandal$/);
        if (resetVandalMatch && request.method === "POST") {
          await ensureNewsSourceTables(env.DB);
          const sourceId = decodeURIComponent(resetVandalMatch[1]);
          const source = await env.DB.prepare("SELECT * FROM news_sources WHERE id=? LIMIT 1").bind(sourceId).first();
          if (!source) return json({success:false,error:"Fuente no encontrada."},404);
          if (String(source.platform || "").toLowerCase() !== "rss" || String(source.handle || "").toLowerCase() !== "vandal") {
            return json({success:false,error:"Esta operación solo está permitida para la fuente RSS de Vandal."},400);
          }
          const body = await readBody(request);
          if (body?.confirm !== "BORRAR_PUBLICACIONES_VANDAL") {
            return json({success:false,error:"Falta la confirmación explícita para limpiar las publicaciones de Vandal."},400);
          }
          const outcome = await withNewsSourceSyncLock(env.DB, source, async () => {
            // Comprobar que el RSS está disponible y trae contenido antes de borrar registros.
            const timeline = await fetchRssNewsFeed(source.feed_url || "https://vandal.elespanol.com/xml.cgi");
            if (!Array.isArray(timeline.tweets) || timeline.tweets.length === 0) {
              throw new Error("El RSS no devolvió noticias; no se eliminó ninguna publicación.");
            }
            const linked = await env.DB.prepare(
              `SELECT c.id, c.payload_json,
                (SELECT COUNT(*) FROM news_source_posts other WHERE other.content_id=c.id AND other.source_id<>?) AS other_links
               FROM content c INNER JOIN news_source_posts p ON p.content_id=c.id
               WHERE p.source_id=? AND c.type='news'`
            ).bind(sourceId,sourceId).all();
            const idsToDelete = [];
            for (const row of linked.results || []) {
              try {
                const payload = JSON.parse(row.payload_json || "{}");
                if (String(payload.sourcePlatform || "").toLowerCase() === "rss" && Number(row.other_links || 0) === 0) {
                  idsToDelete.push(row.id);
                }
              } catch {}
            }
            let deleted = 0;
            for (const id of idsToDelete) {
              const result = await env.DB.prepare("DELETE FROM content WHERE id=? AND type='news'").bind(id).run();
              deleted += Number(result.meta?.changes || 0);
            }
            await env.DB.prepare("DELETE FROM news_source_posts WHERE source_id=?").bind(sourceId).run();
            const sync = await syncNewsSource(env.DB, source, {timeline});
            const resetAt = new Date().toISOString();
            await env.DB.prepare("UPDATE news_sources SET last_deleted_count=?,last_deleted_at=?,imported_count=? WHERE id=?")
              .bind(deleted,resetAt,sync.importedCount,sourceId).run();
            await env.DB.prepare("INSERT INTO news_source_events (id,source_id,event_type,affected_count,created_at,details) VALUES (?,?,?,?,?,?)")
              .bind(crypto.randomUUID(),sourceId,"reset_vandal",deleted,resetAt,JSON.stringify({imported:sync.imported,skipped:sync.skipped,fetched:sync.fetched})).run();
            return {sourceId,handle:source.handle,deleted,imported:sync.imported,skipped:sync.skipped,fetched:sync.fetched,importedCount:sync.importedCount,deletedAt:resetAt};
          });
          if (outcome?.locked) return json({success:false,busy:true,error:"Esta fuente ya se está sincronizando. Inténtalo de nuevo en unos minutos."},409);
          return json({success:true,outcome});
        }
        const backfillMatch = path.match(/^\/api\/admin\/news-sources\/([^/]+)\/backfill$/);
        if (backfillMatch && request.method === "POST") {
          await ensureNewsSourceTables(env.DB);
          const sourceId = decodeURIComponent(backfillMatch[1]);
          const source = await env.DB.prepare("SELECT * FROM news_sources WHERE id=? LIMIT 1").bind(sourceId).first();
          if (!source) return json({success:false,error:"Fuente no encontrada."},404);
          try {
            const outcome = await withNewsSourceSyncLock(env.DB, source, async () => {
              // Quitar solo vínculos huérfanos de esta fuente antes de intentar la importación histórica.
              const cleanup = await env.DB.prepare(`DELETE FROM news_source_posts
                WHERE source_id=? AND NOT EXISTS (
                  SELECT 1 FROM content c WHERE c.id=news_source_posts.content_id AND c.type='news'
                )`).bind(sourceId).run();
              const orphanMappingsRemoved = Number(cleanup.meta?.changes || 0);
              if (orphanMappingsRemoved) {
                await env.DB.prepare("INSERT INTO news_source_events (id,source_id,event_type,affected_count,created_at,details) VALUES (?,?,?,?,?,?)")
                  .bind(crypto.randomUUID(),sourceId,"orphan_mapping_cleanup",orphanMappingsRemoved,new Date().toISOString(),"Vínculos de importación sin publicación asociada; se liberaron para reimportar.").run();
              }
              const sync = await syncNewsSource(env.DB, source, {history:true});
              return {...sync,orphanMappingsRemoved};
            });
            if (outcome?.locked) return json({success:false,busy:true,error:"Esta fuente ya se está sincronizando. Inténtalo de nuevo en unos minutos."},409);
            return json({success:true,outcome});
          } catch(error) {
            const message=String(error?.message || "No se pudieron recuperar publicaciones anteriores.").slice(0,500);
            await env.DB.prepare("UPDATE news_sources SET last_synced_at=?,last_error=? WHERE id=?")
              .bind(new Date().toISOString(),message,source.id).run();
            return json({success:false,error:message},502);
          }
        }
        if (path.startsWith("/api/admin/news-sources/")) {
          await ensureNewsSourceTables(env.DB);
          const id = decodeURIComponent(path.slice("/api/admin/news-sources/".length));
          if (request.method === "PUT") {
            const body = await readBody(request);
            if (typeof body?.active !== "boolean") return json({success:false,error:"Estado no válido."},400);
            const result = await env.DB.prepare("UPDATE news_sources SET active=? WHERE id=?").bind(body.active?1:0,id).run();
            return result.meta?.changes ? json({success:true,id,active:body.active}) : json({success:false,error:"Fuente no encontrada."},404);
          }
          if (request.method === "DELETE") {
            await env.DB.prepare("DELETE FROM news_source_posts WHERE source_id=?").bind(id).run();
            const result = await env.DB.prepare("DELETE FROM news_sources WHERE id=?").bind(id).run();
            return result.meta?.changes ? json({success:true,id}) : json({success:false,error:"Fuente no encontrada."},404);
          }
        }
        if (path === "/api/admin/news-sources/sync" && request.method === "POST") {
          return json({success:true,outcomes:await syncActiveNewsSources(env.DB)});
        }
        if (path === "/api/admin/extract-image" && request.method === "POST") {
          const body = await readBody(request);
          if (!body?.url || typeof body.url !== "string" || body.url.length > 2048) {
            return json({ success: false, error: "Proporciona un enlace válido de hasta 2048 caracteres." }, 400);
          }
          try {
            const result = await extractPageImages(body.url);
            return json({ success: true, ...result });
          } catch (error) {
            return json({ success: false, error: error.message || "No se pudo extraer la imagen." }, 422);
          }
        }

        if (path === "/api/admin/emulators" && request.method === "GET") {
          const catalog = await getEmulatorCatalog();
          await ensureEmulatorVisibilityTable(env.DB);
          await ensureEmulatorCategoryVisibilityTable(env.DB);
          const [itemResult, categoryResult] = await Promise.all([
            env.DB.prepare("SELECT id, visible FROM emulator_visibility").all(),
            env.DB.prepare("SELECT category_slug, visible FROM emulator_category_visibility").all()
          ]);
          const itemVisibility = new Map((itemResult.results || []).map(row => [row.id, Number(row.visible) === 1]));
          const categoryVisibility = new Map((categoryResult.results || []).map(row => [row.category_slug, Number(row.visible) === 1]));
          const categories = EMULATION_REVIVAL_CATEGORIES.map(category => ({...category,visible:categoryVisibility.get(category.slug)!==false,total:catalog.items.filter(item=>item.categorySlug===category.slug).length}));
          const items = catalog.items.map(item => ({...item,visible:itemVisibility.get(item.id)!==false,categoryVisible:categoryVisibility.get(item.categorySlug)!==false}));
          return json({success:true,source:catalog.source,updatedAt:catalog.updatedAt,total:items.length,categories,items});
        }

        const emulatorCategoryVisibilityMatch = path.match(/^\/api\/admin\/emulator-categories\/([^/]+)\/visibility$/);
        if (emulatorCategoryVisibilityMatch && request.method === "PUT") {
          const slug=decodeURIComponent(emulatorCategoryVisibilityMatch[1]);
          const category=EMULATION_REVIVAL_CATEGORIES.find(item=>item.slug===slug);
          const body=await readBody(request);
          if(!category||typeof body?.visible!=="boolean") return json({success:false,error:"Categoría o estado de visibilidad no válido."},400);
          await ensureEmulatorCategoryVisibilityTable(env.DB);
          const now=new Date().toISOString();
          await env.DB.prepare("INSERT INTO emulator_category_visibility (category_slug,visible,updated_at) VALUES (?,?,?) ON CONFLICT(category_slug) DO UPDATE SET visible=excluded.visible,updated_at=excluded.updated_at").bind(slug,body.visible?1:0,now).run();
          return json({success:true,category:slug,visible:body.visible});
        }

        const emulatorVisibilityMatch = path.match(/^\/api\/admin\/emulators\/([^/]+)\/visibility$/);
        if (emulatorVisibilityMatch && request.method === "PUT") {
          const id = decodeURIComponent(emulatorVisibilityMatch[1]);
          const body = await readBody(request);
          if (!id || typeof body?.visible !== "boolean") {
            return json({ success: false, error: "ID o estado de visibilidad no válido" }, 400);
          }
          await ensureEmulatorVisibilityTable(env.DB);
          const now = new Date().toISOString();
          await env.DB.prepare(
            "INSERT INTO emulator_visibility (id, visible, updated_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET visible = excluded.visible, updated_at = excluded.updated_at"
          ).bind(id, body.visible ? 1 : 0, now).run();
          return json({ success: true, id, visible: body.visible });
        }

        if (path === "/api/admin/create" && request.method === "POST") {
          const body = await readBody(request);
          const type = TYPE_MAP[body?.type];
          const payload = body?.payload;
          if (!type || !payload || typeof payload !== "object" || Array.isArray(payload)) {
            return json({ success: false, error: "Tipo o contenido no válido" }, 400);
          }
          const id = String(payload.id || crypto.randomUUID());
          const now = new Date().toISOString();
          const item = { ...payload, id };
          if (!item.createdAt && !item.timestamp) {
            item.createdAt = now;
            item.timestamp = now;
          }
          await env.DB.prepare(
            "INSERT INTO content (id, type, title, payload_json, created_at, updated_at, published, views) VALUES (?, ?, ?, ?, ?, ?, 1, 0)"
          ).bind(id, type, String(item.titulo || item.title || "Sin título"), JSON.stringify(item), String(item.createdAt || item.timestamp || now), now).run();
          return json({ success: true, id, item }, 201);
        }

        const updateMatch = path.match(/^\/api\/admin\/update\/([^/]+)\/([^/]+)$/);
        if (updateMatch && request.method === "PUT") {
          const type = TYPE_MAP[updateMatch[1]];
          const id = decodeURIComponent(updateMatch[2]);
          if (!type || !id) return json({ success: false, error: "Ruta o ID no válido" }, 400);
          const existing = await env.DB.prepare(
            "SELECT id, payload_json, created_at FROM content WHERE id = ? AND type = ? LIMIT 1"
          ).bind(id, type).first();
          if (!existing) return json({ success: false, error: "Contenido no encontrado" }, 404);
          const body = await readBody(request);
          if (!body?.payload || typeof body.payload !== "object" || Array.isArray(body.payload)) {
            return json({ success: false, error: "Contenido no válido" }, 400);
          }
          const previous = JSON.parse(existing.payload_json);
          const item = { ...previous, ...body.payload, id };
          const now = new Date().toISOString();
          await env.DB.prepare(
            "UPDATE content SET title = ?, payload_json = ?, updated_at = ? WHERE id = ? AND type = ?"
          ).bind(String(item.titulo || item.title || "Sin título"), JSON.stringify(item), now, id, type).run();
          return json({ success: true, id, item });
        }

        const deleteMatch = path.match(/^\/api\/admin\/delete\/([^/]+)\/([^/]+)$/);
        if (deleteMatch && request.method === "DELETE") {
          const type = TYPE_MAP[deleteMatch[1]];
          const id = decodeURIComponent(deleteMatch[2]);
          if (!type || !id) return json({ success: false, error: "Ruta o ID no válido" }, 400);
          const result = await env.DB.prepare("DELETE FROM content WHERE id = ? AND type = ?").bind(id, type).run();
          if (!result.meta?.changes) return json({ success: false, error: "Contenido no encontrado" }, 404);
          return json({ success: true, id });
        }

        const featuredMatch = path.match(/^\/api\/admin\/set-featured\/(?:(posts|noticias)\/)?([^/]+)$/);
        if (featuredMatch && request.method === "PUT") {
          const type = featuredMatch[1] === "noticias" ? "news" : "post";
          const id = decodeURIComponent(featuredMatch[2]);
          const now = new Date().toISOString();
          const result = await env.DB.prepare(`UPDATE content
            SET payload_json = json_set(
              payload_json,
              '$.destacado',
              json(CASE
                WHEN id = ? AND json_extract(payload_json, '$.destacado') IS NOT 1 THEN 'true'
                ELSE 'false'
              END)
            ),
            updated_at = ?
            WHERE type = ?
              AND (id = ? OR json_extract(payload_json, '$.destacado') = 1)
              AND EXISTS (SELECT 1 FROM content WHERE type = ? AND id = ?)`)
            .bind(id, now, type, id, type, id).run();
          if (!result.meta?.changes) {
            return json({ success: false, error: type === "news" ? "Noticia no encontrada" : "Post no encontrado" }, 404);
          }
          const selectedRow = await env.DB.prepare("SELECT payload_json FROM content WHERE id = ? AND type = ? LIMIT 1")
            .bind(id, type).first();
          if (!selectedRow) return json({ success: false, error: "El contenido ya no está disponible." }, 404);
          const selectedItem = JSON.parse(selectedRow.payload_json || "{}");
          return json({ success: true, id, destacado: selectedItem.destacado === true, type });
        }

        return json({ success: false, error: "Ruta administrativa no encontrada" }, 404);
      }

      return json({ success: false, error: "Ruta no encontrada" }, 404);
    } catch (error) {
      console.error("Blogbaza API error:", error);
      return json({ success: false, error: "Error interno del servidor" }, 500);
    }
  },
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(syncActiveNewsSources(env.DB));
    if (env.DB) ctx.waitUntil(ensureSupportTables(env.DB).then(() => cleanupSupportData(env.DB)).catch(error => console.error("Blogbaza support cleanup failed:", error)));
  },
};
