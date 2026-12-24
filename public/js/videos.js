    let allVideosData = [];
    let visibleVideoCount = 30;
    let youtubeContinuation = "";
    let youtubeHasMore = true;
    let youtubeLoading = false;
    let youtubePageCount = 0;
    const VIDEOS_PAGE_SIZE = 30;
    const youtubeSeenIds = new Set();

    // MAPA OFICIAL DE AVATARES REGISTRADOS (Fallback local)
    const DEFAULT_AVATAR = 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSR5QBZS-JdOQ6BiXC_usrCPWQ04zwUEPCHS0oxcqKHcg&s=10';
    const AVATAR_FRONTEND_MAP = {
      'el tio baza': DEFAULT_AVATAR,
      'el tío baza': DEFAULT_AVATAR,
      'baza': DEFAULT_AVATAR,
      'rxx8': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSKPhcbxJpIBqKRVJ7R_FNOHclLLV2s_eA4caJBzDpm2Q&s=10',
      'mannuee': 'https://yt3.googleusercontent.com/7LBoB1HAKUQRANtVR5btTczpra-1vNCbgeHnfl4b6PUviP4LWqxD9Ez6kLyL1GvoRSk0vB1Vdg=s160-c-k-c0x00ffffff-no-rj'
    };

    function resolveAuthorAvatar(authorName, avatarFromApi) {
      if (avatarFromApi && avatarFromApi.trim().startsWith('http')) return avatarFromApi.trim();
      const key = (authorName || '').toLowerCase().trim();
      return AVATAR_FRONTEND_MAP[key] || DEFAULT_AVATAR;
    }

    document.addEventListener('DOMContentLoaded', () => {
      if (window.lucide) lucide.createIcons();
      fetchVideos();

      const viewButtons = document.querySelectorAll('.view-mode-btn');
      const container = document.getElementById('videosGridContainer');
      viewButtons.forEach(btn => {
        btn.addEventListener('click', () => {
          viewButtons.forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          const mode = btn.getAttribute('data-view');
          container.className = '';
          if (mode === 'grid') container.classList.add('videos-layout-grid');
          else if (mode === 'compact') container.classList.add('videos-layout-compact');
          else if (mode === 'immersive') container.classList.add('videos-layout-immersive');
          renderVideosGrid();
        });
      });

      // Cargar la siguiente tanda únicamente cuando el visitante se acerca al final.
      window.addEventListener('scroll', handleVideosScroll, { passive: true });
      document.addEventListener('keydown', e => { if (e.key === 'Escape') closeVideoModal(); });
    });

    async function fetchVideos() {
      const container = document.getElementById('videosGridContainer');
      try {
        const result = await window.BlogbazaDataLoader.getContent('videos');
        const manualVideos = Array.isArray(result.items) ? result.items : [];
        mergeVideos(manualVideos);
        await fetchNextYoutubePage();
        renderVideosGrid();
      } catch (error) {
        console.error('Error al cargar videos desde Cloudflare:', error);
        if (container) {
          container.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 40px 20px;">
              <i data-lucide="alert-triangle" style="color: #ef4444; width: 48px; height: 48px; margin-bottom: 12px;"></i>
              <h3>No se pudieron recuperar los videos</h3>
              <p style="color: var(--text-secondary); margin-top: 6px;">Verifica la conexión con el servidor o inténtalo nuevamente.</p>
              <button class="btn-secondary" onclick="fetchVideos()" style="margin-top: 14px;">Reintentar</button>
            </div>
          `;
          if (window.lucide) lucide.createIcons();
        }
      }
    }

    function mergeVideos(videos) {
      const merged = new Map(allVideosData.map(video => [video.youtubeId || video.id, video]));
      for (const video of videos) {
        const id = video.youtubeId || video.id || extractYouTubeId(video.youtubeUrl || video.url || '');
        if (id) merged.set(id, { ...video, id, youtubeId: id });
      }
      allVideosData = Array.from(merged.values()).sort((a, b) => {
        const dateA = Date.parse(a.fecha || a.date || '') || 0;
        const dateB = Date.parse(b.fecha || b.date || '') || 0;
        return dateB - dateA;
      });
    }

    async function fetchNextYoutubePage() {
      if (youtubeLoading || !youtubeHasMore || youtubePageCount >= 100) return 0;
      youtubeLoading = true;
      try {
        const endpoint = window.BlogbazaDataLoader.apiBaseUrl + "/api/youtube/videos" +
          (youtubeContinuation ? "?continuation=" + encodeURIComponent(youtubeContinuation) : "");
        const response = await fetch(endpoint, { headers: { Accept: "application/json" } });
        if (!response.ok) throw new Error("No se pudo leer YouTube (HTTP " + response.status + ")");
        const payload = await response.json();
        if (!payload.success || !Array.isArray(payload.items)) throw new Error(payload.error || "Respuesta de YouTube no válida");

        const accepted = [];
        let reachedOlderHistory = false;
        for (const video of payload.items) {
          const published = String(video.fecha || video.date || "").toLowerCase();
          const years = published.match(/(\d+)\s+years? ago|(\d+)\s+años?\s+atrás|hace\s+(\d+)\s+años?/);
          const minimumVideoYear = 2023;
          const maximumVideoYear = new Date().getFullYear();
          const maximumRelativeAge = maximumVideoYear - minimumVideoYear;
          if (years && Number(years[1] || years[2] || years[3]) > maximumRelativeAge) {
            reachedOlderHistory = true;
            break;
          }
          const id = video.youtubeId || video.id;
          if (id && !youtubeSeenIds.has(id)) {
            youtubeSeenIds.add(id);
            accepted.push(video);
          }
        }
        mergeVideos(accepted);
        youtubeContinuation = reachedOlderHistory ? "" : (payload.continuation || "");
        youtubeHasMore = Boolean(youtubeContinuation) && !reachedOlderHistory;
        youtubePageCount++;
        return accepted.length;
      } catch (error) {
        console.warn('No se pudo cargar la siguiente página de YouTube.', error);
        youtubeHasMore = false;
        return 0;
      } finally {
        youtubeLoading = false;
      }
    }

    async function loadMoreVideos() {
      if (youtubeLoading) return;
      if (allVideosData.length > visibleVideoCount) {
        visibleVideoCount = Math.min(visibleVideoCount + VIDEOS_PAGE_SIZE, allVideosData.length);
        renderVideosGrid();
        return;
      }
      if (!youtubeHasMore) return;
      const added = await fetchNextYoutubePage();
      if (added > 0) {
        visibleVideoCount += VIDEOS_PAGE_SIZE;
        renderVideosGrid();
      } else if (!youtubeHasMore) {
        renderVideosGrid();
      }
    }

    function handleVideosScroll() {
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 500) {
        loadMoreVideos();
      }
    }

    function renderVideosGrid() {
      const container = document.getElementById('videosGridContainer');
      if (!container) return;
      const videos = allVideosData.slice(0, visibleVideoCount);
      if (!videos.length) {
        container.innerHTML = `
          <div style="grid-column: 1 / -1; text-align: center; padding: 40px 20px;">
            <i data-lucide="film" style="width: 48px; height: 48px; margin-bottom: 12px;"></i>
            <h3>Aún no hay videos disponibles</h3>
            <p style="color: var(--text-secondary);">Regresa más tarde para ver nuevo contenido en video.</p>
          </div>`;
        if (window.lucide) lucide.createIcons();
        return;
      }

      container.innerHTML = videos.map(video => {
        const title = video.titulo || video.title || 'Sin título';
        const author = video.autor || video.author || 'El Tío Baza';
        const rawAvatar = video.authorAvatar || video.avatar || video.avatarUrl || video.author_avatar;
        const avatar = resolveAuthorAvatar(author, rawAvatar);
        const date = video.fecha || video.date || 'Reciente';
        const duration = video.duracion || video.duration || '10:00';
        const youtubeUrl = video.youtubeUrl || video.url || video.videoUrl || '';
        const videoId = video.youtubeId || video.id || extractYouTubeId(youtubeUrl) || '';
        const thumbnail = video.thumbnail || (videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&q=80');
        return `
          <article class="video-card" data-video-url="${escapeHTML(youtubeUrl)}" data-video-id="${escapeHTML(videoId)}" role="button" tabindex="0">
            <div class="video-thumbnail-box">
              <img src="${escapeHTML(thumbnail)}" alt="${escapeHTML(title)}" class="video-thumbnail-img" loading="lazy" />
              <div class="video-play-overlay"><div class="video-play-icon-btn"><i data-lucide="play" style="width: 22px; height: 22px; fill: currentColor;"></i></div></div>
              <span class="video-duration-tag">${escapeHTML(duration)}</span>
            </div>
            <div class="video-card-body">
              <h3 class="video-card-title">${escapeHTML(title)}</h3>
              <div class="video-author-box">
                <img src="${escapeHTML(avatar)}" alt="${escapeHTML(author)}" class="video-author-avatar" onerror="this.onerror=null; this.src='${DEFAULT_AVATAR}';" />
                <div class="video-author-info"><span class="video-author-name">${escapeHTML(author)}</span><span class="video-meta-date">${escapeHTML(date)}</span></div>
              </div>
            </div>
          </article>`;
      }).join('') + (youtubeHasMore || allVideosData.length > visibleVideoCount ? `
        <div class="videos-load-more" style="grid-column:1/-1;text-align:center;padding:24px;color:var(--text-secondary);">
          ${youtubeLoading ? 'Cargando más videos...' : 'Desliza hacia abajo para ver más videos'}
        </div>` : '');

      container.querySelectorAll('.video-card[data-video-id]').forEach(card => {
        const open = () => openVideoModal(card.dataset.videoUrl || '', card.dataset.videoId || '');
        card.addEventListener('click', open);
        card.addEventListener('keydown', event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            open();
          }
        });
      });
      if (window.lucide) lucide.createIcons();
    }

    /**
     * Extrae el ID de un enlace de YouTube (soporta shorts, watch, embed y youtu.be)
     */
    function extractYouTubeId(url) {
      if (!url) return '';
      const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
      const match = url.match(regExp);
      return (match && match[2].length === 11) ? match[2] : url;
    }

    /**
     * Abre el modal e inyecta el iframe de YouTube con autoplay
     */
    function openVideoModal(url, rawId) {
      const modal = document.getElementById('videoModal');
      const iframe = document.getElementById('youtubeIframe');

      const candidateId = String(rawId || extractYouTubeId(url) || '').trim();
      const videoId = /^[A-Za-z0-9_-]{11}$/.test(candidateId) ? candidateId : '';

      if (!modal || !iframe || !videoId) return;

      iframe.src = `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0`;
      const appButton = document.getElementById('youtubeAppButton');
      if (appButton) appButton.href = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
      modal.classList.remove('hidden');
      document.body.style.overflow = 'hidden';
    }

    /**
     * Cierra el modal de reproductor y detiene el audio del video
     */
    function closeVideoModal() {
      const modal = document.getElementById('videoModal');
      const iframe = document.getElementById('youtubeIframe');

      if (modal) modal.classList.add('hidden');
      if (iframe) iframe.src = '';
      document.body.style.overflow = '';
    }

    function escapeHTML(str) {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }
  