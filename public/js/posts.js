  let allPostsData = [];
  let activePostCategory = 'all';
  let activePostTag = 'all';
  let activeViewStyle = 'detailed';

  const AVATAR_FRONTEND_MAP = {
    'el tio baza': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSR5QBZS-JdOQ6BiXC_usrCPWQ04zwUEPCHS0oxcqKHcg&s=10',
    'el tío baza': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSR5QBZS-JdOQ6BiXC_usrCPWQ04zwUEPCHS0oxcqKHcg&s=10',
    'baza': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSR5QBZS-JdOQ6BiXC_usrCPWQ04zwUEPCHS0oxcqKHcg&s=10',
    'rxx8': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSKPhcbxJpIBqKRVJ7R_FNOHclLLV2s_eA4caJBzDpm2Q&s=10',
    'mannuee': 'https://yt3.googleusercontent.com/7LBoB1HAKUQRANtVR5btTczpra-1vNCbgeHnfl4b6PUviP4LWqxD9Ez6kLyL1GvoRSk0vB1Vdg=s160-c-k-c0x00ffffff-no-rj'
  };

  function resolveAuthorAvatar(authorName, avatarFromApi) {
    if (avatarFromApi && avatarFromApi.startsWith('http')) {
      return avatarFromApi;
    }
    const key = (authorName || '').toLowerCase().trim();
    return AVATAR_FRONTEND_MAP[key] || AVATAR_FRONTEND_MAP['el tío baza'];
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (window.lucide) lucide.createIcons();
    fetchAndRenderPosts().then(() => {
      // Auto-abrir post si la URL trae un ID (?id=123)
      const urlParams = new URLSearchParams(window.location.search);
      const postIdFromUrl = urlParams.get('id');
      if (postIdFromUrl) {
        openPostPreviewModal(postIdFromUrl);
      }
    });

    const searchInput = document.getElementById('postSearchInput');
    const clearBtn = document.getElementById('clearPostSearchBtn');

    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        const query = e.target.value.trim();
        if (clearBtn) clearBtn.classList.toggle('hidden', query === '');
        applyPostFilters();
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        if (searchInput) {
          searchInput.value = '';
          clearBtn.classList.add('hidden');
          applyPostFilters();
        }
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closePostPreviewModal();
    });
  });

  async function fetchAndRenderPosts() {
    const container = document.getElementById('postsListContainer');

    try {
      const result = await window.BlogbazaDataLoader.getContent('posts');
      allPostsData = result.items;

      updatePostCategoryCounts(allPostsData);
      applyPostFilters();

    } catch (error) {
      console.error('Error al cargar publicaciones:', error);
      if (container) {
        container.innerHTML = `
          <div class="empty-state">
            <i data-lucide="alert-triangle" class="empty-state-icon" style="color: #ef4444;"></i>
            <h3>No se pudieron cargar las publicaciones</h3>
            <p>Ocurrió un problema al comunicarse con el servidor o la API.</p>
            <button class="btn-secondary" onclick="fetchAndRenderPosts()">Reintentar</button>
          </div>
        `;
        if (window.lucide) lucide.createIcons();
      }
    }
  }

  function updatePostCategoryCounts(postsList) {
    const categories = [...new Set(postsList.map(post => String(post.categoria || post.category || '').trim()).filter(Boolean))]
      .sort((a,b) => a.localeCompare(b,'es',{sensitivity:'base'}));
    const bar = document.getElementById('postsFilterBar');
    if (bar) {
      const values = ['all', ...categories];
      if (activePostCategory !== 'all' && !categories.some(value => value.toLocaleLowerCase() === activePostCategory.toLocaleLowerCase())) activePostCategory = 'all';
      bar.innerHTML = values.map(value => {
        const count = value === 'all' ? postsList.length : postsList.filter(post => String(post.categoria || post.category || '').toLocaleLowerCase() === value.toLocaleLowerCase()).length;
        const active = value.toLocaleLowerCase() === activePostCategory.toLocaleLowerCase();
        const label = value === 'all' ? 'Todos' : value;
        return '<button type="button" class="filter-btn' + (active ? ' active' : '') + '" data-category="' + escapeHTML(value) + '" aria-pressed="' + active + '">' + escapeHTML(label) + ' <span class="filter-count">' + count + '</span></button>';
      }).join('');
      bar.querySelectorAll('[data-category]').forEach(button => button.addEventListener('click', () => selectPostFilter(button.dataset.category || 'all', button)));
    }

    const tagBar = document.getElementById('postsTagFilterBar');
    const tags = [...new Set(postsList.flatMap(post => Array.isArray(post.etiquetas) ? post.etiquetas : []).map(tag => String(tag || '').trim()).filter(Boolean))]
      .sort((a,b) => a.localeCompare(b,'es',{sensitivity:'base'}));
    if (tagBar) {
      if (activePostTag !== 'all' && !tags.some(value => value.toLocaleLowerCase() === activePostTag.toLocaleLowerCase())) activePostTag = 'all';
      tagBar.hidden = tags.length === 0;
      tagBar.innerHTML = tags.length ? ['all', ...tags].map(value => {
        const active = value.toLocaleLowerCase() === activePostTag.toLocaleLowerCase();
        const label = value === 'all' ? 'Todas las etiquetas' : value;
        return '<button type="button" class="filter-btn' + (active ? ' active' : '') + '" data-tag="' + escapeHTML(value) + '" aria-pressed="' + active + '">' + escapeHTML(label) + '</button>';
      }).join('') : '';
      tagBar.querySelectorAll('[data-tag]').forEach(button => button.addEventListener('click', () => {
        activePostTag = button.dataset.tag || 'all';
        tagBar.querySelectorAll('[data-tag]').forEach(item => { item.classList.toggle('active', item === button); item.setAttribute('aria-pressed', String(item === button)); });
        applyPostFilters();
      }));
    }
  }

  function selectPostFilter(category, btnElement) {
    activePostCategory = category;
    const buttons = document.querySelectorAll('#postsFilterBar .filter-btn');
    buttons.forEach(btn => btn.classList.remove('active'));
    if (btnElement) btnElement.classList.add('active');
    applyPostFilters();
  }

  function changePostViewStyle(style, btnElement) {
    activeViewStyle = style;
    const buttons = document.querySelectorAll('.view-style-toolbar .view-style-btn');
    buttons.forEach(btn => btn.classList.remove('active'));
    if (btnElement) btnElement.classList.add('active');

    const container = document.getElementById('postsListContainer');
    if (container) {
      container.className = '';
      if (style === 'compact') container.classList.add('posts-compact-list');
      else if (style === 'list') container.classList.add('posts-list-view');
      else if (style === 'detailed') container.classList.add('posts-detailed-grid');
    }

    applyPostFilters();
  }

  function applyPostFilters() {
    const container = document.getElementById('postsListContainer');
    const searchInput = document.getElementById('postSearchInput');
    const resultsText = document.getElementById('postsResultsText');

    if (!container) return;

    const searchTerm = searchInput ? searchInput.value.toLowerCase().trim() : '';

    const filtered = allPostsData.filter(post => {
      const category = post.categoria || post.category || '';
      const title = (post.titulo || post.title || '').toLowerCase();
      
      const matchesCat = (activePostCategory === 'all') || (category.toLowerCase() === activePostCategory.toLowerCase());
      const postTags = Array.isArray(post.etiquetas) ? post.etiquetas.map(tag => String(tag || '').toLocaleLowerCase()) : [];
      const matchesTag = activePostTag === 'all' || postTags.includes(activePostTag.toLocaleLowerCase());
      const matchesSearch = !searchTerm || title.includes(searchTerm);

      return matchesCat && matchesTag && matchesSearch;
    });

    if (resultsText) {
      resultsText.textContent = `Mostrando ${filtered.length} publicación(es)`;
    }

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <i data-lucide="file-text" class="empty-state-icon"></i>
          <h3>No se encontraron resultados</h3>
          <p>Intenta con otros términos en el título o cambia la categoría seleccionada.</p>
        </div>
      `;
      if (window.lucide) lucide.createIcons();
      return;
    }

    if (activeViewStyle === 'compact') {
      container.innerHTML = filtered.map(post => {
        const id = post._id || post.id || '';
        const title = post.titulo || post.title || 'Sin título';
        const category = post.categoria || post.category || 'General';
        const author = post.autor || post.author || 'El Tío Baza';
        const avatar = resolveAuthorAvatar(author, post.authorAvatar || post.avatar || post.avatarUrl);
        const date = post.fecha || post.date || (post.createdAt ? new Date(post.createdAt).toLocaleDateString() : 'Reciente');

        return `
          <div class="post-compact-card" data-post-id="${escapeHTML(id)}" role="button" tabindex="0">
            <div class="post-compact-main">
              <img src="${escapeHTML(avatar)}" alt="${escapeHTML(author)}" class="post-compact-author-img" loading="lazy" />
              <div class="post-compact-info">
                <div class="post-compact-title-row">
                  <h3 class="post-compact-title">${escapeHTML(title)}</h3>
                  <span class="post-compact-badge">${escapeHTML(category)}</span>
                </div>
                <div class="post-compact-meta">
                  <span class="post-compact-meta-item">
                    <i data-lucide="user" style="width: 12px; height: 12px;"></i>
                    <span class="post-compact-meta-author">${escapeHTML(author)}</span>
                  </span>
                  <span class="post-compact-meta-item">
                    <i data-lucide="calendar" style="width: 12px; height: 12px;"></i>
                    <span>${escapeHTML(date)}</span>
                  </span>
                </div>
              </div>
            </div>
            <div class="post-compact-action">
              <i data-lucide="chevron-right" style="width: 20px; height: 20px; color: var(--primary-green);"></i>
            </div>
          </div>
        `;
      }).join('');

    } else if (activeViewStyle === 'list') {
      container.innerHTML = filtered.map(post => {
        const id = post._id || post.id || '';
        const title = post.titulo || post.title || 'Sin título';
        const category = post.categoria || post.category || 'General';
        const date = post.fecha || post.date || (post.createdAt ? new Date(post.createdAt).toLocaleDateString() : 'Reciente');
        const image = post.coverUrl || post.cover || post.imagen || post.image || 'blogpre.jpg';
        const summary = post.subtitulo || post.descripcion || post.excerpt || post.summary || post.content || 'Sin descripción disponible.';

        return `
          <div class="post-list-card" data-post-id="${escapeHTML(id)}" role="button" tabindex="0">
            <img src="${escapeHTML(image)}" alt="${escapeHTML(title)}" class="post-list-thumb" loading="lazy" />
            <div class="post-list-content">
              <div style="display: flex; gap: 8px; align-items: center;">
                <span class="post-compact-badge">${escapeHTML(category)}</span>
                <span style="font-size: 0.75rem; color: var(--text-secondary);">${escapeHTML(date)}</span>
              </div>
              <h3 class="post-list-title">${escapeHTML(title)}</h3>
              <p class="post-list-excerpt">${escapeHTML(summary.replace(/<[^>]*>?/gm, ''))}</p>
            </div>
          </div>
        `;
      }).join('');

    } else if (activeViewStyle === 'detailed') {
      container.innerHTML = filtered.map(post => {
        const id = post._id || post.id || '';
        const title = post.titulo || post.title || 'Sin título';
        const category = post.categoria || post.category || 'General';
        const author = post.autor || post.author || 'El Tío Baza';
        const date = post.fecha || post.date || (post.createdAt ? new Date(post.createdAt).toLocaleDateString() : 'Reciente');
        const image = post.coverUrl || post.cover || post.imagen || post.image || 'blogpre.jpg';
        const summary = post.subtitulo || post.descripcion || post.excerpt || post.summary || post.content || 'Sin descripción disponible.';

        return `
          <div class="post-detailed-card" data-post-id="${escapeHTML(id)}" role="button" tabindex="0">
            <div class="post-detailed-media">
              <img src="${escapeHTML(image)}" alt="${escapeHTML(title)}" loading="lazy" />
              <div style="position: absolute; top: 10px; left: 10px;">
                <span class="post-compact-badge">${escapeHTML(category)}</span>
              </div>
            </div>
            <div class="post-detailed-body">
              <h3 class="post-detailed-title">${escapeHTML(title)}</h3>
              <p class="post-detailed-excerpt">${escapeHTML(summary.replace(/<[^>]*>?/gm, ''))}</p>
              <div class="post-detailed-footer">
                <span>Por ${escapeHTML(author)}</span>
                <span>${escapeHTML(date)}</span>
              </div>
            </div>
          </div>
        `;
      }).join('');
    }

    container.querySelectorAll('[data-post-id]').forEach(card => {
      const open = () => openPostPreviewModal(card.dataset.postId || '');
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

  async function openPostPreviewModal(postId) {
    const modal = document.getElementById('postPreviewModal');
    const modalBody = document.getElementById('postModalBody');

    if (!modal || !modalBody) return;

    modal.classList.add('active');
    document.body.style.overflow = 'hidden';

    let postData = allPostsData.find(p => String(p._id || p.id) === String(postId));

    if (!postData) {
      modalBody.innerHTML = `
        <div style="padding: 10px;">
          <div class="skeleton-line short skeleton-anim" style="margin: 0 auto 16px auto; width: 120px;"></div>
          <div class="skeleton-line long skeleton-anim" style="height: 32px; margin-bottom: 20px;"></div>
          <div class="skeleton-line skeleton-anim" style="height: 220px; border-radius: 12px; margin-bottom: 24px;"></div>
        </div>
      `;
      try {
        const result = await window.BlogbazaDataLoader.getContent('posts');
        postData = result.items.find(p => String(p._id || p.id) === String(postId));
      } catch (e) {
        console.error('Error al abrir modal del post:', e);
      }
    }

    if (postData) {
      renderModalContent(postData);
    } else {
      modalBody.innerHTML = `
        <div style="text-align: center; padding: 30px 10px;">
          <i data-lucide="alert-triangle" style="color: #ef4444; width: 48px; height: 48px; margin-bottom: 12px;"></i>
          <h3>Error al cargar el post</h3>
          <p style="color: var(--text-secondary); margin-top: 6px;">No se pudo recuperar la información del post.</p>
        </div>
      `;
      if (window.lucide) lucide.createIcons();
    }
  }

  function sanitizePostHtml(value) {
    const source = String(value ?? '');
    const parser = new DOMParser();
    const parsed = parser.parseFromString(source, 'text/html');
    const allowedTags = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'H2', 'H3', 'H4', 'A', 'IMG', 'CODE', 'PRE', 'HR', 'SPAN', 'DIV']);
    const blockedTags = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'VIDEO', 'AUDIO', 'SOURCE', 'LINK', 'META', 'BASE']);

    function safeUrl(raw, allowMailto = false) {
      const candidate = String(raw || '').trim();
      if (!candidate || candidate.startsWith('//')) return '';
      try {
        const parsedUrl = new URL(candidate, window.location.origin);
        if (parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:' || (allowMailto && parsedUrl.protocol === 'mailto:')) return parsedUrl.href;
      } catch (error) {}
      return '';
    }

    function cleanNode(node) {
      [...node.childNodes].forEach(child => {
        if (child.nodeType !== Node.ELEMENT_NODE) return;
        const tag = child.tagName;
        if (blockedTags.has(tag)) {
          child.remove();
          return;
        }
        cleanNode(child);
        if (!allowedTags.has(tag)) {
          child.replaceWith(...child.childNodes);
          return;
        }

        [...child.attributes].forEach(attribute => {
          const name = attribute.name.toLowerCase();
          if (tag === 'A' && ['href', 'title', 'target', 'rel'].includes(name)) return;
          if (tag === 'IMG' && ['src', 'alt', 'title', 'width', 'height'].includes(name)) return;
          child.removeAttribute(attribute.name);
        });

        if (tag === 'A') {
          const href = safeUrl(child.getAttribute('href'), true);
          if (href) child.setAttribute('href', href);
          else child.removeAttribute('href');
          if (child.getAttribute('target') === '_blank') child.setAttribute('rel', 'noopener noreferrer');
          else child.removeAttribute('target');
        } else if (tag === 'IMG') {
          const src = safeUrl(child.getAttribute('src'));
          if (src) child.setAttribute('src', src);
          else child.remove();
        }
      });
    }

    cleanNode(parsed.body);
    return parsed.body.innerHTML;
  }

  function renderModalContent(post) {
    const modalBody = document.getElementById('postModalBody');
    if (!modalBody) return;

    // Guardamos la referencia del post activo
    window.currentActivePost = post;

    const title = post.titulo || post.title || 'Sin título';
    const category = post.categoria || post.category || 'General';
    const author = post.autor || post.author || 'El Tío Baza';
    const avatar = resolveAuthorAvatar(author, post.authorAvatar || post.avatar || post.avatarUrl);
    const date = post.fecha || post.date || (post.createdAt ? new Date(post.createdAt).toLocaleDateString() : 'Reciente');
    const image = post.coverUrl || post.cover || post.imagen || post.image || '';
    const content = post.content || post.contenido || post.descripcion || post.subtitulo || '<p>No hay detalles adicionales disponibles para esta publicación.</p>';

    modalBody.innerHTML = `
      <div class="modal-post-header-meta">
        <span class="post-compact-badge">${escapeHTML(category)}</span>
        <div class="post-compact-meta-item">
          <i data-lucide="calendar" style="width: 14px; height: 14px;"></i>
          <span>${escapeHTML(date)}</span>
        </div>
      </div>

      <h1 class="modal-post-title">${escapeHTML(title)}</h1>

      <div class="modal-post-author-box" style="display: flex; justify-content: space-between; align-items: center;">
        <div style="display: flex; align-items: center; gap: 12px;">
          <img src="${escapeHTML(avatar)}" alt="${escapeHTML(author)}" class="modal-post-author-avatar" />
          <div class="modal-post-author-details">
            <span class="post-compact-meta-author">${escapeHTML(author)}</span>
            <span style="font-size: 0.8rem; color: var(--text-secondary);">Autor oficial</span>
          </div>
        </div>

        <!-- Botón Compartir Integrado con URL Corta y Texto consultado de la API -->
        <button onclick="shareActiveModalPost()" style="
          color: #107C10;
          font-size: 13px;
          font-weight: 600;
          padding: 8px 14px;
          border-radius: 12px;
          background: rgba(16, 124, 16, 0.12);
          border: 1px solid rgba(16, 124, 16, 0.25);
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          transition: all 0.2s ease;
          flex-shrink: 0;
        " title="Compartir publicación">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#107C10" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="18" cy="5" r="3"></circle>
            <circle cx="6" cy="12" r="3"></circle>
            <circle cx="18" cy="19" r="3"></circle>
            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line>
            <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>
          </svg>
          Compartir
        </button>
      </div>

      ${image ? `<img src="${escapeHTML(image)}" alt="${escapeHTML(title)}" class="modal-post-featured-img" />` : ''}

      <div class="modal-post-content">
        ${sanitizePostHtml(content)}
      </div>
      ${Array.isArray(post.buttons) && post.buttons.length ? `<div class="modal-post-action-buttons">${post.buttons.filter(button => button && button.label && button.url && (button.url.startsWith("https://") || button.url.startsWith("http://"))).map(button => `<a class="modal-post-action-button" href="${escapeHTML(button.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(button.label)}</a>`).join("")}</div>` : ""}
    `;

    if (window.lucide) lucide.createIcons();
  }

  // Función dedicada para compartir consultando el título oficial directamente de la API
  async function shareActiveModalPost() {
    const post = window.currentActivePost || {};
    const postId = post._id || post.id || '';
    let shareTitle = post.titulo || post.title || document.title;

    // Consultar la API para asegurar que tome el título más actualizado del JSON
    if (postId) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/posts/${postId}`);
        if (res.ok) {
          const data = await res.json();
          const fetchedPost = data.post || data;
          shareTitle = fetchedPost.titulo || fetchedPost.title || shareTitle;
        }
      } catch (e) {
        // En caso de fallo de red se mantiene el título local actual
      }
    }

    // Generación del enlace corto y limpio solo con el ID (?id=...)
    const shareUrl = window.location.origin + window.location.pathname + '?id=' + encodeURIComponent(postId);

    if (navigator.share) {
      navigator.share({
        title: shareTitle,
        text: 'Echa un vistazo a esta publicación: ' + shareTitle,
        url: shareUrl
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(shareUrl).then(() => {
        alert('¡Enlace de la publicación copiado al portapapeles!\n' + shareUrl);
      });
    }
  }

  function closePostPreviewModal() {
    const modal = document.getElementById('postPreviewModal');
    if (modal) {
      modal.classList.remove('active');
      document.body.style.overflow = '';
    }
  }

  function closePostPreviewModalOnOverlay(event) {
    if (event.target.classList.contains('post-modal-overlay')) {
      closePostPreviewModal();
    }
  }

  function escapeHTML(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
