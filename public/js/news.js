

  let allNewsData = [];
  let filteredNewsData = [];
  let currentNewsMode = 'news';
  let currentNewsCategory = 'all';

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

  let newsPreviewReturnFocus = null;
  let newsPreviewScrollY = 0;
  function openNewsPreviewShell() {
    const modal = document.getElementById('newsPreviewModal');
    if (!modal) return;
    newsPreviewReturnFocus = document.activeElement;
    newsPreviewScrollY = window.scrollY || window.pageYOffset || 0;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('news-preview-open');
    document.body.style.position = 'fixed';
    document.body.style.top = '-' + newsPreviewScrollY + 'px';
    document.body.style.width = '100%';
    document.getElementById('newsPreviewClose')?.focus({preventScroll:true});
    if (window.lucide) lucide.createIcons();
  }

  function closeNewsPreview() {
    const modal = document.getElementById('newsPreviewModal');
    if (!modal || !modal.classList.contains('is-open')) return;
    modal.classList.remove('is-open', 'is-expanded');
    const fullView = document.getElementById('newsFullArticle');
    const previewView = document.getElementById('newsPreviewContent');
    if (fullView) { fullView.hidden = true; fullView.setAttribute('aria-hidden', 'true'); }
    if (previewView) previewView.hidden = false;
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('news-preview-open');
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.width = '';
    window.scrollTo(0, newsPreviewScrollY);
    if (newsPreviewReturnFocus && typeof newsPreviewReturnFocus.focus === 'function') newsPreviewReturnFocus.focus({preventScroll:true});
    newsPreviewReturnFocus = null;
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (window.lucide) lucide.createIcons();

    const modal = document.getElementById('newsPreviewModal');
    const closeBtn = document.getElementById('newsPreviewClose');
    const dragHandle = document.getElementById('newsPreviewDragHandle');
    if (closeBtn) closeBtn.addEventListener('click', closeNewsPreview);
    if (modal) modal.addEventListener('click', event => {
      if (event.target === modal) closeNewsPreview();
    });
    document.addEventListener('keydown', event => {
      if (!modal?.classList.contains('is-open')) return;
      if (event.key === 'Escape') { closeNewsPreview(); return; }
      if (event.key === 'Tab') {
        const focusable = Array.from(modal.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),[tabindex]:not([tabindex="-1"])')).filter(node => node.offsetParent !== null);
        if (!focusable.length) return;
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    });

    // Gesto de cierre limitado al tirador; el desplazamiento de la noticia permanece libre.
    const panel = modal?.querySelector('.news-preview-panel');
    let dragPointerId = null, dragStartY = 0, dragLastY = 0, dragLastTime = 0, dragVelocity = 0;
    if (dragHandle && panel) {
      dragHandle.addEventListener('pointerdown', event => {
        if (event.pointerType !== 'touch' || !modal.classList.contains('is-open')) return;
        dragPointerId = event.pointerId; dragStartY = event.clientY; dragLastY = event.clientY; dragLastTime = performance.now(); dragVelocity = 0;
        panel.classList.add('is-dragging'); dragHandle.setPointerCapture(event.pointerId); event.preventDefault();
      });
      dragHandle.addEventListener('pointermove', event => {
        if (event.pointerId !== dragPointerId) return;
        const delta = Math.max(0,event.clientY-dragStartY), now = performance.now();
        dragVelocity = (event.clientY-dragLastY)/Math.max(1,now-dragLastTime);
        dragLastY = event.clientY; dragLastTime = now;
        panel.style.setProperty('--news-drag-y',delta+'px'); event.preventDefault();
      });
      const finishDrag = event => {
        if (event.pointerId !== dragPointerId) return;
        const delta = Math.max(0,event.clientY-dragStartY);
        const shouldClose = delta > 110 || (delta > 55 && dragVelocity > .65);
        dragPointerId = null; panel.classList.remove('is-dragging'); panel.style.removeProperty('--news-drag-y');
        if (shouldClose) closeNewsPreview();
      };
      dragHandle.addEventListener('pointerup',finishDrag);
      dragHandle.addEventListener('pointercancel',finishDrag);
      dragHandle.addEventListener('lostpointercapture',event => {
        if (event.pointerId !== dragPointerId) return;
        dragPointerId = null; panel.classList.remove('is-dragging'); panel.style.removeProperty('--news-drag-y');
      });
    }

    const searchInput = document.getElementById('newsSearchInput');
    const clearBtn = document.getElementById('clearNewsSearchBtn');
    
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        renderFilteredNews();
        if (clearBtn) clearBtn.classList.toggle('hidden', searchInput.value.trim() === '');
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        searchInput.value = '';
        clearBtn.classList.add('hidden');
        renderFilteredNews();
      });
    }

    fetchAndRenderNoticias().then(() => {
      const urlParams = new URLSearchParams(window.location.search);
      const newsIdFromUrl = urlParams.get('id');
      if (newsIdFromUrl && allNewsData.length > 0) {
        const target = allNewsData.find(n => String(n._id || n.id) === String(newsIdFromUrl));
        if (target) {
          openNewsModal(target);
          // Los enlaces compartidos abren directamente la lectura completa.
          document.getElementById('newsPreviewExpand')?.click();
        }
      }
    });
  });

  async function fetchAndRenderNoticias() {
    const container = document.getElementById('noticiasGridContainer');

    try {
      if (!window.BlogbazaDataLoader) {
        throw new Error('El cargador compartido no está disponible');
      }

      const result = await window.BlogbazaDataLoader.getContent('noticias');
      allNewsData = result.items;
      renderFilteredNews();

    } catch (error) {
      console.error('Error al cargar noticias:', error);
      if (container) {
        container.innerHTML = `
          <div class="empty-state" style="grid-column: 1/-1; text-align: center; padding: 40px;">
            <i data-lucide="alert-triangle" class="empty-state-icon" style="color: #ef4444; width: 48px; height: 48px; margin-bottom: 12px;"></i>
            <h3>No se pudieron cargar las noticias</h3>
            <p>Verifica la conexión con el servidor.</p>
            <button class="btn-secondary" onclick="fetchAndRenderNoticias()" style="margin-top: 15px; padding: 8px 16px; cursor: pointer;">Reintentar</button>
          </div>
        `;
        if (window.lucide) lucide.createIcons();
      }
    }
  }

  function getNewsMedia(item) {
    if (!item || typeof item !== "object") return [];
    const media = [];
    const seen = new Set();
    const imageKeys = ["url","media_url_https","media_url","mediaUrl","image_url","imageUrl","src","secure_url","original","large","full","thumbnail_url","thumbnailUrl","image","photo","thumbnail","preview_image","previewImage"];
    const normalizeMediaUrl = value => {
      let raw = String(value ?? "").trim().replace(/&amp;/gi, "&").replace(/\\\//g, "/");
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

  // RENDERIZADO EXTERIOR: TARJETAS COMPACTAS CON RESUMEN CORTO
  function renderFilteredNews() {
    const container = document.getElementById('noticiasGridContainer');
    const resultsText = document.getElementById('newsResultsText');
    const searchInput = document.getElementById('newsSearchInput');
    const query = searchInput ? searchInput.value.toLowerCase().trim() : '';

    if (!container) return;

    const categoryTokens = item => {
      if (String(item.sourcePlatform || item.platform || '').toLowerCase() !== 'rss') return [];
      const raw = item.rssCategories || item.categories || item.categoryTags || [];
      const values = Array.isArray(raw) ? raw : (typeof raw === 'string' ? raw.split(/[\\s,;|]+/) : []);
      return [...new Set(values.map(value => String(value || '').trim()).filter(Boolean))];
    };
    const availableCategories = [...new Set(allNewsData.flatMap(categoryTokens))]
      .sort((a,b) => a.localeCompare(b,'es',{sensitivity:'base'}));
    const categoryFilters = document.getElementById('newsRssCategoryFilters');
    if (categoryFilters) {
      categoryFilters.hidden = availableCategories.length === 0;
      if (currentNewsCategory !== 'all' && !availableCategories.some(value => value.toLocaleLowerCase() === currentNewsCategory.toLocaleLowerCase())) currentNewsCategory = 'all';
      categoryFilters.innerHTML = availableCategories.length
        ? ['all',...availableCategories].map(value => {
            const label = value === 'all' ? 'Todas' : value;
            const active = value === 'all' ? currentNewsCategory === 'all' : value.toLocaleLowerCase() === currentNewsCategory.toLocaleLowerCase();
            return '<button type="button" class="news-rss-category-button' + (active ? ' is-active' : '') + '" data-news-category="' + escapeHTML(value) + '" aria-pressed="' + (active ? 'true' : 'false') + '">' + escapeHTML(label) + '</button>';
          }).join('')
        : '';
      categoryFilters.querySelectorAll('[data-news-category]').forEach(button => button.addEventListener('click', () => {
        currentNewsCategory = button.dataset.newsCategory || 'all';
        renderFilteredNews();
      }));
    }

    filteredNewsData = allNewsData.filter(item => {
      const category = (item.categoria || item.category || 'general').toLowerCase();
      const itemCategories = categoryTokens(item);
      const matchesCategory = currentNewsCategory === 'all' || itemCategories.some(value => value.toLocaleLowerCase() === currentNewsCategory.toLocaleLowerCase());
      const title = (item.titulo || item.title || '').toLowerCase();
      const excerpt = (item.subtitulo || item.contenido || item.description || item.content || '').toLowerCase();

      const matchesMode = (currentNewsMode === 'news') ? true : (category.includes('xbox') || title.includes('xbox') || excerpt.includes('xbox'));
      const matchesSearch = !query || title.includes(query) || excerpt.includes(query);

      return matchesMode && matchesCategory && matchesSearch;
    });

    if (resultsText) {
      resultsText.textContent = `Mostrando ${filteredNewsData.length} noticia(s)`;
    }

    if (filteredNewsData.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="grid-column: 1/-1; text-align: center; padding: 40px;">
          <i data-lucide="newspaper" class="empty-state-icon" style="width: 48px; height: 48px; margin-bottom: 12px; color: var(--text-secondary);"></i>
          <h3>No se encontraron noticias</h3>
          <p style="color: var(--text-secondary);">Intenta con otros términos en la búsqueda.</p>
        </div>
      `;
      if (window.lucide) lucide.createIcons();
      return;
    }

    container.innerHTML = filteredNewsData.map((item, index) => {
      const category = item.categoria || item.category || 'XBOX Wire Español';
      const title = item.titulo || item.title || 'Noticia sin título';
      const publishedDate = getNewsPublishedDate(item.fecha || item.date || item.createdAt || item.timestamp || '');
      const date = publishedDate ? formatNewsTimeAgo(publishedDate) : 'Reciente';
      const author = item.autor || item.author || 'RXx8';
      const authorAvatar = isVandalRssNews(item)
        ? '<img src="' + escapeHTML(VANDAL_RSS_AVATAR) + '" alt="Avatar de Vandal" loading="lazy" style="width:18px;height:18px;display:inline-block;vertical-align:middle;object-fit:cover;border-radius:50%;margin-left:5px;">'
        : '';
      const image = getNewsImageUrl(item) || 'blogpre.jpg';

      // SOLO MOSTRAR SUBTÍTULO AFUERA (Resumen Corto)
      let shortSummary = item.subtitulo || 'Haz clic para leer la noticia completa...';
      
      // Limpiar etiquetas HTML por si acaso
      const parser = new DOMParser();
      const parsedDoc = parser.parseFromString(shortSummary, 'text/html');
      cleanSummary = parsedDoc.body.textContent || parsedDoc.body.innerText || '';

      return `
        <article class="featured-diagonal-card news-clickable-card" data-index="${index}" style="cursor: pointer; margin-bottom: 20px; background: var(--bg-card, #161b22); border-radius: 14px; overflow: hidden; border: 1px solid var(--border-color, #30363d);">
          <div class="diagonal-media-wrapper" style="width: 100%; height: 210px; overflow: hidden; position: relative;">
            <img src="${image}" alt="${escapeHTML(title)}" style="width: 100%; height: 100%; object-fit: cover;">
            <div style="position: absolute; top: 12px; left: 12px;">
              <span class="tag" style="background: rgba(16,124,16,0.85); color: #fff; padding: 4px 10px; border-radius: 6px; font-size: 0.75rem; font-weight: 700;">${escapeHTML(category)}</span>
            </div>
          </div>
          
          <div class="diagonal-content" style="padding: 16px;">
            <div style="margin-bottom: 8px;">
              <h3 style="margin: 0; font-size: 1.2rem; color: var(--text-primary, #fff); line-height: 1.4;">${escapeHTML(title)}</h3>
            </div>

            <!-- RESUMEN CORTO LIMITADO A MÁXIMO 2 LÍNEAS PARA NO SATURAR LA PANTALLA -->
            <p style="margin: 0 0 14px 0; font-size: 0.9rem; color: var(--text-secondary); line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">
              ${escapeHTML(cleanSummary)}
            </p>
            
            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 0.8rem; color: var(--text-muted); border-top: 1px solid var(--border-color, #30363d); padding-top: 10px;">
              <span><i data-lucide="user" style="width: 12px; height: 12px; vertical-align: middle;"></i> ${escapeHTML(author)}${authorAvatar}</span>
              <span><i data-lucide="calendar" style="width: 12px; height: 12px; vertical-align: middle;"></i> ${escapeHTML(date)}</span>
            </div>
          </div>
        </article>
      `;
    }).join('');

    if (window.lucide) lucide.createIcons();

    document.querySelectorAll('.news-clickable-card').forEach(card => {
      card.addEventListener('click', () => {
        const idx = card.getAttribute('data-index');
        const targetItem = filteredNewsData[idx];
        if (targetItem) {
          // Reutilizar la URL exacta de la imagen que ya se ve en esta tarjeta.
          const cardImage = card.querySelector('.diagonal-media-wrapper img');
          const displayedImageUrl = cardImage ? (cardImage.currentSrc || cardImage.src || cardImage.getAttribute('src') || '') : '';
          openNewsModal(targetItem, displayedImageUrl);
        }
      });
    });
  }

  // PREVISUALIZACIÓN INTERIOR: AQUÍ SÍ SE CARGA TODO EL TEXTO EXTENSO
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
  function openNewsModal(item, displayedImageUrl = '') {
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
    if (shareBtn) shareBtn.addEventListener('click', event => { event.stopPropagation(); shareNewsById(newsId, title, articleUrl); });
    const expandBtn = document.getElementById('newsPreviewExpand');
    if (expandBtn) expandBtn.addEventListener('click', event => {
      event.stopPropagation();
      openFullNewsArticle(item, { title, author, avatar, image, media, category, date, timeAgo, articleUrl });
    });
    bindNewsMediaGalleries(content);
    if (window.lucide) lucide.createIcons();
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
    document.getElementById('newsFullShare')?.addEventListener('click', () => shareNewsById(item._id || item.id || '', fullTitle, meta.articleUrl));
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

  function escapeHTML(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderNewsActionButtons(buttons) {
    if (!Array.isArray(buttons) || !buttons.length) return '';
    const safeButtons = buttons.filter(button => {
      if (!button || !String(button.label || '').trim()) return false;
      try {
        const url = new URL(String(button.url || '').trim());
        return url.protocol === 'https:' || url.protocol === 'http:';
      } catch { return false; }
    });
    if (!safeButtons.length) return '';
    return '<footer class="news-preview-actions">' +
      safeButtons.map(button => {
        const url = new URL(String(button.url).trim()).href;
        return '<a href="' + escapeHTML(url) + '" target="_blank" rel="noopener noreferrer">' + escapeHTML(button.label) + '</a>';
      }).join('') + '</footer>';
  }
