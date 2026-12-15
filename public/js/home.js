
    // Variable global segura para almacenar las noticias cargadas
    let globalNoticiasList = [];
    let globalHomeFeaturedNews = [];
    let homeNewsRotationTimer = null;
    let homeNewsRotationIndex = 0;

    // Inicialización de íconos de Lucide
    document.addEventListener('DOMContentLoaded', () => {
      if (window.lucide) lucide.createIcons();
      loadHomeDynamicSections();
    });

    function openUniversalModal(htmlContent) {
      document.getElementById('universalModalContent').innerHTML = htmlContent;
      document.getElementById('universalPreviewModal').classList.add('show');
      if (window.lucide) lucide.createIcons();
    }

    function closeUniversalModal() {
      document.getElementById('universalPreviewModal').classList.remove('show');
    }

    // Cerrar modal haciendo clic fuera de la caja
    document.getElementById('universalPreviewModal').addEventListener('click', (e) => {
      if (e.target.id === 'universalPreviewModal') closeUniversalModal();
    });

    /**
     * Función auxiliar para limpiar texto HTML y prevenir inyecciones
     */
    function escapeHTML(str) {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function renderHomeActionButtons(buttons) {
      if (!Array.isArray(buttons) || !buttons.length) return '';
      const safeButtons = buttons.filter(button => {
        if (!button || !String(button.label || '').trim()) return false;
        try {
          const url = new URL(String(button.url || '').trim());
          return url.protocol === 'https:' || url.protocol === 'http:';
        } catch { return false; }
      });
      if (!safeButtons.length) return '';
      return '<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-start;gap:8px;margin:0 0 14px;width:100%;">' +
        safeButtons.map(button => {
          const url = new URL(String(button.url).trim()).href;
          return '<a href="' + escapeHTML(url) + '" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:11px 16px;border-radius:9px;background:var(--primary-green,#107c10);color:#fff;text-decoration:none;font-weight:700;font-size:.9rem;">' + escapeHTML(button.label) + '</a>';
        }).join('') + '</div>';
    }

    // Identificación y avatar de fuentes RSS, igual que en Noticias.
      const AVATAR_FRONTEND_MAP = {
        'el tio baza': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSR5QBZS-JdOQ6BiXC_usrCPWQ04zwUEPCHS0oxcqKHcg&s=10',
        'el tío baza': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSR5QBZS-JdOQ6BiXC_usrCPWQ04zwUEPCHS0oxcqKHcg&s=10',
        'baza': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSR5QBZS-JdOQ6BiXC_usrCPWQ04zwUEPCHS0oxcqKHcg&s=10',
        'rxx8': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSKPhcbxJpIBqKRVJ7R_FNOHclLLV2s_eA4caJBzDpm2Q&s=10',
        'mannuee': 'https://yt3.googleusercontent.com/7LBoB1HAKUQRANtVR5btTczpra-1vNCbgeHnfl4b6PUviP4LWqxD9Ez6kLyL1GvoRSk0vB1Vdg=s160-c-k-c0x00ffffff-no-rj'
      };
    
      const VANDAL_RSS_AVATAR = 'https://pbcdn1.podbean.com/imglogo/image-logo/3136932/podcast.png';
    
      function isVandalRssNews(item) {
        if (!item || String(item.sourcePlatform || item.platform || '').toLowerCase() !== 'rss') return false;
        const sourceHandle = String(item.sourceHandle || item.source_handle || '').toLowerCase().trim();
        const author = String(item.author || item.autor || '').toLowerCase().trim();
        let sourceHost = '';
        try { sourceHost = new URL(String(item.sourceUrl || item.url || '')).hostname.toLowerCase(); } catch {}
        return sourceHandle === 'vandal' || sourceHandle.includes('vandal') ||
          author === 'vandal' || sourceHost === 'vandal.elespanol.com' ||
          sourceHost.endsWith('.vandal.elespanol.com');
      }
    
      function resolveAuthorAvatar(authorName, avatarFromApi) {
        if (avatarFromApi && avatarFromApi.startsWith('http')) return avatarFromApi;
        const key = (authorName || '').toLowerCase().trim();
        return AVATAR_FRONTEND_MAP[key] || AVATAR_FRONTEND_MAP['el tío baza'];
      }
    
        // El mismo previsualizador normal usado en la sección Noticias.
      function getNewsMedia(item) {
    if (!item || typeof item !== "object") return [];
    const media = [];
    const seen = new Set();
    const imageKeys = ["url","media_url_https","media_url","mediaUrl","image_url","imageUrl","src","secure_url","original","large","full","thumbnail_url","thumbnailUrl","image","photo","thumbnail","preview_image","previewImage"];
    const normalizeMediaUrl = value => {
      let raw = String(value ?? "").trim().replace(/&amp;/gi, "&").replace(/\\//g, "/");
      if (raw.startsWith("//")) raw = "https:" + raw;
      try {
        const parsed = new URL(raw);
        if (!["http:", "https:"].includes(parsed.protocol)) return "";
        return parsed.href;
      } catch { return ""; }
    };
    const addImage = (value, depth = 0) => {
      if (depth > 3 || value == null) return;
      if (Array.isArray(value)) { value.forEach(entry => addImage(entry, depth + 1)); return; }
      if (typeof value === "string") {
        const url = normalizeMediaUrl(value);
        if (url && !seen.has(url)) { seen.add(url); media.push({ type:"image", url }); }
        return;
      }
      if (typeof value !== "object") return;
      for (const key of imageKeys) if (value[key] != null) addImage(value[key], depth + 1);
    };
    const addVideo = entry => {
      const url = normalizeMediaUrl(entry?.url || entry?.video_url || entry?.videoUrl || "");
      const poster = normalizeMediaUrl(entry?.poster || entry?.media_url_https || entry?.media_url || entry?.thumbnail_url || "");
      if (url && /^(video\.twimg\.com|pbs\.twimg\.com)$/i.test(new URL(url).hostname)) {
        if (!seen.has(url)) { seen.add(url); media.push({ type:"video", url, poster }); }
      } else if (poster && !seen.has(poster)) {
        seen.add(poster);
        media.push({ type:"image", url:poster });
      }
    };
    const collect = entries => {
      if (!entries) return;
      (Array.isArray(entries) ? entries : [entries]).forEach(entry => {
        const type = String(entry?.type || entry?.media_type || "").toLowerCase();
        if (["video","animated_gif","gif"].includes(type)) addVideo(entry);
        else addImage(entry);
      });
    };
    collect(item.sourceMedia);
    collect(item.sourceImages);
    collect(item.media);
    collect(item.images);
    collect(item.photos);
    collect(item.mediaDetails);
    collect(item.entities?.media);
    collect(item.extended_entities?.media);
    collect(item.tweet?.mediaDetails);
    collect(item.tweet?.photos);
    collect(item.legacy?.extended_entities?.media);
    collect(item.data?.media);
    collect(item.attachments?.media);
    if (!media.some(entry => entry.type === "image")) {
      addImage(item.coverUrl);
      addImage(item.cover_image);
      addImage(item.coverImage);
      addImage(item.imagen);
      addImage(item.image);
      addImage(item.imageUrl);
      addImage(item.image_url);
      addImage(item.thumbnail);
      addImage(item.thumbnail_url);
    }
    return media;
  }
  function renderNewsMediaGallery(media, mode) {
    if (!Array.isArray(media) || !media.length) return "";
    const slides = media.map((entry,index) => {
      const active = index === 0 ? " is-active" : "";
      if (entry.type === "video" && entry.url) return '<div class="news-media-slide'+active+'" data-media-slide="'+index+'"><video controls playsinline preload="metadata"'+(entry.poster?' poster="'+escapeHTML(entry.poster)+'"':"")+'><source src="'+escapeHTML(entry.url)+'" type="video/mp4">Tu navegador no puede reproducir este video.</video></div>';
      const src = entry.type === "video" ? entry.poster : entry.url;
      return src ? '<div class="news-media-slide'+active+'" data-media-slide="'+index+'"><img src="'+escapeHTML(src)+'" alt="Contenido multimedia de la publicación" loading="lazy"></div>' : "";
    }).join("");
    const controls = media.length > 1 ? '<button type="button" class="news-media-nav news-media-prev" data-media-prev aria-label="Anterior"><i data-lucide="chevron-left"></i></button><button type="button" class="news-media-nav news-media-next" data-media-next aria-label="Siguiente"><i data-lucide="chevron-right"></i></button><span class="news-media-counter" data-media-counter>1 / '+media.length+'</span>' : "";
    const dots = media.length > 1 ? '<div class="news-media-dots">'+media.map((_,i)=>'<button type="button" class="news-media-dot'+(i===0?" is-active":"")+'" data-media-index="'+i+'" aria-label="Mostrar elemento '+(i+1)+'"></button>').join("")+'</div>' : "";
    return '<div class="news-media-gallery '+(mode==="full"?"news-full-media":"")+'" data-news-gallery><div class="news-media-stage">'+slides+controls+'</div>'+dots+'</div>';
  }
  function bindNewsMediaGalleries(root) {
    root.querySelectorAll("[data-news-gallery]").forEach(gallery => {
      const slides=[...gallery.querySelectorAll("[data-media-slide]")], dots=[...gallery.querySelectorAll("[data-media-index]")], counter=gallery.querySelector("[data-media-counter]");
      if(slides.length<2)return; let active=0;
      const show=next=>{const target=(next+slides.length)%slides.length; slides[active]?.querySelector("video")?.pause(); slides[active]?.classList.remove("is-active"); dots[active]?.classList.remove("is-active"); active=target; slides[active]?.classList.add("is-active"); dots[active]?.classList.add("is-active"); if(counter)counter.textContent=(active+1)+" / "+slides.length;};
      gallery.querySelector("[data-media-prev]")?.addEventListener("click",()=>show(active-1)); gallery.querySelector("[data-media-next]")?.addEventListener("click",()=>show(active+1));
      dots.forEach(dot=>dot.addEventListener("click",()=>show(Number(dot.dataset.mediaIndex)||0)));
    });
  }
  // Recuperar la misma imagen que la API guardó para la publicación.
  // X puede entregar la URL en sourceImages aunque coverUrl/image estén vacíos.

      function cleanNewsPreviewText(value) {
    const decoder = document.createElement('textarea');
    decoder.innerHTML = String(value ?? '');
    return decoder.value.replace(/<br\s*\/?\s*>/gi, '\n').replace(/<\/p\s*>/gi, '\n').replace(/<[^>]*>/g, '').replace(/[▫�□]/g, '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  }
  function normalizeNewsPreviewText(value) {
    return cleanNewsPreviewText(value).replace(/\s+/g, ' ').trim().toLocaleLowerCase();
  }
  function getNewsPublishedDate(value) {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value === 'number' || (typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim()))) {
      const numeric = Number(value);
      const timestamp = Math.abs(numeric) < 1e12 ? numeric * 1000 : numeric;
      const parsed = new Date(timestamp);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    }
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  function formatNewsTimeAgo(date) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
    const elapsedSeconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
    if (elapsedSeconds < 60) return 'Hace unos segundos';
    if (elapsedSeconds < 3600) {
      const minutes = Math.floor(elapsedSeconds / 60);
      return 'Hace ' + minutes + (minutes === 1 ? ' minuto' : ' minutos');
    }
    if (elapsedSeconds < 86400) {
      const hours = Math.floor(elapsedSeconds / 3600);
      return 'Hace ' + hours + (hours === 1 ? ' hora' : ' horas');
    }
    const days = Math.floor(elapsedSeconds / 86400);
    return 'Hace ' + days + (days === 1 ? ' día' : ' días');
  }
  // Resuelve la imagen principal con el mismo criterio que la sección Noticias.
  // En Inicio no se carga news.js, por lo que esta utilidad debe existir aquí también.
  function getNewsImageUrl(item) {
    if (!item || typeof item !== 'object') return '';
    const mediaImage = getNewsMedia(item).find(entry => entry.type === 'image' && entry.url);
    if (mediaImage) return mediaImage.url;
    const candidates = [item.coverUrl, item.cover_image, item.coverImage, item.imagen, item.image, item.imageUrl, item.image_url, item.thumbnail, item.thumbnail_url];
    for (const candidate of candidates) {
      const value = typeof candidate === 'string' ? candidate.trim().replace(/&amp;/gi, '&') : '';
      if (!value) continue;
      const normalized = value.startsWith('//') ? 'https:' + value : value;
      try {
        const parsed = new URL(normalized);
        if (['http:', 'https:'].includes(parsed.protocol)) return parsed.href;
      } catch {}
    }
    return '';
  }

  function openNewsModalAdvanced(item, displayedImageUrl = '') {
    if (!item) return;
    window.currentActiveNews = item;
    const fullView = document.getElementById('newsFullArticle');
    const previewView = document.getElementById('newsPreviewContent');
    document.getElementById('newsPreviewModal')?.classList.remove('is-expanded');
    if (fullView) { fullView.hidden = true; fullView.setAttribute('aria-hidden', 'true'); }
    if (previewView) previewView.hidden = false;
    const title = cleanNewsPreviewText(item.title || item.titulo || 'Noticia');
    const dateValue = item.date || item.fecha || item.createdAt || item.timestamp || '';
    const publishedDate = getNewsPublishedDate(dateValue);
    const date = publishedDate ? publishedDate.toLocaleDateString('es-MX',{day:'numeric',month:'long',year:'numeric'}) : (dateValue ? String(dateValue) : 'Reciente');
    const timeAgo = formatNewsTimeAgo(publishedDate);
    const author = cleanNewsPreviewText(item.author || item.autor || (item.source && item.source.name) || '@InfoXbox_');
    const source = item.source && typeof item.source === 'object' ? item.source : {};
    const avatar = isVandalRssNews(item)
      ? VANDAL_RSS_AVATAR
      : resolveAuthorAvatar(author, source.avatarUrl || item.avatar || item.authorAvatar || '');
    const media = getNewsMedia(item);
    const image = displayedImageUrl || getNewsImageUrl(item);
    const category = cleanNewsPreviewText(item.category || item.categoria || 'Xbox');
    const newsId = item._id || item.id || '';
    const articleUrl = (() => { try { const parsed = new URL(String(item.url || '').trim(), window.location.href); return ['https:', 'http:'].includes(parsed.protocol) ? parsed.href : ''; } catch { return ''; } })();
    const content = document.getElementById('newsPreviewContent');
    const modal = document.getElementById('newsPreviewModal');
    if (!content || !modal) {
      console.error('No se pudo abrir la previsualización de Inicio: falta el contenedor del modal.');
      return;
    }
    content.innerHTML = `
      <header class="news-preview-heading">
        <div class="news-preview-identity">
          ${avatar ? `<img src="${escapeHTML(avatar)}" class="news-preview-avatar" alt="Avatar de ${escapeHTML(author)}" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'news-preview-avatar-placeholder'}))">` : '<span class="news-preview-avatar-placeholder"></span>'}
          <div class="news-preview-title-wrap">
            <h2 class="news-preview-title" id="newsPreviewTitle">${escapeHTML(title)}</h2>
            <p class="news-preview-author">Por <strong>${escapeHTML(author)}</strong></p>
          </div>
        </div>
      </header>
      <div class="news-preview-meta">
        <span class="news-preview-category ${category.toLowerCase().includes('xbox') ? 'is-xbox' : ''}">${escapeHTML(category)}</span>
        <span class="news-preview-date"><i data-lucide="calendar" aria-hidden="true"></i>${escapeHTML(date)}${timeAgo ? ' · ' + escapeHTML(timeAgo) : ''}</span>
      </div>
      ${renderNewsMediaGallery(media.length ? media : (image ? [{type:"image",url:image}] : []), "preview")}
      <footer class="news-preview-footer">
        <button type="button" id="newsPreviewShare" class="news-preview-share" aria-label="Compartir noticia"><i data-lucide="share-2" aria-hidden="true"></i><span>Compartir</span></button>
        ${`<button type="button" id="newsPreviewExpand" class="news-preview-read-link">Ver noticia completa <i data-lucide="maximize-2" aria-hidden="true"></i></button>`}
      </footer>
    `;
    openNewsPreviewShell();
    const shareBtn = document.getElementById('newsPreviewShare');
    if (shareBtn) shareBtn.addEventListener('click', event => {
      event.stopPropagation();
      if (item.__homeFeaturedPost) sharePostFromHome(newsId, title, image);
      else shareNewsById(newsId, title, articleUrl);
    });
    const expandBtn = document.getElementById('newsPreviewExpand');
    if (expandBtn) expandBtn.addEventListener('click', event => {
      event.stopPropagation();
      openFullNewsArticle(item, { title, author, avatar, image, media, category, date, timeAgo, articleUrl });
    });
    bindNewsMediaGalleries(content);
    if (window.lucide) lucide.createIcons();
  }

  // Punto único y tolerante a errores para abrir las tres variantes de contenido de Inicio.
  function openNewsModal(item, displayedImageUrl = '') {
    if (!item || typeof item !== 'object') return;
    try {
      openNewsModalAdvanced(item, displayedImageUrl);
      const openedModal = document.getElementById('newsPreviewModal');
      if (openedModal && openedModal.classList.contains('is-open')) return;
    } catch (error) {
      console.error('Falló el render avanzado de la previsualización de Inicio; se abrirá la vista segura:', error);
    }
    // Respaldo: datos auxiliares defectuosos no deben impedir abrir el modal.
    const modal = document.getElementById('newsPreviewModal');
    const content = document.getElementById('newsPreviewContent');
    const full = document.getElementById('newsFullArticle');
    if (!modal || !content) {
      console.error('Falta el contenedor de la previsualización de Inicio.');
      return;
    }
    content.replaceChildren();
    const heading = document.createElement('h2');
    heading.className = 'news-preview-title';
    heading.textContent = String(item.title || item.titulo || 'Publicación');
    const byline = document.createElement('p');
    byline.className = 'news-preview-author';
    byline.textContent = 'Por ' + String(item.author || item.autor || 'El Tío Baza');
    const summary = String(item.subtitulo || item.descripcion || item.excerpt || item.summary || '');
    content.append(heading, byline);
    if (summary) {
      const description = document.createElement('p');
      description.className = 'news-preview-fallback-description';
      description.textContent = summary;
      content.appendChild(description);
    }
    if (full) { full.hidden = true; full.setAttribute('aria-hidden', 'true'); }
    content.hidden = false;
    modal.classList.remove('is-expanded');
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('news-preview-open');
    if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
  }

  function getFullNewsDescription(item, title) {
    if (!item || typeof item !== 'object') return '';
    // X entrega el texto completo como full_text/text y Blogbaza lo conserva
    // también en contenido/content. En estas publicaciones el título puede
    // ser exactamente el mismo texto; no debe descartarse por duplicado.
    const isXPost = String(item.sourcePlatform || item.platform || '').toLowerCase() === 'x' ||
      Boolean(item.sourceHandle || item.externalId || item.sourceUrl);
    const isRssPost = String(item.sourcePlatform || item.platform || '').toLowerCase() === 'rss';
    const candidates = isRssPost ? [
      item.newsDescription, item.description, item.subtitulo, item.contenido,
      item.content, item.content_html, item.contentHtml, item.body,
      item.articleBody, item.article_body, item.article?.content, item.article?.body,
      item.summary, item.resumen, item.subtitle,
      item.full_text, item.fullText, item.text
    ] : [
      item.full_text, item.fullText, item.content_text, item.contentText,
      item.postText, item.tweetText, item.text,
      item.contenido, item.content, item.content_html, item.contentHtml,
      item.articleBody, item.article_body, item.articleText, item.article_text,
      item.description, item.body, item.texto,
      item.tweet?.full_text, item.tweet?.text, item.legacy?.full_text,
      item.legacy?.text, item.article?.content, item.article?.body,
      item.article?.text, item.data?.full_text, item.data?.text,
      item.subtitulo, item.subtitle, item.summary, item.resumen
    ];
    for (const candidate of candidates) {
      const value = cleanNewsPreviewText(candidate);
      if (!value) continue;
      if (!isXPost && normalizeNewsPreviewText(value) === normalizeNewsPreviewText(title)) continue;
      return value;
    }
    return '';
  }

  function openFullNewsArticle(item, meta) {
    const modal = document.getElementById('newsPreviewModal');
    const preview = document.getElementById('newsPreviewContent');
    const full = document.getElementById('newsFullArticle');
    if (!modal || !preview || !full) return;
    const description = getFullNewsDescription(item, meta.title);
    const isRssPost = String(item.sourcePlatform || item.platform || '').toLowerCase() === 'rss';
    const fullTitleCandidates = isRssPost
      ? [item.rssTitle, item.newsTitle, item.titulo, item.title, meta.title]
      : [meta.title];
    let fullTitle = fullTitleCandidates
      .map(value => cleanNewsPreviewText(value))
      .find(value => value && (!isRssPost || normalizeNewsPreviewText(value) !== normalizeNewsPreviewText(description))) || cleanNewsPreviewText(meta.title) || 'Noticia';
    // Algunas noticias RSS antiguas guardaron título y descripción unidos en el campo title.
    // Si la descripción está dentro de ese valor, conservar únicamente el texto anterior a ella.
    if (isRssPost && description) {
      const descriptionAnchor = description.slice(0, Math.min(100, description.length)).trim();
      const anchorIndex = descriptionAnchor ? fullTitle.toLocaleLowerCase().indexOf(descriptionAnchor.toLocaleLowerCase()) : -1;
      if (anchorIndex > 0) {
        const recoveredTitle = fullTitle.slice(0, anchorIndex).replace(/[\s:;,.—–-]+$/, '').trim();
        if (recoveredTitle) fullTitle = recoveredTitle;
      }
    }
    const paragraphs = description ? description.split(/\n{2,}/).map(part => '<p>' + escapeHTML(part.trim()).replace(/\n/g, '<br>') + '</p>').join('') : '<p class="news-full-empty">Esta publicación no incluye una descripción adicional en los datos recibidos.</p>';
    full.innerHTML =
      '<div class="news-full-topbar">' +
        '<button type="button" id="newsFullBack" class="news-full-back"><i data-lucide="arrow-left" aria-hidden="true"></i><span>Volver</span></button>' +
        '<span class="news-full-brand">Baza NEWS</span><span class="news-full-topbar-spacer"></span>' +
      '</div>' +
      '<article class="news-full-article-inner">' +
        '<div class="news-full-meta"><span class="news-preview-category ' + (meta.category.toLowerCase().includes('xbox') ? 'is-xbox' : '') + '">' + escapeHTML(meta.category) + '</span><span><i data-lucide="calendar" aria-hidden="true"></i>' + escapeHTML(meta.date) + (meta.timeAgo ? ' · ' + escapeHTML(meta.timeAgo) : '') + '</span></div>' +
        '<h1 class="news-full-title">' + escapeHTML(fullTitle) + '</h1>' +
        '<div class="news-full-author">' + (meta.avatar ? '<img src="' + escapeHTML(meta.avatar) + '" alt="Avatar de ' + escapeHTML(meta.author) + '" onerror="this.style.display=\'none\'">' : '') + '<span>Por <strong>' + escapeHTML(meta.author) + '</strong></span></div>' +
        ((meta.media && meta.media.length) ? renderNewsMediaGallery(meta.media, "full") : (meta.image ? '<figure class="news-full-hero"><img src="' + escapeHTML(meta.image) + '" alt="Imagen de la noticia: ' + escapeHTML(fullTitle) + '"></figure>' : '')) +
        '<div class="news-full-body">' + paragraphs + '</div>' +
        '<div class="news-full-actions"><button type="button" id="newsFullShare" class="news-full-share"><i data-lucide="share-2" aria-hidden="true"></i>Compartir noticia</button>' +
        (meta.articleUrl ? '<a href="' + escapeHTML(meta.articleUrl) + '" target="_blank" rel="noopener noreferrer" class="news-full-source">Ver publicación original <i data-lucide="external-link" aria-hidden="true"></i></a>' : '') +
        '</div></article>';
    preview.hidden = true;
    full.hidden = false;
    full.setAttribute('aria-hidden', 'false');
    modal.classList.add('is-expanded');
    const back = document.getElementById('newsFullBack');
    back?.addEventListener('click', () => {
      modal.classList.remove('is-expanded');
      full.setAttribute('aria-hidden', 'true');
      full.hidden = true;
      preview.hidden = false;
      document.getElementById('newsPreviewExpand')?.focus({preventScroll:true});
    });
    document.getElementById('newsFullShare')?.addEventListener('click', () => {
      if (item.__homeFeaturedPost) sharePostFromHome(item._id || item.id || '', fullTitle, meta.image);
      else shareNewsById(item._id || item.id || '', fullTitle, meta.articleUrl);
    });
    bindNewsMediaGalleries(full);
    if (window.lucide) lucide.createIcons();
    full.scrollTop = 0;
    requestAnimationFrame(() => back?.focus({preventScroll:true}));
  }

  function shareNewsById(newsId, title) {
    if (!newsId) {
      console.warn('No se puede compartir esta noticia porque no tiene un ID.');
      return;
    }
    const sharePage = new URL('/share/news', window.location.origin);
    sharePage.searchParams.set('id', String(newsId));
    const shareUrl = sharePage.href;

    if (navigator.share) {
      navigator.share({
        title: title || 'Noticia de Baza NEWS',
        text: `Echa un vistazo a esta noticia: ${title || ''}`.trim(),
        url: shareUrl
      }).catch(() => {});
    } else if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(shareUrl).then(() => {
        alert(`¡Enlace copiado al portapapeles!\n${shareUrl}`);
      }).catch(() => copyNewsPreviewFallback(shareUrl));
    } else {
      copyNewsPreviewFallback(shareUrl);
    }
  }

  function copyNewsPreviewFallback(value) {
    const field = document.createElement('textarea');
    field.value = value;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    try { document.execCommand('copy'); alert('¡Enlace copiado al portapapeles!\\n' + value); }
    catch (error) { console.error('No se pudo copiar el enlace:', error); }
    field.remove();
  }


    let homeNewsPreviewReturnFocus = null;
    let homeNewsPreviewScrollY = 0;
    function openNewsPreviewShell() {
      const modal = document.getElementById('newsPreviewModal');
      if (!modal) return;
      homeNewsPreviewReturnFocus = document.activeElement;
      homeNewsPreviewScrollY = window.scrollY || window.pageYOffset || 0;
      modal.classList.add('is-open');
      modal.setAttribute('aria-hidden', 'false');
      document.body.classList.add('news-preview-open');
      document.body.style.position = 'fixed';
      document.body.style.top = '-' + homeNewsPreviewScrollY + 'px';
      document.body.style.width = '100%';
      document.getElementById('newsPreviewClose')?.focus({preventScroll:true});
      if (window.lucide) lucide.createIcons();
    }
    function closeNewsPreview() {
      const modal = document.getElementById('newsPreviewModal');
      if (!modal || !modal.classList.contains('is-open')) return;
      modal.classList.remove('is-open', 'is-expanded');
      const full = document.getElementById('newsFullArticle');
      const preview = document.getElementById('newsPreviewContent');
      if (full) { full.hidden = true; full.setAttribute('aria-hidden', 'true'); }
      if (preview) preview.hidden = false;
      modal.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('news-preview-open');
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.width = '';
      window.scrollTo(0, homeNewsPreviewScrollY);
      if (homeNewsPreviewReturnFocus?.focus) homeNewsPreviewReturnFocus.focus({preventScroll:true});
      homeNewsPreviewReturnFocus = null;
    }
    document.addEventListener('DOMContentLoaded', () => {
      const modal = document.getElementById('newsPreviewModal');
      const dragHandle = document.getElementById('newsPreviewDragHandle');
      const panel = modal?.querySelector('.news-preview-panel');
      document.getElementById('newsPreviewClose')?.addEventListener('click', closeNewsPreview);
      modal?.addEventListener('click', event => { if (event.target === modal) closeNewsPreview(); });
      document.addEventListener('keydown', event => {
        if (!modal?.classList.contains('is-open')) return;
        if (event.key === 'Escape') closeNewsPreview();
      });

      // Arrastre táctil aislado del previsualizador de Noticias de Inicio.
      if (dragHandle && panel) {
        let dragPointerId = null;
        let dragStartY = 0;
        let dragLastY = 0;
        let dragLastTime = 0;
        let dragVelocity = 0;

        dragHandle.addEventListener('pointerdown', event => {
          if (event.pointerType !== 'touch' || !modal.classList.contains('is-open') || modal.classList.contains('is-expanded')) return;
          dragPointerId = event.pointerId;
          dragStartY = event.clientY;
          dragLastY = event.clientY;
          dragLastTime = performance.now();
          dragVelocity = 0;
          panel.classList.add('is-dragging');
          try { dragHandle.setPointerCapture(event.pointerId); } catch (_) {}
          event.preventDefault();
        });

        dragHandle.addEventListener('pointermove', event => {
          if (event.pointerId !== dragPointerId) return;
          const delta = Math.max(0, event.clientY - dragStartY);
          const now = performance.now();
          dragVelocity = (event.clientY - dragLastY) / Math.max(1, now - dragLastTime);
          dragLastY = event.clientY;
          dragLastTime = now;
          panel.style.setProperty('--news-drag-y', delta + 'px');
          event.preventDefault();
        });

        const finishNewsDrag = (event, cancelled = false) => {
          if (event.pointerId !== dragPointerId) return;
          const delta = Math.max(0, event.clientY - dragStartY);
          const shouldClose = !cancelled && (delta > 110 || (delta > 55 && dragVelocity > .65));
          dragPointerId = null;
          panel.classList.remove('is-dragging');
          panel.style.removeProperty('--news-drag-y');
          if (shouldClose) closeNewsPreview();
        };

        dragHandle.addEventListener('pointerup', event => finishNewsDrag(event));
        dragHandle.addEventListener('pointercancel', event => finishNewsDrag(event, true));
        dragHandle.addEventListener('lostpointercapture', event => finishNewsDrag(event, true));
      }
    });
    function openNewsByIndex(index) {
      const item = globalNoticiasList[index];
      if (!item) return;
      const displayedCard = document.querySelector('#homeNoticiasContainer .news-3d-card[onclick="openNewsByIndex(' + Number(index) + ')"] .news-3d-media img');
      const displayedImage = displayedCard ? (displayedCard.currentSrc || displayedCard.src || displayedCard.getAttribute('src') || '') : '';
      openNewsModal(item, displayedImage);\n    }\n    window.openNewsByIndex = openNewsByIndex;

    // Formato relativo exclusivo de las fechas de las tarjetas de Últimas Noticias.
    function getHomeNewsPublishedDate(value) {
      if (value === null || value === undefined || value === '') return null;
      if (typeof value === 'number' || (typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim()))) {
        const numericValue = Number(value);
        const parsed = new Date(numericValue < 1e12 ? numericValue * 1000 : numericValue);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
      }
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    }

    function formatHomeNewsTimeAgo(date) {
      const elapsedSeconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
      if (elapsedSeconds < 60) return 'Hace unos segundos';
      const elapsedMinutes = Math.floor(elapsedSeconds / 60);
      if (elapsedMinutes < 60) return 'Hace ' + elapsedMinutes + (elapsedMinutes === 1 ? ' minuto' : ' minutos');
      const elapsedHours = Math.floor(elapsedMinutes / 60);
      if (elapsedHours < 24) return 'Hace ' + elapsedHours + (elapsedHours === 1 ? ' hora' : ' horas');
      const elapsedDays = Math.floor(elapsedHours / 24);
      if (elapsedDays < 30) return 'Hace ' + elapsedDays + (elapsedDays === 1 ? ' día' : ' días');
      const elapsedMonths = Math.floor(elapsedDays / 30);
      if (elapsedMonths < 12) return 'Hace ' + elapsedMonths + (elapsedMonths === 1 ? ' mes' : ' meses');
      const elapsedYears = Math.floor(elapsedDays / 365);
      return 'Hace ' + elapsedYears + (elapsedYears === 1 ? ' año' : ' años');
    }

    // Renderiza un grupo de tres noticias sin alterar el resto de la página.
    function renderHomeNewsBatch(startIndex, animate = true) {
      const container = document.getElementById('homeNoticiasContainer');
      const total = globalNoticiasList.length;
      if (!container || !total) return;

      const batch = Array.from({ length: Math.min(3, total) }, (_, offset) => {
        const index = (startIndex + offset) % total;
        return { item: globalNoticiasList[index], index };
      });

      container.innerHTML = batch.map(({ item, index }) => {
        const title = item.titulo || item.title || 'Sin título';
        const subtitle = item.subtitulo || item.descripcion || item.summary || 'Sin descripción disponible...';
        const cover = item.coverUrl || item.image || item.imagen || 'blogpre.jpg';
        const category = item.categoria || item.category || 'Noticia';
        const author = item.autor || item.author || 'El Tío Baza';
        const publishedDate = getHomeNewsPublishedDate(item.fecha || item.date || item.createdAt || item.timestamp);
        const date = publishedDate ? formatHomeNewsTimeAgo(publishedDate) : 'Reciente';

        return `
          <div class="news-3d-card" onclick="openNewsByIndex(${index})">
            <div class="news-3d-media">
              <img src="${escapeHTML(cover)}" alt="${escapeHTML(title)}" loading="lazy" onerror="this.onerror=null;this.closest('.news-3d-media').classList.add('media-fallback');this.remove();">
              <div style="position: absolute; top: 10px; left: 10px;">
                <span style="background: rgba(16,124,16,0.85); backdrop-filter: blur(4px); color: #fff; padding: 4px 10px; border-radius: 6px; font-size: 0.7rem; font-weight: 700;">${escapeHTML(category)}</span>
              </div>
            </div>
            <div class="news-3d-content">
              <h3 style="margin: 0; font-size: 1.05rem; color: #fff; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">${escapeHTML(title)}</h3>
              <p style="margin: 0; font-size: 0.83rem; color: var(--text-secondary); line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">${String(subtitle).replace(/<[^>]*>?/gm, '')}</p>
              <div class="news-3d-meta">
                <span><i data-lucide="user" style="width: 12px; height: 12px; vertical-align: middle;"></i> ${escapeHTML(author)}</span>
                <span><i data-lucide="calendar" style="width: 12px; height: 12px; vertical-align: middle;"></i> ${date}</span>
              </div>
            </div>
          </div>
        `;
      }).join('');

      if (animate) {
        container.classList.remove('home-news-animate');
        void container.offsetWidth;
        container.classList.add('home-news-animate');
      }
      if (window.lucide) lucide.createIcons();
    }

    // Cargar dinámicamente Noticias, Destacados, Fuentes (Repositorios) y Carrusel de Videos
    async function loadHomeDynamicSections() {
      try {
        // 1. Cargar Noticias para la sección "Últimas Noticias" (Efecto 3D Transparente)
        try {
          const resNoticias = await window.BlogbazaDataLoader.getContent('noticias');
          if (resNoticias && Array.isArray(resNoticias.items)) {
            const noticiasList = resNoticias.items;
            const noticiasContainer = document.getElementById('homeNoticiasContainer');
            
            // Guardamos en la variable global de forma segura
            globalNoticiasList = noticiasList;
            globalHomeFeaturedNews = noticiasList.filter(item => item && item.destacado === true);
            if (homeNewsRotationTimer) {
              clearInterval(homeNewsRotationTimer);
              homeNewsRotationTimer = null;
            }
            homeNewsRotationIndex = 0;

            if (noticiasList.length > 0 && noticiasContainer) {
              renderHomeNewsBatch(homeNewsRotationIndex, false);

              if (noticiasList.length > 3) {
                homeNewsRotationTimer = setInterval(() => {
                  homeNewsRotationIndex = (homeNewsRotationIndex + 3) % globalNoticiasList.length;
                  renderHomeNewsBatch(homeNewsRotationIndex, true);
                }, 5000);
              }
            } else if (noticiasContainer) {
              noticiasContainer.innerHTML = '<p style="color: var(--text-secondary);">No hay noticias disponibles.</p>';
            }
          }
        } catch (e) {
          console.warn('Endpoint de noticias no disponible o vacío', e);
          const noticiasContainer = document.getElementById('homeNoticiasContainer');
          if (noticiasContainer) noticiasContainer.innerHTML = '<p style="color: var(--text-secondary);">No se pudieron cargar las noticias.</p>';
        }

        // 2. Cargar solo Posts y Noticias marcados manualmente como Destacados.
        try {
          const resPosts = await window.BlogbazaDataLoader.getContent('posts');
          const destContainer = document.getElementById('homeDestacadoContainer');
          const selectedPosts = (Array.isArray(resPosts?.items) ? resPosts.items : []).filter(item => item?.destacado === true).slice(0, 2);
          const selectedNews = globalHomeFeaturedNews.slice(0, 2);
          if (destContainer) {
            destContainer.innerHTML = '';
            const grid = document.createElement('div');
            grid.className = 'home-featured-grid';
            const entries = selectedPosts.map(item => ({item, type:'post'})).concat(selectedNews.map(item => ({item, type:'news'})));
            entries.forEach(({item,type}, index) => {
              const title = String(item.titulo || item.title || 'Contenido destacado');
              const rawSummary = item.subtitulo || item.descripcion || item.excerpt || 'Contenido destacado de Blogbaza.';
              const parser = new DOMParser();
              const summary = (parser.parseFromString(String(rawSummary), 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim();
              const cover = String(item.coverUrl || item.banner || item.image || item.imagen || 'blogpre.jpg');
              const id = String(item._id || item.id || '');
              const card = document.createElement('article');
              card.className = 'home-featured-entry';
              card.style.setProperty('--featured-delay', (index * 90) + 'ms');
              card.tabIndex = 0;
              card.setAttribute('role', 'button');
              card.setAttribute('aria-label', 'Abrir ' + title);
              card.innerHTML = '<div class="home-featured-entry-media"><img src="' + escapeHTML(cover) + '" alt="' + escapeHTML(title) + '" loading="lazy"></div>' +
                '<div class="home-featured-entry-content"><span class="home-featured-entry-tag">' + (type === 'news' ? 'Noticia destacada' : 'Post destacado') + '</span>' +
                '<h3 class="home-featured-entry-title">' + escapeHTML(title) + '</h3><p class="home-featured-entry-description">' + escapeHTML(summary || 'Contenido destacado de Blogbaza.') + '</p></div>';
              const open = () => {
                if (type === 'post') {
                  openHomeFeaturedPostPreview(item, cover);
                } else { openNewsModal(item, cover); }
              };
              card.addEventListener('click', open);
              card.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } });
              grid.appendChild(card);
            });
            if (!entries.length) {
              const empty = document.createElement('div');
              empty.className = 'home-featured-empty';
              empty.textContent = 'Aún no has seleccionado publicaciones o noticias destacadas desde el panel de administración.';
              grid.appendChild(empty);
            }
            destContainer.appendChild(grid);
          }
        } catch (err) {
          console.error('Error al cargar el contenido destacado:', err);
          const destContainer = document.getElementById('homeDestacadoContainer');
          if (destContainer) destContainer.textContent = 'No se pudo cargar el contenido destacado.';
        }

        // 3. Cargar Repositorios para "Fuentes Recomendadas"
        try {
          const reposContainer = document.getElementById('homeReposContainer');
          const resRepos = await window.BlogbazaDataLoader.getContent('repos');
          const repos = Array.isArray(resRepos?.items) ? resRepos.items.slice() : [];

          // Catálogo oficial de emuladores: únicamente desde Cloudflare.
          try {
            let emulatorItems = [];
            const liveResponse = await fetch('https://blogbaza-api.rxxsk8.workers.dev/api/emuladores', {
              headers: { Accept: 'application/json' },
              cache: 'no-store'
            });

            if (!liveResponse.ok) {
              throw new Error('Solicitud a Cloudflare fallida (' + liveResponse.status + ')');
            }

            const livePayload = await liveResponse.json();
            if (livePayload.success && Array.isArray(livePayload.items)) {
              emulatorItems = livePayload.items;
            }

            const existingIds = new Set(repos.map(item => String(item._id || item.id || '')));
            emulatorItems.forEach(item => {
              const id = String(item._id || item.id || '');
              if (!id || !existingIds.has(id)) {
                repos.push({
                  ...item,
                  categoria: 'emuladores',
                  category: 'emuladores',
                  tipo: 'emulador'
                });
                if (id) existingIds.add(id);
              }
            });
          } catch (emulatorError) {
            console.warn('No se pudo cargar el catálogo de emuladores para Fuentes Recomendadas:', emulatorError);
          }

          // Destacar los tres repositorios con mayor actividad comunitaria y visitas.
          try {
            const popularMount = document.getElementById('homePopularReposContainer');
            if (popularMount) {
              const ids = repos.map(item => String(item._id || item.id || '')).filter(Boolean).slice(0, 100);
              let interactions = {};
              if (ids.length) {
                const response = await fetch('https://blogbaza-api.rxxsk8.workers.dev/api/repos/interactions?ids=' + encodeURIComponent(ids.join(',')), {headers:{Accept:'application/json'}, cache:'no-store'});
                if (response.ok) { const data = await response.json(); interactions = data.interactions || {}; }
              }
              const score = item => { const stats = interactions[String(item._id || item.id || '')] || {}; return (Number(item.views) || 0) + (Number(stats.hearts) || 0) * 3 + (Number(stats.votes) || 0) * 2; };
              const popular = repos.slice().sort((a,b) => score(b) - score(a)).slice(0,3);
              popularMount.innerHTML = '<h3 class="home-popular-heading"><i data-lucide="trending-up"></i> Repositorios populares</h3><div class="home-popular-grid"></div>';
              const grid = popularMount.querySelector('.home-popular-grid');
              popular.forEach((item,index) => {
                const name = String(item.titulo || item.title || 'Repositorio');
                const logo = String(item.logoUrl || item.avatar || item.coverUrl || item.bannerUrl || 'blogpre.jpg');
                const stats = interactions[String(item._id || item.id || '')] || {};
                const activity = (Number(item.views) || 0) + (Number(stats.hearts) || 0) + (Number(stats.votes) || 0);
                const card = document.createElement('article');
                card.className = 'home-popular-repo';
                card.style.setProperty('--featured-delay', (index * 80) + 'ms');
                card.tabIndex = 0;
                card.setAttribute('role','button');
                card.innerHTML = '<img src="' + escapeHTML(logo) + '" alt="" loading="lazy"><div class="home-popular-repo-info"><strong>' + escapeHTML(name) + '</strong><span>' + activity.toLocaleString('es-MX') + ' visitas e interacciones</span></div>';
                const open = () => showRepoModal(item);
                card.addEventListener('click',open);
                card.addEventListener('keydown',event => { if(event.key === 'Enter' || event.key === ' '){event.preventDefault();open();} });
                grid.appendChild(card);
              });
              if (!popular.length) popularMount.innerHTML = '';
              if (window.lucide) lucide.createIcons();
            }
          } catch (popularError) { console.warn('No se pudieron cargar los repositorios populares:', popularError); }

          if (reposContainer) {
            reposContainer.replaceChildren();

            if (repos.length > 0) {
              repos.forEach((repo, index) => {
                const name = String(repo.titulo || repo.title || 'Herramienta');
                const logo = String(repo.logoUrl || repo.avatar || repo.coverUrl || 'blogpre.jpg');
                const desc = String(repo.descripcion || repo.excerpt || 'Sin descripción.');
                const extDesc = String(repo.extendedDesc || repo.content || desc);
                const download = String(repo.downloadUrl || '#');
                const version = repo.version ? 'v' + repo.version : 'v1.0';

                const card = document.createElement('div');
                card.className = 'source-app-card';
                card.style.setProperty('--source-index', String(Math.min(index, 8)));
                card.tabIndex = 0;
                card.setAttribute('role', 'button');
                card.setAttribute('aria-label', 'Ver detalles de ' + name);

                const image = document.createElement('img');
                image.src = logo;
                image.alt = name;
                image.className = 'source-app-logo';
                image.loading = 'lazy';
                image.onerror = function () {
                  this.onerror = null;
                  this.classList.add('is-broken');
                  this.removeAttribute('src');
                };

                const info = document.createElement('div');
                info.className = 'source-app-info';

                const title = document.createElement('span');
                title.className = 'source-app-name';
                title.textContent = name;

                const description = document.createElement('p');
                description.className = 'source-app-description';
                description.textContent = desc;

                const versionLabel = document.createElement('span');
                versionLabel.className = 'source-app-version';
                versionLabel.textContent = version;

                info.append(title, description, versionLabel);

                const openDetails = () => showRepoModal(repo);
                card.addEventListener('click', openDetails);
                card.addEventListener('keydown', event => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    openDetails();
                  }
                });

                card.dataset.sourceIndex = String(index);
                card.append(image, info);
                reposContainer.appendChild(card);
              });

              // Carrusel automático continuo, pausado durante la interacción humana.
              initHomeSourcesAutoScroll(reposContainer, repos);
            } else {
              reposContainer.innerHTML = '<p style="color: var(--text-secondary); padding: 10px;">No hay fuentes registradas.</p>';
            }
          }
        } catch (err) {
          console.error('Error al cargar repositorios para Fuentes Recomendadas:', err);
          const reposContainer = document.getElementById('homeReposContainer');
          if (reposContainer) reposContainer.innerHTML = '<p style="color: var(--text-secondary); padding: 10px;">No se pudieron cargar las fuentes. Inténtalo de nuevo más tarde.</p>';
        }

        // 4. Videos Destacados: reutiliza el endpoint de YouTube de la sección Videos.
        try {
          await loadHomeYouTubeRecommendations();
        } catch (youtubeError) {
          console.error('No se pudieron cargar las recomendaciones recientes de YouTube:', youtubeError);
          const videoContainer = document.getElementById('homeVideoCarousel');
          if (videoContainer) videoContainer.innerHTML = '<p class="home-youtube-state">No se pudieron cargar los videos recientes. Inténtalo más tarde.</p>';
        }


      } catch (err) {
        console.error('Error general cargando elementos dinámicos en el Index:', err);
      }
    }

    // Recomendaciones de YouTube: comparte la misma API que public/js/videos.js.
    function parseHomeYouTubePublishedDate(video) {
      const raw = String(
        video.publishedAt || video.published_at || video.fecha || video.date ||
        video.published || video.publishedText || video.timeText || ''
      ).trim();
      if (!raw) return 0;

      const relative = raw.match(/(?:hace\s+)?(\d+|un|una|one|a)\s+(segundos?|seconds?|minutos?|minutes?|horas?|hours?|d[ií]as?|days?|semanas?|weeks?|meses?|months?)(?:\s+ago)?/i);
      if (relative) {
        const amountText = relative[1].toLowerCase();
        const amount = /^\d+$/.test(amountText) ? Number(amountText) : 1;
        const unit = relative[2].toLowerCase();
        const unitMs = /segundo|second/.test(unit) ? 1000 :
          /minuto|minute/.test(unit) ? 60000 :
          /hora|hour/.test(unit) ? 3600000 :
          /d[ií]a|day/.test(unit) ? 86400000 :
          /semana|week/.test(unit) ? 604800000 :
          2592000000;
        return Date.now() - amount * unitMs;
      }

      const parsed = Date.parse(raw);
      return Number.isFinite(parsed) ? parsed : 0;
    }

    async function loadHomeYouTubeRecommendations() {
      const container = document.getElementById('homeVideoCarousel');
      if (!container || !window.BlogbazaDataLoader) return;

      const apiBase = window.BlogbazaDataLoader.apiBaseUrl;
      if (!apiBase) throw new Error('No está disponible la configuración de la API compartida.');

      const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
      const recentVideos = [];
      const seen = new Set();
      let continuation = '';
      let pageCount = 0;
      const maxPages = 8;

      do {
        const endpoint = apiBase + '/api/youtube/videos' +
          (continuation ? '?continuation=' + encodeURIComponent(continuation) : '');
        const response = await fetch(endpoint, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          cache: 'no-store'
        });
        if (!response.ok) throw new Error('La API de YouTube respondió con HTTP ' + response.status + '.');

        const payload = await response.json();
        if (!payload.success || !Array.isArray(payload.items)) {
          throw new Error(payload.error || 'La respuesta de YouTube no contiene videos válidos.');
        }

        let foundOlderVideo = false;
        payload.items.forEach(video => {
          const publishedAt = parseHomeYouTubePublishedDate(video);
          if (!publishedAt) return;
          if (publishedAt < cutoff) {
            foundOlderVideo = true;
            return;
          }

          const originalUrl = String(video.youtubeUrl || video.url || video.videoUrl || '');
          const idFromUrl = originalUrl.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/)([A-Za-z0-9_-]{6,})/);
          const videoId = String(video.youtubeId || video.id || (idFromUrl && idFromUrl[1]) || '');
          if (!videoId || seen.has(videoId)) return;

          seen.add(videoId);
          recentVideos.push({ ...video, youtubeId: videoId, __publishedAt: publishedAt });
        });

        continuation = payload.continuation || '';
        pageCount++;
        if (foundOlderVideo || !continuation || pageCount >= maxPages) break;
      } while (continuation);

      recentVideos.sort((a, b) => b.__publishedAt - a.__publishedAt);
      const selected = recentVideos.slice(0, 6);

      if (!selected.length) {
        container.innerHTML = '<p class="home-youtube-state">No hay videos publicados durante los últimos 7 días.</p>';
        return;
      }

      container.innerHTML = selected.map(video => {
        const videoId = video.youtubeId;
        const title = String(video.titulo || video.title || 'Video de YouTube');
        const thumbnail = String(
          video.thumbnail || video.thumbnailUrl ||
          (video.thumbnails && (video.thumbnails.high?.url || video.thumbnails.medium?.url || video.thumbnails.default?.url)) ||
          'https://img.youtube.com/vi/' + encodeURIComponent(videoId) + '/hqdefault.jpg'
        );
        const videoUrl = 'https://www.youtube.com/watch?v=' + encodeURIComponent(videoId);
        const publishedLabel = new Intl.DateTimeFormat('es-MX', {
          day: 'numeric', month: 'short'
        }).format(new Date(video.__publishedAt));

        return '<a class="home-youtube-card" href="' + escapeHTML(videoUrl) + '" target="_blank" rel="noopener noreferrer" aria-label="Ver ' + escapeHTML(title) + ' en YouTube">' +
          '<span class="home-youtube-media"><img src="' + escapeHTML(thumbnail) + '" alt="" loading="lazy" onerror="this.onerror=null;this.classList.add(\'is-broken\');this.removeAttribute(\'src\');"><span class="home-youtube-play" aria-hidden="true"><i data-lucide="play"></i></span></span>' +
          '<span class="home-youtube-card-content"><span class="home-youtube-published"><i data-lucide="clock-3"></i> Publicado ' + escapeHTML(publishedLabel) + '</span>' +
          '<strong class="home-youtube-title">' + escapeHTML(title) + '</strong>' +
          '<span class="home-youtube-cta"><i data-lucide="youtube"></i> Ver en YouTube <i data-lucide="arrow-up-right"></i></span></span>' +
          '</a>';
      }).join('');

      if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
    }

    // Desplazamiento lento y continuo exclusivo de Fuentes Recomendadas.
    function initHomeSourcesAutoScroll(container, repos) {
      if (!container || container.dataset.autoScrollReady === 'true') return;
      container.dataset.autoScrollReady = 'true';

      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (reduceMotion.matches) return;

      const originals = Array.from(container.querySelectorAll('.source-app-card'));
      if (originals.length < 2) return;

      // Duplicar la fila permite volver al inicio sin un salto visible.
      originals.forEach(card => {
        const clone = card.cloneNode(true);
        const index = Number(card.dataset.sourceIndex);
        clone.dataset.sourceClone = 'true';
        clone.setAttribute('aria-hidden', 'true');
        clone.tabIndex = -1;
        clone.querySelectorAll('[tabindex]').forEach(node => node.tabIndex = -1);
        clone.addEventListener('click', () => {
          if (repos[index]) showRepoModal(repos[index]);
        });
        container.appendChild(clone);
      });

      let frame = 0;
      let previousTime = 0;
      let pausedUntil = 0;
      let userActive = false;
      let hideIndicatorTimer = 0;
      let scrollIdleTimer = 0;
      const speed = 34; // píxeles por segundo: fluido, pero todavía pausado.

      const pauseForUser = () => {
        userActive = true;
        pausedUntil = performance.now() + 1700;
        container.classList.add('is-user-scrolling');
        clearTimeout(hideIndicatorTimer);
        cancelAnimationFrame(frame);
        frame = 0;
        previousTime = 0;
      };
      const resumeAfterUser = () => {
        userActive = false;
        pausedUntil = performance.now() + 1200;
        clearTimeout(hideIndicatorTimer);
        hideIndicatorTimer = setTimeout(() => {
          if (!userActive) container.classList.remove('is-user-scrolling');
        }, 950);
        if (!frame) frame = requestAnimationFrame(animate);
      };

      ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(type => {
        container.addEventListener(type, pauseForUser, { passive: type !== 'keydown' });
      });
      ['touchend', 'pointerup', 'pointercancel', 'keyup'].forEach(type => {
        container.addEventListener(type, resumeAfterUser, { passive: true });
      });
      container.addEventListener('scroll', () => {
        if (userActive) {
          clearTimeout(hideIndicatorTimer);
          clearTimeout(scrollIdleTimer);
          scrollIdleTimer = setTimeout(resumeAfterUser, 1100);
        }
      }, { passive: true });
      container.addEventListener('pointerleave', () => {
        if (userActive) resumeAfterUser();
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          cancelAnimationFrame(frame);
          frame = 0;
          previousTime = 0;
        } else if (!userActive && !frame) {
          frame = requestAnimationFrame(animate);
        }
      });
      reduceMotion.addEventListener?.('change', event => {
        if (event.matches) {
          cancelAnimationFrame(frame);
          frame = 0;
        } else if (!userActive && !frame) {
          frame = requestAnimationFrame(animate);
        }
      });

      function animate(timestamp) {
        frame = 0;
        if (document.hidden || userActive || reduceMotion.matches) return;
        if (timestamp < pausedUntil) {
          frame = requestAnimationFrame(animate);
          return;
        }
        if (previousTime) {
          const elapsed = Math.min(timestamp - previousTime, 64);
          const firstClone = container.querySelector('[data-source-clone="true"]');
          const firstOriginal = originals[0];
          const loopWidth = firstClone && firstOriginal
            ? firstClone.offsetLeft - firstOriginal.offsetLeft
            : 0;
          if (loopWidth > container.clientWidth) {
            container.scrollLeft += speed * elapsed / 1000;
            if (container.scrollLeft >= loopWidth) {
              container.scrollLeft -= loopWidth;
            }
          }
        }
        previousTime = timestamp;
        frame = requestAnimationFrame(animate);
      }

      frame = requestAnimationFrame(animate);
    }

    // Los Posts destacados reutilizan el mismo previsualizador normal de Noticias.
    function openHomeFeaturedPostPreview(post, displayedImageUrl = '') {
      if (!post || typeof post !== 'object') return;
      const title = post.titulo || post.title || 'Sin título';
      const image = displayedImageUrl || post.coverUrl || post.cover || post.imagen || post.image || '';
      const postForNewsPreview = {
        ...post,
        __homeFeaturedPost: true,
        sourcePlatform: 'blogbaza-post',
        title,
        author: post.autor || post.author || 'El Tío Baza',
        authorAvatar: post.authorAvatar || post.avatar || post.avatarUrl || '',
        category: post.categoria || post.category || 'General',
        date: post.fecha || post.date || post.createdAt || '',
        image,
        url: window.location.origin + '/posts.html' + ((post._id || post.id) ? '?id=' + encodeURIComponent(post._id || post.id) : '')
      };
      window.currentActivePost = post;
      openNewsModal(postForNewsPreview, image);
    }


    // Modal de Repositorios compartido con la sección Repos: mismo renderizador y acciones.
    const homeRepoModal = document.getElementById('homeRepoModal');
    const homeRepoModalBody = document.getElementById('homeRepoModalBody');
    const homeCloseRepoModal = document.getElementById('homeCloseRepoModal');
    const homeRepoModalDragHandle = document.getElementById('homeRepoModalDragHandle');
    const homeRepoInteractions = Object.create(null);
    const modal = homeRepoModal, modalBody = homeRepoModalBody, closeModalBtn = homeCloseRepoModal;
    let repoModalReturnFocus = null, repoModalScrollY = 0, repoModalDescriptionExpanded = false;

    function getRepoInteractionId(item) { return String(item?._id || item?.id || item?.appId || '').trim(); }
    function renderRepoInteractionActions(item, modalMode = false) {
      const id = getRepoInteractionId(item);
      const state = homeRepoInteractions[id] || { hearts:0, votes:0, hearted:false, voted:false };
      const cls = modalMode ? 'repo-interaction-actions is-modal' : 'repo-interaction-actions';
      return `<div class="${cls}" data-interaction-id="${id}">
        <button type="button" class="repo-interaction-btn repo-heart-btn ${state.hearted?'is-active':''}" data-repo-action="heart" data-repo-id="${id}" aria-pressed="${Boolean(state.hearted)}" aria-label="${state.hearted?'Quitar Me gusta':'Me gusta'}" ${id?'':'disabled'}><i data-lucide="heart" aria-hidden="true"></i><span>${Number(state.hearts)||0}</span></button>
        <button type="button" class="repo-interaction-btn repo-vote-btn ${state.voted?'is-active':''}" data-repo-action="vote" data-repo-id="${id}" aria-pressed="${Boolean(state.voted)}" aria-label="${state.voted?'Ya votaste por este repositorio':'Votar por este repositorio'}" ${!id||state.voted?'disabled':''}><i data-lucide="thumbs-up" aria-hidden="true"></i><span>${state.voted?'Votaste':'Votar'}</span><b>${Number(state.votes)||0}</b></button>
      </div>`;
    }
    function bindRepoInteractionButtons(root) {
      if (!root) return;
      root.querySelectorAll('[data-repo-action]').forEach(button => {
        if (button.dataset.interactionBound === 'true') return;
        button.dataset.interactionBound = 'true';
        button.addEventListener('click', async event => {
          event.preventDefault(); event.stopPropagation();
          const repoId=button.dataset.repoId, action=button.dataset.repoAction;
          if(!repoId||button.disabled)return;
          button.disabled=true; button.classList.add('is-loading');
          try {
            const response=await fetch('/api/repos/interactions/'+action,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({repoId})});
            const payload=await response.json().catch(()=>({}));
            if(response.status===401||payload.code==='AUTH_REQUIRED'){window.location.href='/api/auth/discord/start';return;}
            if(!response.ok){alert(payload.error||'No se pudo guardar tu interacción.');return;}
            if(action==='heart')homeRepoInteractions[repoId]={...(homeRepoInteractions[repoId]||{}),hearts:payload.hearts,hearted:payload.hearted};
            else homeRepoInteractions[repoId]={...(homeRepoInteractions[repoId]||{}),votes:payload.votes,voted:true};
            openModal(window.currentActiveRepo);
          } catch(error){console.error('Error al guardar interacción:',error);alert('No se pudo conectar con el servidor. Inténtalo de nuevo.');}
          finally{button.classList.remove('is-loading');button.disabled=false;}
        });
      });
    }

    function openModal(item) {
      if (!item) return;
      window.currentActiveRepo = item;
      repoModalReturnFocus = document.activeElement;
      repoModalScrollY = window.scrollY || window.pageYOffset || 0;
      repoModalDescriptionExpanded = false;

      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', item.titulo || item.title || 'Detalles del repositorio');
      modal.setAttribute('aria-hidden', 'false');
      document.body.classList.add('repo-modal-open');
      document.body.style.position = 'fixed';
      document.body.style.top = '-' + repoModalScrollY + 'px';
      document.body.style.width = '100%';
      modal.classList.add('active');

      modalBody.innerHTML = `
        <div class="repo-modal-skeleton" aria-label="Cargando detalles" role="status">
          <div class="repo-skeleton-banner"></div>
          <div class="repo-skeleton-heading"><span></span><span></span></div>
          <div class="repo-skeleton-line"></div><div class="repo-skeleton-line short"></div>
          <div class="repo-skeleton-meta"></div>
        </div>`;
      requestAnimationFrame(() => {
        if (window.currentActiveRepo !== item || !modal.classList.contains('active')) return;

        const title = item.titulo || item.title || 'Sin título';
        const desc = item.descripcion || item.excerpt || 'Sin descripción detallada.';
        const extendedDesc = item.extendedDesc || item.content || desc;
        const banner = item.imageUrl || item.bannerUrl || item.coverUrl || '';
        const logo = item.logoUrl || item.avatar || '';
        const author = item.by || item.By || item.autor || item.author || 'El Tio Baza';
        const authorLabel = item.by || item.By ? 'By' : 'Creador / Autor';
        const rawWebUrl = item.webUrl || item.website || '';
        const rawWebUrlTrim = rawWebUrl ? rawWebUrl.trim() : '';
        const hasWeb = rawWebUrlTrim !== '' && rawWebUrlTrim !== '#' && rawWebUrlTrim !== 'undefined';
        const rawDownloadUrl = item.downloadUrl ? item.downloadUrl.trim() : '';
        const hasDownload = rawDownloadUrl !== '' && rawDownloadUrl !== '#' && rawDownloadUrl !== 'undefined';
        const version = item.version ? 'v' + item.version : '';
        const toText = value => Array.isArray(value) ? value.join(' · ') : (value || '');
        const metadata = item.tipo === 'emulador' ? [
          ['Versión', item.version],
          ['Fecha de lanzamiento', item.fecha],
          ['Primer lanzamiento', item.firstReleaseDate],
          ['Release tag', item.releaseTag],
          ['Desarrollador', item.desarrollador, 'developer'],
          ['UWP Port by', item.by],
          ['Compatibilidad', item.compatibilidad, 'chip'],
          ['Maintainers', toText(item.maintainers)],
          ['Requisitos', toText(item.requisitos)],
          ['Características', toText(item.features)]
        ].filter(entry => entry[1]) : [];
        const metadataHtml = metadata.length ? `
          <section class="repo-modal-meta" aria-label="Información del repositorio">
            ${metadata.map(([label,value,type]) => `
              <div class="repo-meta-item">
                <span class="repo-meta-label">${label}</span>
                <span class="repo-meta-value">${type === 'developer' ? '<span class="repo-developer-chip">DEVELOPER</span> ' : ''}${type === 'chip' ? '<span class="repo-compat-chip">' + value + '</span>' : value}</span>
              </div>`).join('')}
          </section>` : '';

        const downloads = Array.isArray(item.downloads)
          ? item.downloads.filter(entry => typeof entry?.url === 'string' && entry.url.trim() && entry.url.trim() !== '#' && entry.url.trim() !== 'undefined')
          : [];
        const downloadUrl = downloads.length === 1 ? downloads[0].url.trim() : rawDownloadUrl;
        const downloadAction = downloads.length > 1
          ? `<details class="repo-download-menu repo-modal-download-primary"><summary class="repo-action-btn btn-download"><i data-lucide="download" aria-hidden="true"></i><span>Descargar</span><i data-lucide="chevron-down" aria-hidden="true"></i></summary><div class="repo-download-options">${downloads.map((entry,index) => { const label = entry.label || entry.name || entry.filename || 'Descarga ' + (index + 1); return `<a href="${entry.url.trim()}" target="_blank" rel="noopener" class="repo-download-option">${label}</a>`; }).join('')}</div></details>`
          : (downloadUrl && downloadUrl !== '#' && downloadUrl !== 'undefined'
            ? `<a href="${downloadUrl}" class="repo-action-btn btn-download repo-modal-download-primary" target="_blank" rel="noopener"><i data-lucide="download" aria-hidden="true"></i><span>Descargar</span></a>`
            : '');
        const descriptionText = String(extendedDesc).replace(/\n/g, '<br>');
        const hasLongDescription = String(extendedDesc).length > 220;
        const descriptionHtml = `
          <section class="repo-modal-description" id="repoModalDescription">
            <div class="repo-description-copy ${hasLongDescription ? 'is-collapsed' : ''}" id="repoDescriptionCopy">${descriptionText}</div>
            ${hasLongDescription ? '<button type="button" class="repo-read-more" id="repoReadMore" aria-expanded="false" aria-controls="repoDescriptionCopy">Leer más</button>' : ''}
          </section>`;

        modalBody.innerHTML = `
          <div class="repo-modal-hero">
            ${banner
              ? `<img src="${banner}" alt="Portada de ${title}" class="repo-modal-banner" loading="eager" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'repo-modal-image-placeholder',textContent:'Imagen no disponible','aria-label':'Imagen no disponible'}))">`
              : '<div class="repo-modal-image-placeholder" role="img" aria-label="Sin imagen de portada"></div>'}
            <div class="repo-modal-hero-shade"></div>
          </div>
          <header class="repo-modal-heading">
            <div class="repo-modal-identity">
              ${logo ? `<img src="${logo}" alt="Logo de ${title}" class="repo-modal-logo" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'repo-modal-logo-placeholder','aria-label':'Logo no disponible'}))">` : '<span class="repo-modal-logo-placeholder" aria-hidden="true"></span>'}
              <div class="repo-modal-title-wrap">
                <h2 class="repo-modal-title">${title}</h2>
                <p class="repo-modal-author">${authorLabel}: <strong>${author}</strong></p>
                ${version ? `<span class="repo-modal-version">${version}</span>` : ''}
              </div>
            </div>
            <button type="button" class="repo-modal-share" onclick="shareHomeRepoModal()" aria-label="Compartir repositorio" title="Compartir repositorio"><i data-lucide="share-2" aria-hidden="true"></i><span>Compartir</span></button>
          </header>
          ${renderRepoInteractionActions(item, true)}
          ${descriptionHtml}
          ${metadataHtml}
          <footer class="repo-modal-actions">
            ${downloadAction}
            <div class="repo-modal-secondary-actions">
              ${item.releaseNotesUrl ? `<a href="${item.releaseNotesUrl}" class="repo-action-btn btn-official" target="_blank" rel="noopener"><i data-lucide="file-text" aria-hidden="true"></i><span>Notas de versión</span></a>` : ''}
              ${hasWeb ? `<a href="${rawWebUrlTrim}" class="repo-action-btn btn-official" target="_blank" rel="noopener"><i data-lucide="external-link" aria-hidden="true"></i><span>Visitar sitio web</span></a>` : ''}
            </div>
          </footer>
        `;

        const readMore = document.getElementById('repoReadMore');
        if (readMore) readMore.addEventListener('click', () => {
          const copy = document.getElementById('repoDescriptionCopy');
          const expanded = readMore.getAttribute('aria-expanded') === 'true';
          copy.classList.toggle('is-collapsed', expanded);
          readMore.setAttribute('aria-expanded', String(!expanded));
          readMore.textContent = expanded ? 'Leer más' : 'Leer menos';
        });
        if (window.lucide) lucide.createIcons();
        bindRepoInteractionButtons(modalBody);
});
      closeModalBtn.focus({ preventScroll: true });
    }
    function closeModal() {
      if (!modal.classList.contains('active')) return;
      modal.classList.remove('active');
      modal.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('repo-modal-open');
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.width = '';
      window.scrollTo(0, repoModalScrollY);
      if (repoModalReturnFocus && typeof repoModalReturnFocus.focus === 'function') {
        repoModalReturnFocus.focus({ preventScroll: true });
      }
      repoModalReturnFocus = null;
}
    function trapRepoModalFocus(event) {
      if (!modal.classList.contains('active')) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeModal();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = [...modal.querySelectorAll('a[href], button:not([disabled]), summary, [tabindex]:not([tabindex="-1"])')]
        .filter(element => element.offsetParent !== null);
      if (!focusable.length) {
        event.preventDefault();
        closeModalBtn.focus();
        return;
      }
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    }

    document.addEventListener('keydown', trapRepoModalFocus);
    homeCloseRepoModal.addEventListener('click', closeModal);
    homeRepoModal.addEventListener('click', event => { if(event.target===homeRepoModal) closeModal(); });
    const homeRepoModalContent=homeRepoModal.querySelector('.repo-modal-content');
    let homeDragPointerId=null,homeDragStartY=0,homeDragLastY=0,homeDragLastTime=0,homeDragVelocity=0;
    if(homeRepoModalDragHandle&&homeRepoModalContent){
      homeRepoModalDragHandle.addEventListener('pointerdown',event=>{
        if(event.pointerType!=='touch'||!homeRepoModal.classList.contains('active'))return;
        homeDragPointerId=event.pointerId;homeDragStartY=event.clientY;homeDragLastY=event.clientY;homeDragLastTime=performance.now();homeDragVelocity=0;
        homeRepoModalContent.classList.add('is-dragging');homeRepoModalDragHandle.setPointerCapture(event.pointerId);event.preventDefault();
      });
      homeRepoModalDragHandle.addEventListener('pointermove',event=>{
        if(event.pointerId!==homeDragPointerId)return;
        const delta=Math.max(0,event.clientY-homeDragStartY),now=performance.now();
        homeDragVelocity=(event.clientY-homeDragLastY)/Math.max(1,now-homeDragLastTime);homeDragLastY=event.clientY;homeDragLastTime=now;
        homeRepoModalContent.style.setProperty('--repo-drag-y',delta+'px');event.preventDefault();
      });
      const finishHomeDrag=event=>{
        if(event.pointerId!==homeDragPointerId)return;
        const delta=Math.max(0,event.clientY-homeDragStartY),shouldClose=delta>110||(delta>55&&homeDragVelocity>.65);
        homeDragPointerId=null;homeRepoModalContent.classList.remove('is-dragging');homeRepoModalContent.style.removeProperty('--repo-drag-y');if(shouldClose)closeModal();
      };
      homeRepoModalDragHandle.addEventListener('pointerup',finishHomeDrag);
      homeRepoModalDragHandle.addEventListener('pointercancel',finishHomeDrag);
    }

    function showRepoModal(item) {
      if (!item || typeof item !== 'object') return;
      openModal(item);
    }

    function shareHomeRepoModal() {
      const item = window.currentActiveRepo || {};
      const repoId = item._id || item.id || '';
      const shareTitle = item.titulo || item.title || document.title;
      const slug = String(shareTitle).normalize('NFD').replace(/[\\u0300-\\u036f]/g, '')
        .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'publicacion';
      const shareUrl = window.location.origin + '/share/repos/' + encodeURIComponent(slug) + '?id=' + encodeURIComponent(repoId);
      const category = String(item.categoria || item.category || item.categorySlug || '').trim().toLowerCase();
      const shareText = ['emuladores', 'emulator', 'emulators'].includes(category)
        ? 'Mira este emulador: ' + shareTitle : 'Mira esta herramienta: ' + shareTitle;
      if (navigator.share) {
        navigator.share({ title: shareTitle, text: shareText, url: shareUrl }).catch(() => {});
      } else if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(shareUrl).then(() => alert('¡Enlace del repositorio copiado al portapapeles!\\n' + shareUrl)).catch(() => {});
      }
    }

    // Lógica del Carrusel de Videos automático con intervalos de segundos
    function initVideoCarousel() {
      const slides = document.querySelectorAll('.video-carousel-slide');
      if (slides.length <= 1) return;

      let currentIndex = 0;
      setInterval(() => {
        slides[currentIndex].classList.remove('active');
        currentIndex = (currentIndex + 1) % slides.length;
        slides[currentIndex].classList.add('active');
        if (window.lucide) lucide.createIcons();
      }, 5000); // Cambia cada 5 segundos
    }

    // Función dedicada para compartir consultando la API y generando el link con la imagen del post
    async function sharePostFromHome(postId, fallbackTitle, fallbackCover) {
      let shareTitle = fallbackTitle || 'Publicación';
      let shareImage = fallbackCover || '';

      // Consulta a la API para verificar la información más actualizada del post
      if (postId) {
        try {
          const res = await fetch(`${API_BASE_URL}/api/posts/${postId}`);
          if (res.ok) {
            const data = await res.json();
            const post = data.post || data;
            shareTitle = post.titulo || post.title || shareTitle;
            shareImage = post.coverUrl || post.banner || post.imagen || shareImage;
          }
        } catch (e) {
          // Si falla la API individual se mantiene el respaldo local
        }
      }

      // Construcción del enlace del post incluyendo el parámetro de la imagen para la vista previa
      let shareUrl = window.location.origin + '/posts.html?id=' + encodeURIComponent(postId || '');
      if (shareImage) {
        shareUrl += '&img=' + encodeURIComponent(shareImage);
      }

      if (navigator.share) {
        navigator.share({
          title: shareTitle,
          text: 'Echa un vistazo a este post: ' + shareTitle,
          url: shareUrl
        }).catch(() => {});
      } else {
        navigator.clipboard.writeText(shareUrl).then(() => {
          alert('¡Enlace del post copiado al portapapeles!\n' + shareUrl);
        });
      }
    }
