  document.addEventListener('DOMContentLoaded', async () => {
    if (window.lucide) lucide.createIcons();

    const container = document.getElementById('reposContainer');
    const searchInput = document.getElementById('searchInput');
    const filterBar = document.getElementById('filterBar');
    const viewStyleBtns = document.querySelectorAll('.view-style-btn');
    const clearBtn = document.getElementById('clearSearchBtn');
    const modal = document.getElementById('repoModal');
    const closeModalBtn = document.getElementById('closeRepoModal');
    const modalBody = document.getElementById('modalBodyContent');

    let allRepos = [];
    let currentFilter = 'all';
    let currentRepoTag = 'all';
    let currentViewStyle = 'apps'; // 'apps' o 'compact'
    let repoInteractions = Object.create(null);
    let adminRepoCategories = [];
    let adminRepoCategoriesLoaded = false;

    // Escapa texto dinámico antes de insertarlo en el HTML de los filtros.
    function escapeHTML(value) {
      return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      })[character]);
    }

    function safeRepoUrl(value, allowMailto = false) {
      const candidate = String(value ?? '').trim();
      if (!candidate || candidate === '#' || candidate.toLowerCase() === 'undefined' || candidate.startsWith('//')) return '';
      try {
        const parsed = new URL(candidate, window.location.origin);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || (allowMailto && parsed.protocol === 'mailto:')) return parsed.href;
      } catch (error) {}
      return '';
    }

    function sanitizeRepoHtml(value) {
      const parsed = new DOMParser().parseFromString(String(value ?? '').replace(/\n/g, '<br>'), 'text/html');
      const allowed = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'H2', 'H3', 'H4', 'A', 'IMG', 'CODE', 'PRE', 'HR', 'SPAN', 'DIV']);
      const blocked = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'VIDEO', 'AUDIO', 'SOURCE', 'LINK', 'META', 'BASE']);
      const clean = node => [...node.childNodes].forEach(child => {
        if (child.nodeType !== Node.ELEMENT_NODE) return;
        const tag = child.tagName;
        if (blocked.has(tag)) { child.remove(); return; }
        clean(child);
        if (!allowed.has(tag)) { child.replaceWith(...child.childNodes); return; }
        [...child.attributes].forEach(attribute => {
          const name = attribute.name.toLowerCase();
          const permitted = tag === 'A' && ['href', 'title', 'target'].includes(name);
          const imagePermitted = tag === 'IMG' && ['src', 'alt', 'title', 'width', 'height'].includes(name);
          if (!permitted && !imagePermitted) child.removeAttribute(attribute.name);
        });
        if (tag === 'A') {
          const href = safeRepoUrl(child.getAttribute('href'), true);
          if (href) child.setAttribute('href', href); else child.removeAttribute('href');
          if (child.getAttribute('target') === '_blank') child.setAttribute('rel', 'noopener noreferrer');
          else child.removeAttribute('target');
        }
        if (tag === 'IMG') {
          const src = safeRepoUrl(child.getAttribute('src'));
          if (src) child.setAttribute('src', src); else child.remove();
        }
      });
      clean(parsed.body);
      return parsed.body.innerHTML;
    }

    const discordNotice = document.getElementById('repoDiscordNotice');
    const discordNoticeLogin = document.getElementById('repoDiscordNoticeLogin');
    const discordNoticeDismiss = document.getElementById('repoDiscordNoticeDismiss');

    function closeDiscordNotice() {
      if (!discordNotice) return;
      discordNotice.classList.remove('is-open', 'is-intro');
      if (discordNoticeIntroTimer) { clearTimeout(discordNoticeIntroTimer); discordNoticeIntroTimer = null; }
      discordNotice.setAttribute('aria-hidden', 'true');
    }
    let discordNoticeIntroTimer = null;
    function openDiscordNotice() {
      if (!discordNotice) return;
      if (discordNoticeIntroTimer) clearTimeout(discordNoticeIntroTimer);
      discordNotice.classList.add('is-open', 'is-intro');
      discordNotice.setAttribute('aria-hidden', 'false');
      discordNoticeIntroTimer = setTimeout(() => {
        discordNotice.classList.remove('is-intro');
        discordNoticeIntroTimer = null;
        if (discordNoticeDismiss) discordNoticeDismiss.focus();
      }, 720);
    }
    // Expone el aviso al manejador global del botón del previsualizador.
    window.openRepoDiscordNotice = openDiscordNotice;
    if (discordNoticeLogin) discordNoticeLogin.addEventListener('click', function () {
      try {
        window.localStorage.setItem('bbDiscordAchievementPending', String(Date.now()));
      } catch (storageError) {}
      window.location.href = '/api/auth/discord/start';
    });
    if (discordNoticeDismiss) discordNoticeDismiss.addEventListener('click', closeDiscordNotice);
    if (discordNotice) {
      discordNotice.addEventListener('click', function (event) {
        if (event.target === discordNotice) closeDiscordNotice();
      });
    }
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && discordNotice && discordNotice.classList.contains('is-open')) closeDiscordNotice();
    });

    function getRepoInteractionId(item) {
      return String(item?._id || item?.id || item?.appId || '').trim();
    }

    function renderRepoInteractionActions(item, modalMode = false) {
      const id = escapeHTML(getRepoInteractionId(item));
      const state = repoInteractions[getRepoInteractionId(item)] || { hearts: 0, votes: 0, hearted: false, voted: false };
      const cls = modalMode ? 'repo-interaction-actions is-modal' : 'repo-interaction-actions';
      return `<div class="${cls}" data-interaction-id="${id}">
        <button type="button" class="repo-interaction-btn repo-heart-btn ${state.hearted ? 'is-active' : ''}" data-repo-action="heart" data-repo-id="${id}" aria-pressed="${Boolean(state.hearted)}" aria-label="${state.hearted ? 'Quitar Me gusta' : 'Me gusta'}" ${id ? '' : 'disabled'}>
          <i data-lucide="heart" aria-hidden="true"></i><span>${Number(state.hearts) || 0}</span>
        </button>
        <button type="button" class="repo-interaction-btn repo-vote-btn ${state.voted ? 'is-active' : ''}" data-repo-action="vote" data-repo-id="${id}" aria-pressed="${Boolean(state.voted)}" aria-label="${state.voted ? 'Ya votaste por este repositorio' : 'Votar por este repositorio'}" ${!id || state.voted ? 'disabled' : ''}>
          <i data-lucide="thumbs-up" aria-hidden="true"></i><span>${state.voted ? 'Votaste' : 'Votar'}</span><b>${Number(state.votes) || 0}</b>
        </button>
      </div>`;
    }

    async function loadRepoInteractions() {
      const ids = [...new Set(allRepos.map(getRepoInteractionId).filter(Boolean))];
      for (let offset = 0; offset < ids.length; offset += 80) {
        const batch = ids.slice(offset, offset + 80);
        try {
          const response = await fetch('/api/repos/interactions?ids=' + encodeURIComponent(batch.join(',')), {
            credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' }
          });
          if (!response.ok) continue;
          const payload = await response.json();
          if (payload.success && payload.interactions) Object.assign(repoInteractions, payload.interactions);
        } catch (error) {
          console.warn('No se pudieron cargar las interacciones de repositorios:', error);
        }
      }
      updateCounters();
      renderRepos();
    }

    function bindRepoInteractionButtons(root) {
      if (!root) return;
      root.querySelectorAll('[data-repo-action]').forEach(button => {
        if (button.dataset.interactionBound === 'true') return;
        button.dataset.interactionBound = 'true';
        button.addEventListener('click', async event => {
          event.preventDefault();
          event.stopPropagation();
          const repoId = button.dataset.repoId;
          const action = button.dataset.repoAction;
          if (!repoId || button.disabled) return;
          button.disabled = true;
          button.classList.remove('is-confirmed');
          button.classList.add('is-loading');
          try {
            const response = await fetch('/api/repos/interactions/' + action, {
              method: 'POST', credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
              body: JSON.stringify({ repoId })
            });
            const payload = await response.json().catch(() => ({}));
            if (response.status === 401 || payload.code === 'AUTH_REQUIRED') {
              openDiscordNotice();
              return;
            }
            if (!response.ok) {
              if (payload.code === 'ALREADY_VOTED') {
                repoInteractions[repoId] = { ...(repoInteractions[repoId] || {}), voted: true };
                alert(payload.error || 'Ya has votado por este repositorio.');
              } else {
                alert(payload.error || 'No se pudo guardar tu interacción.');
              }
            } else if (action === 'heart') {
              repoInteractions[repoId] = { ...(repoInteractions[repoId] || {}), hearts: payload.hearts, hearted: payload.hearted };
            } else {
              repoInteractions[repoId] = { ...(repoInteractions[repoId] || {}), votes: payload.votes, voted: true };
            }
            button.classList.remove('is-loading');
            button.classList.add('is-confirmed');
            updateCounters();
            renderRepos();
            if (modal.classList.contains('active') && window.currentActiveRepo &&
                getRepoInteractionId(window.currentActiveRepo) === repoId) openModal(window.currentActiveRepo);
          } catch (error) {
            console.error('Error al guardar interacción:', error);
            alert('No se pudo conectar con el servidor. Inténtalo de nuevo.');
          } finally {
            button.classList.remove('is-loading');
            button.disabled = false;
          }
        });
      });
    }


    // 1. CARGAR DATOS DESDE LA API DE RENDER O RESPALDO DE GITHUB
    async function fetchRepos() {
      try {
        const result = await window.BlogbazaDataLoader.getContent('repos');
        allRepos = result.items;

        // Sincroniza los filtros estáticos con las categorías activas del panel Admin.
        // Si el endpoint no está disponible, se conservan los filtros para no ocultar contenido.
        try {
          const taxonomyResponse = await fetch('https://blogbaza-api.rxxsk8.workers.dev/api/taxonomy?section=repos&kind=category', {
            headers: { Accept: 'application/json' },
            cache: 'no-store'
          });
          if (taxonomyResponse.ok) {
            const taxonomyPayload = await taxonomyResponse.json();
            if (taxonomyPayload.success && Array.isArray(taxonomyPayload.items)) {
              adminRepoCategories = taxonomyPayload.items;
              adminRepoCategoriesLoaded = true;
            }
          }
        } catch (taxonomyError) {
          console.warn('No se pudo sincronizar el catálogo de categorías de Repos:', taxonomyError);
        }

        // Catálogo oficial dinámico: únicamente desde Cloudflare.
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
          if (livePayload.success && Array.isArray(livePayload.items)) emulatorItems = livePayload.items;
          const apiCategoryLabels = {
            apps:'Apps', emulators:'Emulators', emuladores:'Emulators',
            'experimental-apps':'Experimental Apps', frontends:'Frontends',
            'gzdoom-mods':'GZDoom Mods', 'media-apps':'Media Apps',
            ports:'Ports', utilities:'Utilities'
          };
          const normalizeApiCategory = value => {
            const slug=String(value||'').trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
            const aliases={app:'apps',application:'apps',emulator:'emuladores',experimental:'experimental-apps','experimental-app':'experimental-apps',frontend:'frontends','gzdoom-mod':'gzdoom-mods','media-app':'media-apps',port:'ports',utility:'utilities'};
            return aliases[slug] || slug;
          };
          allRepos = allRepos.concat(emulatorItems.map(item => {
            const rawCategory = item.categorySlug || item.categoria || item.category || 'emuladores';
            const categorySlug = normalizeApiCategory(rawCategory);
            const categoryKey = categorySlug === 'emulators' ? 'emuladores' : categorySlug;
            return {
              ...item,
              categoria: categoryKey,
              category: categoryKey,
              categorySlug,
              categoryLabel: item.categoryLabel || apiCategoryLabels[categorySlug] || String(rawCategory),
              tipo: item.tipo || (categorySlug === 'emuladores' || categorySlug === 'emulators' ? 'emulador' : categorySlug)
            };
          }));
        } catch (emulatorError) {
          console.warn('No se pudo cargar el catálogo dinámico de emuladores:', emulatorError);
        }

        renderCategoryFilters();
        renderRepos();
        updateCounters();
        const interactionsReady = loadRepoInteractions();

        // Reutiliza el modal original al abrir un repositorio desde Inicio.
        const urlParams = new URLSearchParams(window.location.search);
        const repoIdFromUrl = urlParams.get('id');
        const previewTitleFromUrl = urlParams.get('previewTitle');
        const isRepoPreviewEmbed = urlParams.get('previewEmbed') === '1';
        if (repoIdFromUrl || previewTitleFromUrl) {
          const targetRepo = allRepos.find(r =>
            (repoIdFromUrl && String(r._id || r.id || r.appId) === String(repoIdFromUrl)) ||
            (previewTitleFromUrl && String(r.titulo || r.title || '').trim().toLocaleLowerCase() === previewTitleFromUrl.trim().toLocaleLowerCase())
          );
          if (targetRepo) {
            // La URL compartida puede abrir el modal antes de que termine la consulta
            // de corazones y votos. Espera la carga para pintar los contadores reales.
            await interactionsReady;
            openModal(targetRepo);
          }
        }

      } catch (error) {
        console.error('Error al cargar repositorios desde el servidor:', error);
        container.innerHTML = `<p style="grid-column: 1/-1; text-align: center; color: var(--text-muted);">Error al cargar los repositorios desde el servidor.</p>`;
      }
    }

    // 2. RENDERIZAR TARJETAS EN PANTALLA SEGÚN EL ESTILO DE VISTA ACTIVO
    function renderRepos() {
      const query = searchInput.value.toLowerCase().trim();
      
      container.className = currentViewStyle === 'compact' ? 'repos-grid-compact' : 'repos-grid-apps';

      const filtered = allRepos.filter(item => {
        const rawCategory = String(item.categorySlug || item.categoria || item.category || 'xbox').toLowerCase();
        // Unifica alias históricos y el slug oficial para que el filtro coincida en todos los registros.
        const categoryAliases = { emuladores: 'emulators', emulator: 'emulators' };
        const category = categoryAliases[rawCategory] || rawCategory;
        const title = (item.titulo || item.title || '').toLowerCase();
        const excerpt = (item.descripcion || item.excerpt || '').toLowerCase();

        const matchesCategory = (currentFilter === 'all' || currentFilter === 'popular' || category === currentFilter);
        const tags = Array.isArray(item.etiquetas) ? item.etiquetas.map(tag => String(tag || '').toLocaleLowerCase()) : [];
        const matchesTag = currentRepoTag === 'all' || tags.includes(currentRepoTag.toLocaleLowerCase());
        const matchesQuery = (title.includes(query) || excerpt.includes(query));
        return matchesCategory && matchesTag && matchesQuery;
      }).filter(item => currentFilter !== 'popular' || (
        (repoInteractions[getRepoInteractionId(item)]?.hearts || 0) +
        (2 * (repoInteractions[getRepoInteractionId(item)]?.votes || 0))
      ) > 0).sort((a, b) => {
        if (currentFilter !== 'popular') return 0;
        const aState = repoInteractions[getRepoInteractionId(a)] || {};
        const bState = repoInteractions[getRepoInteractionId(b)] || {};
        const aScore = (aState.hearts || 0) + (2 * (aState.votes || 0));
        const bScore = (bState.hearts || 0) + (2 * (bState.votes || 0));
        return bScore - aScore || (bState.votes || 0) - (aState.votes || 0) || (bState.hearts || 0) - (aState.hearts || 0);
      });

      if (filtered.length === 0) {
        container.innerHTML = `<p style="grid-column: 1/-1; text-align: center; color: var(--text-muted); padding: 40px 0;">No se encontraron repositorios disponibles.</p>`;
        document.getElementById('resultsCount').textContent = `Se encontraron 0 herramientas`;
        clearBtn.classList.toggle('hidden', query === '');
        return;
      }

      container.innerHTML = filtered.map((item, index) => {
        const cat = escapeHTML(item.categoryLabel || item.categoria || item.category || 'XBOX');
        const version = item.version ? escapeHTML('v' + item.version) : '';
        const title = escapeHTML(item.titulo || item.title || 'Sin título');
        const desc = escapeHTML(item.descripcion || item.excerpt || '');
        const sizeOrBadge = escapeHTML(item.size || item.badge || 'Open Source');
        const rawDownloadUrl = safeRepoUrl(item.downloadUrl);
        const compactDownloads = Array.isArray(item.downloads)
          ? item.downloads.filter(entry => typeof entry?.url === 'string' && safeRepoUrl(entry.url))
          : [];
        const compactDownloadUrl = compactDownloads.length === 1 ? safeRepoUrl(compactDownloads[0].url) : rawDownloadUrl;
        const hasDownload = compactDownloads.length > 1 || Boolean(compactDownloadUrl);
        const rawWebUrlTrim = safeRepoUrl(item.webUrl || item.website || '');
        const hasWeb = Boolean(rawWebUrlTrim);
        const logoUrl = safeRepoUrl(item.imageUrl || item.logoUrl || item.avatar || '');

        if (currentViewStyle === 'compact') {
          return `
            <article class="post-card clickable-card" data-index="${index}" data-category="${cat}">
              <div>
                ${logoUrl ? `<img src="${logoUrl}" alt="Logo" style="width: 32px; height: 32px; object-fit: cover; border-radius: 8px; flex-shrink: 0; border: 1px solid var(--border-color, #333);">` : ''}
                <div>
                  <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 2px;">
                    <span class="post-category" style="font-size: 0.68rem; padding: 2px 6px;">${cat.toUpperCase()}</span>
                    ${version ? `<span class="post-date" style="font-size: 0.7rem;">${version}</span>` : ''}
                  </div>
                  <h3 class="post-title">${title}</h3>
                </div>
              </div>
              <div class="post-footer repo-compact-footer" onclick="event.stopPropagation()">
                ${renderRepoInteractionActions(item)}
                <div class="repo-compact-actions">
                  ${hasWeb ? `<a href="${rawWebUrlTrim}" class="repo-action-btn btn-official" target="_blank" rel="noopener" title="Sitio Oficial"><i data-lucide="external-link" aria-hidden="true"></i><span>Sitio</span></a>` : ''}
                  ${hasDownload ? (compactDownloads.length > 1
                    ? `<details class="repo-download-menu repo-compact-download-menu"><summary class="repo-action-btn btn-download"><span>Descargar</span><i data-lucide="download" aria-hidden="true"></i><i data-lucide="chevron-down" aria-hidden="true"></i></summary><div class="repo-download-options">${compactDownloads.map((entry,index) => { const label = entry.label || entry.name || entry.filename || 'Descarga ' + (index + 1); return `<a href="${safeRepoUrl(entry.url)}" target="_blank" rel="noopener" class="repo-download-option">${escapeHTML(label)}</a>`; }).join('')}</div></details>`
                    : `<a href="${compactDownloadUrl}" class="repo-action-btn btn-download" target="_blank" rel="noopener"><span>Descargar</span><i data-lucide="download" aria-hidden="true"></i></a>`) : ''}
                </div>
              </div>
            </article>
          `;
        } else {
          return `
            <article class="post-card clickable-card" data-index="${index}" data-category="${cat}">
              <div>
                <div class="post-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                  <div style="display: flex; align-items: center; gap: 10px;">
                    ${logoUrl ? `<img src="${logoUrl}" alt="Logo" style="width: 28px; height: 28px; object-fit: cover; border-radius: 6px; border: 1px solid var(--border-color, #333);">` : ''}
                    <span class="post-category">${cat.toUpperCase()}</span>
                  </div>
                  ${version ? `<span class="post-date">${version}</span>` : ''}
                </div>
                <h3 class="post-title" style="margin-bottom: 8px; font-size: 1.1rem;">${title}</h3>
                <p class="post-excerpt" style="font-size: 0.9rem; line-height: 1.5; color: var(--text-secondary);">${desc}</p>
              </div>
              <div class="post-footer" onclick="event.stopPropagation()">
                ${renderRepoInteractionActions(item)}
                <span class="read-time" style="font-size: 0.8rem; color: var(--text-muted);"><i data-lucide="hard-drive" style="width: 14px; height: 14px; vertical-align: middle;"></i> ${sizeOrBadge}</span>
                <div style="display: flex; gap: 8px; align-items: center;">
                  ${hasWeb ? `<a href="${rawWebUrlTrim}" class="repo-action-btn btn-official" target="_blank" rel="noopener" title="Sitio Oficial"><i data-lucide="external-link" style="width: 14px; height: 14px;"></i> Sitio</a>` : ''}
                  ${hasDownload ? `<a href="${rawDownloadUrl}" class="repo-action-btn btn-download" target="_blank" rel="noopener">Descargar <i data-lucide="download" style="width: 14px; height: 14px;"></i></a>` : ''}
                </div>
              </div>
            </article>
          `;
        }
      }).join('');

      if (window.lucide) lucide.createIcons();
      bindRepoInteractionButtons(container);
      clearBtn.classList.toggle('hidden', query === '');
      document.getElementById('resultsCount').textContent = `Se encontraron ${filtered.length} herramientas`;

      document.querySelectorAll('.clickable-card').forEach(card => {
        card.addEventListener('click', () => {
          const idx = card.getAttribute('data-index');
          const data = filtered[idx];
          openModal(data);
        });
      });
    }

    // 3. ABRIR VENTANA MODAL CON INFORMACIÓN EXTENDIDA
    let repoModalReturnFocus = null;
    let repoModalScrollY = 0;
    let repoModalDescriptionExpanded = false;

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

        const title = escapeHTML(item.titulo || item.title || 'Sin título');
        const desc = item.descripcion || item.excerpt || 'Sin descripción detallada.';
        const extendedDesc = item.extendedDesc || item.content || desc;
        const banner = safeRepoUrl(item.imageUrl || item.bannerUrl || item.coverUrl || '');
        const logo = safeRepoUrl(item.logoUrl || item.avatar || '');
        const author = escapeHTML(item.by || item.By || item.autor || item.author || 'El Tio Baza');
        const authorLabel = item.by || item.By ? 'By' : 'Creador / Autor';
        const rawWebUrlTrim = safeRepoUrl(item.webUrl || item.website || '');
        const hasWeb = Boolean(rawWebUrlTrim);
        const rawDownloadUrl = safeRepoUrl(item.downloadUrl || '');
        const hasDownload = Boolean(rawDownloadUrl);
        const version = item.version ? escapeHTML('v' + item.version) : '';
        const toText = value => Array.isArray(value) ? value.join(' · ') : (value || '');
        const metadata = item.source === 'Emulation Revival' ? [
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
            ${metadata.map(([label,value,type]) => {
              const safeValue = escapeHTML(toText(value));
              const valueHtml = type === 'developer' ? '<span class="repo-developer-chip">DEVELOPER</span> ' + safeValue
                : type === 'chip' ? '<span class="repo-compat-chip">' + safeValue + '</span>' : safeValue;
              return `<div class="repo-meta-item"><span class="repo-meta-label">${escapeHTML(label)}</span><span class="repo-meta-value">${valueHtml}</span></div>`;
            }).join('')}
          </section>` : '';

        const downloads = Array.isArray(item.downloads)
          ? item.downloads.filter(entry => typeof entry?.url === 'string' && safeRepoUrl(entry.url))
          : [];
        const downloadUrl = downloads.length === 1 ? downloads[0].url.trim() : rawDownloadUrl;
        const downloadAction = downloads.length > 1
          ? `<details class="repo-download-menu repo-modal-download-primary"><summary class="repo-action-btn btn-download"><i data-lucide="download" aria-hidden="true"></i><span>Descargar</span><i data-lucide="chevron-down" aria-hidden="true"></i></summary><div class="repo-download-options">${downloads.map((entry,index) => { const label = entry.label || entry.name || entry.filename || 'Descarga ' + (index + 1); return `<a href="${safeRepoUrl(entry.url)}" target="_blank" rel="noopener" class="repo-download-option">${escapeHTML(label)}</a>`; }).join('')}</div></details>`
          : (downloadUrl && downloadUrl !== '#' && downloadUrl !== 'undefined'
            ? `<a href="${downloadUrl}" class="repo-action-btn btn-download repo-modal-download-primary" target="_blank" rel="noopener"><i data-lucide="download" aria-hidden="true"></i><span>Descargar</span></a>`
            : '');
        const descriptionText = sanitizeRepoHtml(extendedDesc);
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
            <button type="button" class="repo-modal-share" onclick="shareActiveRepoModal()" aria-label="Compartir repositorio" title="Compartir repositorio"><i data-lucide="share-2" aria-hidden="true"></i><span>Compartir</span></button>
            <button type="button" class="repo-modal-share repo-modal-report" onclick="reportActiveRepoModal()" aria-label="Reportar repositorio" title="Reportar repositorio"><i data-lucide="flag" aria-hidden="true"></i><span>Reportar</span></button>
          </header>
          ${renderRepoInteractionActions(item, true)}
          ${descriptionHtml}
          ${metadataHtml}
          <footer class="repo-modal-actions">
            ${downloadAction}
            <div class="repo-modal-secondary-actions">
              ${safeRepoUrl(item.releaseNotesUrl) ? `<a href="${safeRepoUrl(item.releaseNotesUrl)}" class="repo-action-btn btn-official" target="_blank" rel="noopener"><i data-lucide="file-text" aria-hidden="true"></i><span>Notas de versión</span></a>` : ''}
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
        if (new URLSearchParams(window.location.search).get('previewEmbed') === '1' && window.parent !== window) {
          window.parent.postMessage({ type: 'blogbaza:repo-preview-ready' }, window.location.origin);
        }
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
      if (new URLSearchParams(window.location.search).get('previewEmbed') === '1' && window.parent !== window) {
        window.parent.postMessage({ type: 'blogbaza:repo-preview-close' }, window.location.origin);
      }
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

    closeModalBtn.addEventListener('click', closeModal);
    // Gesto táctil limitado al tirador; el desplazamiento del contenido queda intacto.
    const repoModalDragHandle = document.getElementById('repoModalDragHandle');
    const repoModalContent = modal.querySelector('.repo-modal-content');
    let repoModalDragPointerId = null, repoModalDragStartY = 0, repoModalDragLastY = 0, repoModalDragLastTime = 0, repoModalDragVelocity = 0;
    if (repoModalDragHandle && repoModalContent) {
      repoModalDragHandle.addEventListener('pointerdown', event => {
        if (event.pointerType !== 'touch' || !modal.classList.contains('active')) return;
        repoModalDragPointerId = event.pointerId; repoModalDragStartY = event.clientY; repoModalDragLastY = event.clientY;
        repoModalDragLastTime = performance.now(); repoModalDragVelocity = 0;
        repoModalContent.classList.add('is-dragging'); repoModalDragHandle.setPointerCapture(event.pointerId); event.preventDefault();
      });
      repoModalDragHandle.addEventListener('pointermove', event => {
        if (event.pointerId !== repoModalDragPointerId) return;
        const deltaY = Math.max(0, event.clientY - repoModalDragStartY), now = performance.now();
        repoModalDragVelocity = (event.clientY - repoModalDragLastY) / Math.max(1, now - repoModalDragLastTime);
        repoModalDragLastY = event.clientY; repoModalDragLastTime = now;
        repoModalContent.style.setProperty('--repo-drag-y', deltaY + 'px'); event.preventDefault();
      });
      const finishRepoModalDrag = event => {
        if (event.pointerId !== repoModalDragPointerId) return;
        const deltaY = Math.max(0, event.clientY - repoModalDragStartY);
        const shouldClose = deltaY > 110 || (deltaY > 55 && repoModalDragVelocity > .65);
        repoModalDragPointerId = null; repoModalContent.classList.remove('is-dragging'); repoModalContent.style.removeProperty('--repo-drag-y');
        if (shouldClose) closeModal();
      };
      repoModalDragHandle.addEventListener('pointerup', finishRepoModalDrag);
      repoModalDragHandle.addEventListener('pointercancel', finishRepoModalDrag);
      repoModalDragHandle.addEventListener('lostpointercapture', event => {
        if (event.pointerId !== repoModalDragPointerId) return;
        repoModalDragPointerId = null; repoModalContent.classList.remove('is-dragging'); repoModalContent.style.removeProperty('--repo-drag-y');
      });
    }

    modal.addEventListener('click', (event) => {
      if (event.target === modal) closeModal();
    });

    // Genera filtros de categorías únicamente cuando están activas y tienen contenido visible.
    function renderCategoryFilters() {
      if (!filterBar) return;
      const categories = new Map();
      const normalizeSlug = value => {
        const slug = String(value || '').trim().toLowerCase()
          .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const aliases = { emuladores: 'emulators', emulator: 'emulators' };
        return aliases[slug] || slug;
      };
      const apiIcons = {
        apps: 'grid-2x2', emulators: 'gamepad-2', emuladores: 'gamepad-2',
        'experimental-apps': 'flask-conical', frontends: 'panels-top-left',
        'gzdoom-mods': 'gamepad-2', 'media-apps': 'play-square',
        ports: 'package', utilities: 'wrench'
      };

      // Categorías manuales: solo las habilitadas en el panel Admin y con publicaciones.
      if (adminRepoCategoriesLoaded) {
        adminRepoCategories.forEach(category => {
          const slug = normalizeSlug(category.slug);
          if (!slug) return;
          const count = allRepos.filter(item =>
            item.source !== 'Emulation Revival' &&
            normalizeSlug(item.categoria || item.category || item.categorySlug) === slug
          ).length;
          if (!count) return;
          const sample = allRepos.find(item =>
            item.source !== 'Emulation Revival' &&
            normalizeSlug(item.categoria || item.category || item.categorySlug) === slug
          );
          const label = category.name || category.nombre || category.label || category.title ||
            sample?.categoryLabel || sample?.categoria || sample?.category || slug;
          categories.set(slug, { slug, label: String(label), count, icon: 'folder' });
        });
      }

      // Categorías del catálogo Emulation Revival: la API ya excluye las categorías ocultas.
      allRepos.filter(item => item.source === 'Emulation Revival').forEach(item => {
        const slug = normalizeSlug(item.categorySlug || item.categoria || item.category);
        if (!slug) return;
        const existing = categories.get(slug);
        if (existing) {
          existing.count += 1;
          return;
        }
        categories.set(slug, {
          slug,
          label: String(item.categoryLabel || item.categoria || item.category || slug),
          count: 1,
          icon: apiIcons[slug] || 'folder'
        });
      });

      const dynamicButtons = [...categories.values()].map(category =>
        '<button type="button" class="filter-btn" data-filter="' + escapeHTML(category.slug) + '">' +
          '<i data-lucide="' + escapeHTML(category.icon) + '"></i> ' +
          escapeHTML(category.label) + ' <span class="filter-count">' + category.count + '</span>' +
        '</button>'
      ).join('');

      filterBar.querySelectorAll('[data-dynamic-category]').forEach(button => button.remove());
      if (dynamicButtons) {
        const holder = document.createElement('div');
        holder.innerHTML = dynamicButtons;
        [...holder.children].forEach(button => {
          button.dataset.dynamicCategory = 'true';
          filterBar.appendChild(button);
        });
      }

      const selectedButton = filterBar.querySelector('[data-filter="' + currentFilter + '"]');
      if (currentFilter !== 'all' && currentFilter !== 'popular' && !selectedButton) {
        currentFilter = 'all';
      }
      filterBar.querySelectorAll('.filter-btn[data-filter]').forEach(button => {
        button.classList.toggle('active', button.dataset.filter === currentFilter);
      });
      if (window.lucide) lucide.createIcons();
    }

    // 4. ACTUALIZAR CONTADORES DE LOS BOTONES DE FILTRO
    function updateCounters() {
      document.getElementById('countAll').textContent = allRepos.length;
      const popularCount = allRepos.filter(item => {
        const state = repoInteractions[getRepoInteractionId(item)] || {};
        return (state.hearts || 0) + (2 * (state.votes || 0)) > 0;
      }).length;
      document.getElementById('countPopular').textContent = popularCount;
      const tagBar = document.getElementById('repoTagFilterBar');
      const tags = [...new Set(allRepos.flatMap(item => Array.isArray(item.etiquetas) ? item.etiquetas : []).map(tag => String(tag || '').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es',{sensitivity:'base'}));
      if (tagBar) {
        if (currentRepoTag !== 'all' && !tags.some(tag => tag.toLocaleLowerCase() === currentRepoTag.toLocaleLowerCase())) currentRepoTag = 'all';
        tagBar.hidden = tags.length === 0;
        tagBar.innerHTML = tags.length ? ['all',...tags].map(tag => '<button type="button" class="filter-btn' + (currentRepoTag.toLocaleLowerCase() === tag.toLocaleLowerCase() ? ' active' : '') + '" data-repo-tag="' + escapeHTML(tag) + '">' + escapeHTML(tag === 'all' ? 'Todas las etiquetas' : tag) + '</button>').join('') : '';
        tagBar.querySelectorAll('[data-repo-tag]').forEach(button => button.addEventListener('click', () => {
          currentRepoTag = button.dataset.repoTag || 'all';
          tagBar.querySelectorAll('[data-repo-tag]').forEach(item => item.classList.toggle('active', item === button));
          renderRepos();
        }));
      }
    }

    // EVENTOS DE BÚSQUEDA Y FILTROS
    searchInput.addEventListener('input', renderRepos);
    
    clearBtn.addEventListener('click', () => {
      searchInput.value = '';
      renderRepos();
      searchInput.focus();
    });

    filterBar.addEventListener('click', event => {
      const btn = event.target.closest('.filter-btn[data-filter]');
      if (!btn || !filterBar.contains(btn)) return;
      filterBar.querySelectorAll('.filter-btn[data-filter]').forEach(button => button.classList.toggle('active', button === btn));
      currentFilter = btn.dataset.filter || 'all';
      filterBar.querySelectorAll('[data-extra-category]').forEach(item => item.classList.remove('active'));
      renderRepos();
    });

    viewStyleBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        viewStyleBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentViewStyle = btn.getAttribute('data-view');
        renderRepos();
      });
    });

    // En modo incrustado recibimos el objeto directamente desde Inicio:
    // evita esperar la carga completa del catálogo y los endpoints externos.
    const isRepoPreviewEmbed = new URLSearchParams(window.location.search).get('previewEmbed') === '1';
    if (isRepoPreviewEmbed && window.parent !== window) {
      window.addEventListener('message', event => {
        if (event.origin !== window.location.origin || event.source !== window.parent ||
            !event.data || event.data.type !== 'blogbaza:repo-preview-open' ||
            !event.data.item || typeof event.data.item !== 'object') return;
        openModal(event.data.item);
      });
    } else {
      // Carga inicial normal de la página Repos.
      fetchRepos();
    }
  });

  // Permite reportar información incorrecta o enlaces problemáticos desde el previsualizador.
  async function reportActiveRepoModal() {
    // Verifica la sesión de Discord antes de mostrar el formulario.
    // Si no hay una sesión válida, se muestra únicamente el aviso de acceso.
    try {
      const authResponse = await fetch('/api/auth/discord/me', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });
      const authPayload = await authResponse.json().catch(() => ({}));
      if (!authResponse.ok || authPayload.authenticated !== true || authPayload.user?.provider !== 'discord') {
        window.openRepoDiscordNotice?.();
        return;
      }
    } catch (error) {
      console.warn('No se pudo verificar la sesión de Discord antes del reporte:', error);
      // Si la verificación falla, se muestra el aviso integrado; nunca el alert nativo.
      window.openRepoDiscordNotice?.();
      return;
    }

    const dialog = document.getElementById('repoReportDialog');
    const form = document.getElementById('repoReportForm');
    const details = document.getElementById('repoReportDetails');
    const feedback = document.getElementById('repoReportFeedback');
    const submit = document.getElementById('repoReportSubmit');
    const closeButtons = [document.getElementById('repoReportClose'), document.getElementById('repoReportCancel')];
    if (!dialog || !form) return;

    const closeDialog = () => {
      dialog.classList.remove('is-open');
      dialog.setAttribute('aria-hidden', 'true');
      form.reset();
      if (feedback) feedback.textContent = '';
      if (submit) submit.disabled = false;
    };

    if (form.dataset.reportBound !== 'true') {
      form.dataset.reportBound = 'true';
      closeButtons.forEach(button => button?.addEventListener('click', closeDialog));
      dialog.addEventListener('click', event => {
        if (event.target === dialog) closeDialog();
      });
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && dialog.classList.contains('is-open')) closeDialog();
      });
      form.addEventListener('submit', async event => {
        event.preventDefault();
        const item = window.currentActiveRepo || {};
        const repoId = String(item._id || item.id || item.appId || '').trim();
        const repoTitle = String(item.titulo || item.title || 'Repositorio').trim();
        const reason = document.getElementById('repoReportReason')?.value || 'other';
        const description = String(details?.value || '').trim();
        if (!repoId) {
          if (feedback) feedback.textContent = 'No se pudo identificar este repositorio.';
          return;
        }
        if (description.length < 10) {
          if (feedback) feedback.textContent = 'Describe el problema con al menos 10 caracteres.';
          details?.focus();
          return;
        }
        if (submit) submit.disabled = true;
        if (feedback) feedback.textContent = 'Enviando reporte…';
        try {
          const response = await fetch('/api/repos/reports', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ repoId, repoTitle, reason, details: description.slice(0, 1200) })
          });
          const payload = await response.json().catch(() => ({}));
          if (response.status === 401 || payload.code === 'AUTH_REQUIRED') {
            if (feedback) feedback.textContent = 'Necesitas iniciar sesión con Discord para enviar reportes.';
            if (submit) submit.disabled = false;
            window.setTimeout(() => { window.location.href = '/api/auth/discord/start'; }, 900);
            return;
          }
          if (!response.ok || !payload.success) throw new Error(payload.error || 'No se pudo enviar el reporte.');
          if (feedback) feedback.textContent = 'Reporte enviado. Gracias por ayudar a mejorar el catálogo.';
          form.reset();
          if (submit) submit.disabled = false;
        } catch (error) {
          if (feedback) feedback.textContent = error.message || 'No se pudo enviar el reporte. Inténtalo de nuevo.';
          if (submit) submit.disabled = false;
        }
      });
    }

    dialog.classList.add('is-open');
    dialog.setAttribute('aria-hidden', 'false');
    // No enfocar automáticamente la descripción: en móviles evita abrir el teclado al mostrar el diálogo.
  }

  // FUNCIÓN PARA COMPARTIR EL REPOSITORIO CON URL CORTA CLEAN (?id=123)
  function shareActiveRepoModal() {
    const item = window.currentActiveRepo || {};
    const repoId = item._id || item.id || '';
    const shareTitle = item.titulo || item.title || document.title;

    // Enlace legible con el nombre de la publicación y un ID estable.
    const repoSlug = shareTitle
      .normalize('NFD')
      .replace(/[\\u0300-\\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 70) || 'publicacion';
    const shareUrl = window.location.origin + '/share/repos/' + encodeURIComponent(repoSlug) + '?id=' + encodeURIComponent(repoId);

    const shareCategory = String(item.categoria || item.category || item.categorySlug || '').trim().toLowerCase();
    const shareText = ['emuladores', 'emulator', 'emulators'].includes(shareCategory)
      ? 'Mira este emulador: ' + shareTitle
      : 'Mira esta herramienta: ' + shareTitle;

    if (navigator.share) {
      navigator.share({
        title: shareTitle,
        text: shareText,
        url: shareUrl
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(shareUrl).then(() => {
        alert('¡Enlace del repositorio copiado al portapapeles!\n' + shareUrl);
      });
    }
  }
