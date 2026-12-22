

  let allNewsData = [];
  let filteredNewsData = [];
  let currentNewsMode = 'news';
  let currentNewsCategory = 'all';
  let currentEditorialCategory = 'all';
  let currentNewsTag = 'all';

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
document.addEventListener('DOMContentLoaded', () => {
    if (window.lucide) lucide.createIcons();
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
          window.BlogbazaNewsPreview.open(target);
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

      const result = await window.BlogbazaDataLoader.getContent('noticias', 500);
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
    const editorialCategories = [...new Set(allNewsData
      .filter(item => String(item.sourcePlatform || item.platform || '').toLowerCase() !== 'rss')
      .map(item => String(item.categoria || item.category || '').trim()).filter(Boolean))]
      .sort((a,b) => a.localeCompare(b,'es',{sensitivity:'base'}));
    const editorialFilters = document.getElementById('newsEditorialCategoryFilters');
    if (editorialFilters) {
      if (currentEditorialCategory !== 'all' && !editorialCategories.some(value => value.toLocaleLowerCase() === currentEditorialCategory.toLocaleLowerCase())) currentEditorialCategory = 'all';
      editorialFilters.hidden = editorialCategories.length === 0;
      editorialFilters.innerHTML = editorialCategories.length ? ['all',...editorialCategories].map(value => {
        const active = value.toLocaleLowerCase() === currentEditorialCategory.toLocaleLowerCase();
        return '<button type="button" class="news-rss-category-button' + (active ? ' is-active' : '') + '" data-editorial-category="' + escapeHTML(value) + '" aria-pressed="' + active + '">' + escapeHTML(value === 'all' ? 'Todas las categorías' : value) + '</button>';
      }).join('') : '';
      editorialFilters.querySelectorAll('[data-editorial-category]').forEach(button => button.addEventListener('click', () => {
        currentEditorialCategory = button.dataset.editorialCategory || 'all';
        renderFilteredNews();
      }));
    }
    const newsTags = [...new Set(allNewsData.flatMap(item => Array.isArray(item.etiquetas) ? item.etiquetas : []).map(tag => String(tag || '').trim()).filter(Boolean))]
      .sort((a,b) => a.localeCompare(b,'es',{sensitivity:'base'}));
    const tagFilters = document.getElementById('newsTagFilters');
    if (tagFilters) {
      if (currentNewsTag !== 'all' && !newsTags.some(value => value.toLocaleLowerCase() === currentNewsTag.toLocaleLowerCase())) currentNewsTag = 'all';
      tagFilters.hidden = newsTags.length === 0;
      tagFilters.innerHTML = newsTags.length ? ['all',...newsTags].map(value => {
        const active = value.toLocaleLowerCase() === currentNewsTag.toLocaleLowerCase();
        return '<button type="button" class="news-rss-category-button' + (active ? ' is-active' : '') + '" data-news-tag="' + escapeHTML(value) + '" aria-pressed="' + active + '">' + escapeHTML(value === 'all' ? 'Todas las etiquetas' : value) + '</button>';
      }).join('') : '';
      tagFilters.querySelectorAll('[data-news-tag]').forEach(button => button.addEventListener('click', () => {
        currentNewsTag = button.dataset.newsTag || 'all';
        renderFilteredNews();
      }));
    }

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
      const isRssItem = String(item.sourcePlatform || item.platform || '').toLowerCase() === 'rss';
      const matchesEditorialCategory = currentEditorialCategory === 'all' || ( !isRssItem && category.toLocaleLowerCase() === currentEditorialCategory.toLocaleLowerCase());
      const itemTags = Array.isArray(item.etiquetas) ? item.etiquetas.map(tag => String(tag || '').toLocaleLowerCase()) : [];
      const matchesTag = currentNewsTag === 'all' || itemTags.includes(currentNewsTag.toLocaleLowerCase());
      const title = (item.titulo || item.title || '').toLowerCase();
      const excerpt = (item.subtitulo || item.contenido || item.description || item.content || '').toLowerCase();

      const matchesMode = (currentNewsMode === 'news') ? true : (category.includes('xbox') || title.includes('xbox') || excerpt.includes('xbox'));
      const matchesSearch = !query || title.includes(query) || excerpt.includes(query);

      return matchesMode && matchesCategory && matchesEditorialCategory && matchesTag && matchesSearch;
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
          window.BlogbazaNewsPreview.open(targetItem, displayedImageUrl);
        }
      });
    });
  }

  // PREVISUALIZACIÓN INTERIOR: AQUÍ SÍ SE CARGA TODO EL TEXTO EXTENSO
  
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
  
  function escapeHTML(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  