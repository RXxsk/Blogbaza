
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
function openNewsByIndex(index) {
      const item = globalNoticiasList[index];
      if (!item) return;
      const displayedCard = document.querySelector('#homeNoticiasContainer .news-3d-card[onclick="openNewsByIndex(' + Number(index) + ')"] .news-3d-media img');
      const displayedImage = displayedCard ? (displayedCard.currentSrc || displayedCard.src || displayedCard.getAttribute('src') || '') : '';
      window.BlogbazaNewsPreview.open(item, displayedImage);
    }
    window.openNewsByIndex = openNewsByIndex;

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
              <p style="margin: 0; font-size: 0.83rem; color: var(--text-secondary); line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">${escapeHTML(String(subtitle).replace(/<[^>]*>?/gm, ''))}</p>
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
          const resNoticias = await window.BlogbazaDataLoader.getContent('noticias', 500);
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
                } else { window.BlogbazaNewsPreview.open(item, cover); }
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
      window.BlogbazaNewsPreview.open(postForNewsPreview, image);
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
      const safeId = escapeHTML(id);
      return `<div class="${cls}" data-interaction-id="${safeId}">
        <button type="button" class="repo-interaction-btn repo-heart-btn ${state.hearted?'is-active':''}" data-repo-action="heart" data-repo-id="${safeId}" aria-pressed="${Boolean(state.hearted)}" aria-label="${state.hearted?'Quitar Me gusta':'Me gusta'}" ${id?'':'disabled'}><i data-lucide="heart" aria-hidden="true"></i><span>${Number(state.hearts)||0}</span></button>
        <button type="button" class="repo-interaction-btn repo-vote-btn ${state.voted?'is-active':''}" data-repo-action="vote" data-repo-id="${safeId}" aria-pressed="${Boolean(state.voted)}" aria-label="${state.voted?'Ya votaste por este repositorio':'Votar por este repositorio'}" ${!id||state.voted?'disabled':''}><i data-lucide="thumbs-up" aria-hidden="true"></i><span>${state.voted?'Votaste':'Votar'}</span><b>${Number(state.votes)||0}</b></button>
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

    function safeRepoHttpUrl(value) {
      try {
        const parsed = new URL(String(value || '').trim(), window.location.origin);
        return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : '';
      } catch { return ''; }
    }

    // Conserva formato editorial básico y elimina atributos/handlers suministrados por terceros.
    function sanitizeRepoDescription(value) {
      const source = new DOMParser().parseFromString(String(value || ''), 'text/html');
      const allowed = new Set(['P','BR','STRONG','B','EM','I','U','S','UL','OL','LI','BLOCKQUOTE','H2','H3','H4','A','CODE']);
      const cleanNode = node => {
        if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.nodeValue || '');
        if (node.nodeType !== Node.ELEMENT_NODE) return document.createDocumentFragment();
        const tag = node.tagName;
        if (!allowed.has(tag)) {
          const fragment = document.createDocumentFragment();
          Array.from(node.childNodes).forEach(child => fragment.appendChild(cleanNode(child)));
          return fragment;
        }
        const clean = document.createElement(tag.toLowerCase());
        if (tag === 'A') {
          const href = safeRepoHttpUrl(node.getAttribute('href'));
          if (!href) {
            const fragment = document.createDocumentFragment();
            Array.from(node.childNodes).forEach(child => fragment.appendChild(cleanNode(child)));
            return fragment;
          }
          clean.setAttribute('href', href);
          clean.setAttribute('target', '_blank');
          clean.setAttribute('rel', 'noopener noreferrer');
        }
        Array.from(node.childNodes).forEach(child => clean.appendChild(cleanNode(child)));
        return clean;
      };
      const output = document.createElement('div');
      Array.from(source.body.childNodes).forEach(node => output.appendChild(cleanNode(node)));
      return output.innerHTML;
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
        const banner = safeRepoHttpUrl(item.imageUrl || item.bannerUrl || item.coverUrl || '');
        const logo = safeRepoHttpUrl(item.logoUrl || item.avatar || '');
        const author = item.by || item.By || item.autor || item.author || 'El Tio Baza';
        const authorLabel = item.by || item.By ? 'By' : 'Creador / Autor';
        const rawWebUrlTrim = safeRepoHttpUrl(item.webUrl || item.website || '');
        const hasWeb = Boolean(rawWebUrlTrim);
        const rawDownloadUrl = safeRepoHttpUrl(item.downloadUrl || '');
        const hasDownload = Boolean(rawDownloadUrl);
        const releaseNotesUrl = safeRepoHttpUrl(item.releaseNotesUrl || '');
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
                <span class="repo-meta-label">${escapeHTML(label)}</span>
                <span class="repo-meta-value">${type === 'developer' ? '<span class="repo-developer-chip">DEVELOPER</span> ' : ''}${type === 'chip' ? '<span class="repo-compat-chip">' + escapeHTML(value) + '</span>' : escapeHTML(value)}</span>
              </div>`).join('')}
          </section>` : '';

        const downloads = Array.isArray(item.downloads)
          ? item.downloads.map(entry => ({ ...entry, safeUrl: safeRepoHttpUrl(entry?.url) })).filter(entry => entry.safeUrl)
          : [];
        const downloadUrl = downloads.length === 1 ? downloads[0].safeUrl : rawDownloadUrl;
        const downloadAction = downloads.length > 1
          ? `<details class="repo-download-menu repo-modal-download-primary"><summary class="repo-action-btn btn-download"><i data-lucide="download" aria-hidden="true"></i><span>Descargar</span><i data-lucide="chevron-down" aria-hidden="true"></i></summary><div class="repo-download-options">${downloads.map((entry,index) => { const label = entry.label || entry.name || entry.filename || 'Descarga ' + (index + 1); return `<a href="${escapeHTML(entry.safeUrl)}" target="_blank" rel="noopener noreferrer" class="repo-download-option">${escapeHTML(label)}</a>`; }).join('')}</div></details>`
          : (downloadUrl && downloadUrl !== '#' && downloadUrl !== 'undefined'
            ? `<a href="${downloadUrl}" class="repo-action-btn btn-download repo-modal-download-primary" target="_blank" rel="noopener"><i data-lucide="download" aria-hidden="true"></i><span>Descargar</span></a>`
            : '');
        const descriptionText = sanitizeRepoDescription(extendedDesc);
        const hasLongDescription = String(extendedDesc).length > 220;
        const descriptionHtml = `
          <section class="repo-modal-description" id="repoModalDescription">
            <div class="repo-description-copy ${hasLongDescription ? 'is-collapsed' : ''}" id="repoDescriptionCopy">${descriptionText}</div>
            ${hasLongDescription ? '<button type="button" class="repo-read-more" id="repoReadMore" aria-expanded="false" aria-controls="repoDescriptionCopy">Leer más</button>' : ''}
          </section>`;

        modalBody.innerHTML = `
          <div class="repo-modal-hero">
            ${banner
              ? `<img src="${escapeHTML(banner)}" alt="Portada de ${escapeHTML(title)}" class="repo-modal-banner" loading="eager" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'repo-modal-image-placeholder',textContent:'Imagen no disponible','aria-label':'Imagen no disponible'}))">`
              : '<div class="repo-modal-image-placeholder" role="img" aria-label="Sin imagen de portada"></div>'}
            <div class="repo-modal-hero-shade"></div>
          </div>
          <header class="repo-modal-heading">
            <div class="repo-modal-identity">
              ${logo ? `<img src="${escapeHTML(logo)}" alt="Logo de ${escapeHTML(title)}" class="repo-modal-logo" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'repo-modal-logo-placeholder','aria-label':'Logo no disponible'}))">` : '<span class="repo-modal-logo-placeholder" aria-hidden="true"></span>'}
              <div class="repo-modal-title-wrap">
                <h2 class="repo-modal-title">${escapeHTML(title)}</h2>
                <p class="repo-modal-author">${escapeHTML(authorLabel)}: <strong>${escapeHTML(author)}</strong></p>
                ${version ? `<span class="repo-modal-version">${escapeHTML(version)}</span>` : ''}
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
              ${releaseNotesUrl ? `<a href="${escapeHTML(releaseNotesUrl)}" class="repo-action-btn btn-official" target="_blank" rel="noopener"><i data-lucide="file-text" aria-hidden="true"></i><span>Notas de versión</span></a>` : ''}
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

window.BlogbazaShareHomePost = sharePostFromHome;
