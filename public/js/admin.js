
    // Inicialización de iconos Lucide
    const API_URL = 'https://blogbaza-api.rxxsk8.workers.dev';
    if (window.lucide) lucide.createIcons();

    let authToken = localStorage.getItem('adminToken');
    let loadedItemsMap = {}; // Caché local para edición rápida

    // Helper sanitizador contra XSS
    function escapeHtml(str) {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
    }

    function sanitizeAdminPreviewHtml(value) {
      const parsed = new DOMParser().parseFromString(String(value || ''), 'text/html');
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
          try {
            const url = new URL(node.getAttribute('href') || '', window.location.origin);
            if (!['http:','https:'].includes(url.protocol)) throw new Error('URL no permitida');
            clean.setAttribute('href', url.href);
            clean.setAttribute('target', '_blank');
            clean.setAttribute('rel', 'noopener noreferrer');
          } catch {
            const fragment = document.createDocumentFragment();
            Array.from(node.childNodes).forEach(child => fragment.appendChild(cleanNode(child)));
            return fragment;
          }
        }
        Array.from(node.childNodes).forEach(child => clean.appendChild(cleanNode(child)));
        return clean;
      };
      const output = document.createElement('div');
      Array.from(parsed.body.childNodes).forEach(node => output.appendChild(cleanNode(node)));
      return output.innerHTML;
    }

    // Mapeo automático de Autor -> Avatar por defecto
    const DEFAULT_AVATARS = {
      'RXx8': 'Avatar RXx8',
      'El Tio Baza': 'Avatar Baza',
      'Mannuee': 'Avatar Mannuee'
    };

    function updateDefaultAvatar(selectedAuthor) {
      const avatarSelect = document.getElementById('itemAvatar');
      if (avatarSelect && DEFAULT_AVATARS[selectedAuthor]) {
        avatarSelect.value = DEFAULT_AVATARS[selectedAuthor];
      }
    }

    // Referencias DOM
    const loginSection = document.getElementById('loginSection');
    const dashboardSection = document.getElementById('dashboardSection');
    const loginForm = document.getElementById('loginForm');
    const loginError = document.getElementById('loginError');
    const logoutBtn = document.getElementById('logoutBtn');
    const contentType = document.getElementById('contentType');
    const newsSubTagSelect = document.getElementById('newsSubTagSelect');
    const submitBtn = document.getElementById('submitBtn');


    // Herramientas profesionales del editor: formato, contador, vista previa y medios.
    function refreshAdminIcons() {
      if (window.lucide) window.lucide.createIcons();
    }
    function updateContentPreview() {
      const field=document.getElementById('itemContent');
      const count=document.getElementById('contentCharCount');
      if(!field || !count) return;
      count.textContent=field.value.length.toLocaleString('es-MX')+' caracteres';
      updateAdminPublicationPreview();
    }
    function insertEditorFormat(type) {
      const field=document.getElementById('itemContent');
      if(!field) return;
      const start=field.selectionStart,end=field.selectionEnd,selected=field.value.slice(start,end);
      const formats={bold:['<strong>','</strong>'],italic:['<em>','</em>'],heading:['<h2>','</h2>'],link:['<a href="https://">','</a>'],list:['<ul>\n  <li>','</li>\n</ul>'],quote:['<blockquote>','</blockquote>']};
      const pair=formats[type]; if(!pair) return;
      const value=pair[0]+(selected || 'texto')+pair[1];
      field.setRangeText(value,start,end,'select'); field.focus(); updateContentPreview();
    }
    document.querySelectorAll('[data-format]').forEach(button=>button.addEventListener('click',()=>insertEditorFormat(button.dataset.format)));
    document.getElementById('itemContent')?.addEventListener('input',updateContentPreview);
    const postButtonsList=document.getElementById('postButtonsList');let postButtonDrafts=[];
    function validAdminLink(value){try{const u=new URL(String(value||'').trim());return(u.protocol==='http:'||u.protocol==='https:')?u.href:'';}catch{return'';}}
    function renderPostButtonFields(){if(!postButtonsList)return;postButtonsList.innerHTML=postButtonDrafts.map((item,index)=>'<div class="admin-link-button-row" data-button-index="'+index+'"><input class="form-input admin-link-button-label" type="text" maxlength="40" placeholder="Texto del botón" aria-label="Texto del botón" value="'+escapeHtml(item.label||'')+'"><input class="form-input admin-link-button-url" type="url" placeholder="https://ejemplo.com" aria-label="Enlace del botón" value="'+escapeHtml(item.url||'')+'"><button type="button" class="admin-link-button-remove" data-remove-button="'+index+'" aria-label="Eliminar botón"><i data-lucide="trash-2"></i></button></div>').join('');refreshAdminIcons();updateAdminPublicationPreview();}
    function addPostButtonFields(item){if(postButtonDrafts.length>=8){alert('Puedes agregar hasta 8 botones por publicación.');return;}postButtonDrafts.push({label:item?.label||'',url:item?.url||''});renderPostButtonFields();}
    function collectPostButtons(){return postButtonDrafts.map(x=>({label:String(x.label||'').trim(),url:validAdminLink(x.url)})).filter(x=>x.label&&x.url);}
    function setPostButtons(items){postButtonDrafts=Array.isArray(items)?items.slice(0,8).map(x=>({label:x.label||x.text||'',url:x.url||x.href||''})):[];renderPostButtonFields();}
    const adminPreviewDialog=document.getElementById('adminPreviewDialog');
    const adminPreviewOpen=document.getElementById('adminPreviewOpen');
    const adminPreviewClose=document.getElementById('adminPreviewClose');
    function closeAdminPreview(){if(adminPreviewDialog?.open)adminPreviewDialog.close();}
    adminPreviewOpen?.addEventListener('click',()=>{updateAdminPublicationPreview();if(adminPreviewDialog&&!adminPreviewDialog.open)adminPreviewDialog.showModal();refreshAdminIcons();});
    adminPreviewClose?.addEventListener('click',closeAdminPreview);
    adminPreviewDialog?.addEventListener('click',event=>{if(event.target===adminPreviewDialog)closeAdminPreview();});

    function updateAdminPublicationPreview(){const get=id=>document.getElementById(id),type=get('contentType')?.value||'posts';const title=get('itemTitle')?.value.trim()||'Título de tu publicación';const subtitle=get('itemSubtitle')?.value.trim()||'';const category=type==='repos'?(get('repoCategory')?.selectedOptions[0]?.textContent||'Repositorio'):(type==='posts'?(get('postCategorySelect')?.selectedOptions[0]?.textContent||'General'):(get('itemCategory')?.value.trim()||'📌 Aviso'));const cover=get('itemCoverUrl')?.value.trim()||'',image=get('adminPreviewCover');if(image){if(cover.startsWith('http://')||cover.startsWith('https://')){image.src=cover;image.hidden=false;}else{image.removeAttribute('src');image.hidden=true;}}get('adminPreviewTitle').textContent=title;get('adminPreviewCategory').textContent=category;get('adminPreviewDate').textContent=new Date().toLocaleDateString('es-MX');const sub=get('adminPreviewSubtitle');sub.textContent=subtitle;sub.hidden=!subtitle;const raw=type==='videos'?get('videoDesc')?.value:(type==='repos'?get('repoExtendedDesc')?.value:get('itemContent')?.value);get('adminPreviewContent').innerHTML=raw&&raw.trim()?sanitizeAdminPreviewHtml(raw):'El contenido de tu publicación aparecerá aquí.';const buttons=get('adminPreviewButtons');buttons.innerHTML=(type==='posts'||type==='noticias')?collectPostButtons().map(b=>'<a class="admin-preview-button" href="'+escapeHtml(b.url)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(b.label)+'</a>').join(''):'';}
    document.getElementById('addPostButton')?.addEventListener('click',()=>addPostButtonFields());postButtonsList?.addEventListener('input',event=>{const row=event.target.closest('[data-button-index]');if(!row)return;const item=postButtonDrafts[Number(row.dataset.buttonIndex)];if(!item)return;if(event.target.classList.contains('admin-link-button-label'))item.label=event.target.value;if(event.target.classList.contains('admin-link-button-url'))item.url=event.target.value;updateAdminPublicationPreview();});postButtonsList?.addEventListener('click',event=>{const btn=event.target.closest('[data-remove-button]');if(!btn)return;postButtonDrafts.splice(Number(btn.dataset.removeButton),1);renderPostButtonFields();});document.getElementById('createForm')?.querySelectorAll('input,textarea,select').forEach(field=>field.addEventListener('input',updateAdminPublicationPreview));document.getElementById('createForm')?.addEventListener('change',updateAdminPublicationPreview);setPostButtons([]);updateAdminPublicationPreview();

    function bindImagePreview(inputId,boxId,imageId) {
      const input=document.getElementById(inputId),box=document.getElementById(boxId),img=document.getElementById(imageId);
      if(!input||!box||!img) return;
      const update=()=>{const url=input.value.trim();if(/^https?:\/\//i.test(url)){img.src=url;box.classList.add('is-visible');}else{img.removeAttribute('src');box.classList.remove('is-visible');}};
      input.addEventListener('input',update); input.addEventListener('change',update);
      img.addEventListener('error',()=>box.classList.remove('is-visible')); update();
    }
    bindImagePreview('itemCoverUrl','coverPreview','coverPreviewImage');
    document.getElementById('coverPreviewRemove').addEventListener('click', () => {
      clearCoverUrl();
      setCoverExtractStatus('Imagen seleccionada quitada.', 'success');
    });

    // Extractor universal: muestra las imágenes detectadas para elegir la portada.
    const coverInput = document.getElementById('itemCoverUrl');
    const coverExtractStatus = document.getElementById('coverExtractStatus');
    const coverExtractResults = document.getElementById('coverExtractResults');
    let coverExtractTimer = null;
    let coverExtractRequest = 0;
    let applyingExtractedCover = false;
    const coverPasteButton = document.getElementById('coverPasteButton');
    const coverClearUrlButton = document.getElementById('coverClearUrlButton');

    function syncCoverUrlControls() {
      const hasUrl = Boolean(coverInput.value.trim());
      coverPasteButton.hidden = hasUrl;
      coverClearUrlButton.hidden = !hasUrl;
    }

    function clearCoverUrl() {
      clearTimeout(coverExtractTimer);
      coverExtractRequest++;
      applyingExtractedCover = true;
      coverInput.value = '';
      coverInput.dispatchEvent(new Event('input', { bubbles: true }));
      applyingExtractedCover = false;
      document.getElementById('coverPreviewImage').removeAttribute('src');
      document.getElementById('coverPreview').classList.remove('is-visible');
      clearCoverExtractResults();
      setCoverExtractStatus('', '');
      syncCoverUrlControls();
      coverInput.focus();
    }

    coverPasteButton.addEventListener('click', async () => {
      try {
        if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
          throw new Error('Tu navegador no permite leer el portapapeles. Pega el enlace manualmente.');
        }
        const clipboardText = (await navigator.clipboard.readText()).trim();
        if (!clipboardText) {
          setCoverExtractStatus('Tu portapapeles está vacío.', 'error');
          return;
        }
        let parsed;
        try {
          parsed = new URL(clipboardText);
          if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error();
        } catch {
          setCoverExtractStatus('El portapapeles no contiene un enlace HTTP o HTTPS válido.', 'error');
          return;
        }
        coverInput.value = parsed.toString();
        syncCoverUrlControls();
        coverInput.dispatchEvent(new Event('input', { bubbles: true }));
        setCoverExtractStatus('Enlace pegado. Buscando imágenes…', 'loading');
      } catch (error) {
        setCoverExtractStatus(error.message || 'No se pudo leer el portapapeles.', 'error');
      }
    });

    coverClearUrlButton.addEventListener('click', clearCoverUrl);

    function setCoverExtractStatus(message, state) {
      coverExtractStatus.textContent = message;
      coverExtractStatus.className = 'admin-cover-extract-status' + (state ? ' is-' + state : '');
    }

    function clearCoverExtractResults() {
      coverExtractResults.replaceChildren();
      coverExtractResults.classList.remove('is-visible');
    }

    function selectCoverImage(imageUrl, button) {
      applyingExtractedCover = true;
      coverInput.value = imageUrl;
      coverInput.dispatchEvent(new Event('input', { bubbles: true }));
      applyingExtractedCover = false;
      coverExtractResults.querySelectorAll('.admin-cover-choice').forEach((item) => item.classList.remove('is-selected'));
      button.classList.add('is-selected');
      setCoverExtractStatus('Imagen seleccionada y aplicada.', 'success');
    }

    function renderCoverImageChoices(images) {
      clearCoverExtractResults();
      const validImages = Array.isArray(images) ? images.filter((item) =>
        item && typeof item.url === 'string' && /^https?:\/\//i.test(item.url)
      ) : [];
      if (!validImages.length) {
        setCoverExtractStatus('No se encontraron imágenes en esa página.', 'error');
        return;
      }

      const fragment = document.createDocumentFragment();
      validImages.forEach((item, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'admin-cover-choice';
        button.title = item.alt || item.source || 'Imagen encontrada';

        const image = document.createElement('img');
        image.src = item.url;
        image.alt = item.alt || 'Imagen extraída';
        image.loading = 'lazy';
        image.referrerPolicy = 'no-referrer';
        image.addEventListener('error', () => button.remove(), { once: true });

        const caption = document.createElement('span');
        caption.textContent = (item.source || 'Imagen') + ' · ' + (index + 1);

        button.append(image, caption);
        button.addEventListener('click', () => selectCoverImage(item.url, button));
        fragment.append(button);
      });

      coverExtractResults.append(fragment);
      coverExtractResults.classList.add('is-visible');
      setCoverExtractStatus(validImages.length + ' imágenes encontradas. Selecciona la que quieras usar.', 'success');
    }

    async function extractCoverImagesFromPage() {
      const sourceUrl = coverInput.value.trim();
      if (!sourceUrl) return;
      let parsed;
      try {
        parsed = new URL(sourceUrl);
        if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error();
      } catch {
        setCoverExtractStatus('Introduce un enlace válido.', 'error');
        return;
      }

      const requestId = ++coverExtractRequest;
      clearCoverExtractResults();
      setCoverExtractStatus('Buscando imágenes en la página…', 'loading');
      try {
        const response = await fetch(`${API_URL}/api/admin/extract-image`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`
          },
          body: JSON.stringify({ url: sourceUrl })
        });
        if (response.status === 401) {
          alert('Sesión expirada. Por favor vuelve a iniciar sesión.');
          handleLogout();
          return;
        }
        const result = await response.json();
        if (!response.ok || !result.success || !Array.isArray(result.images)) {
          throw new Error(result.error || 'No se encontraron imágenes en ese enlace.');
        }
        if (requestId !== coverExtractRequest || coverInput.value.trim() !== sourceUrl) return;
        renderCoverImageChoices(result.images);
      } catch (error) {
        if (requestId === coverExtractRequest && coverInput.value.trim() === sourceUrl) {
          setCoverExtractStatus(error.message || 'No se pudieron extraer las imágenes.', 'error');
        }
      }
    }

    function scheduleCoverImageExtraction(delay) {
      if (applyingExtractedCover) return;
      clearTimeout(coverExtractTimer);
      coverExtractRequest++;
      if (!coverInput.value.trim()) {
        clearCoverExtractResults();
        setCoverExtractStatus('', '');
        return;
      }
      coverExtractTimer = setTimeout(extractCoverImagesFromPage, delay);
    }

    coverInput.addEventListener('input', () => {
      syncCoverUrlControls();
      scheduleCoverImageExtraction(900);
    });
    coverInput.addEventListener('blur', () => scheduleCoverImageExtraction(0));
    syncCoverUrlControls();
    bindImagePreview('repoLogoUrl','repoLogoPreview','repoLogoPreviewImage');
    bindImagePreview('repoBannerUrl','repoBannerPreview','repoBannerPreviewImage');
    refreshAdminIcons();

    // Comprobar estado de sesión
    if (authToken) {
      showDashboard();
    }

    // Manejador de Login
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      loginError.classList.add('hidden');
      
      const username = document.getElementById('loginUser').value.trim();
      const password = document.getElementById('loginPass').value;
      const loginBtn = document.getElementById('loginBtn');

      loginBtn.disabled = true;
      loginBtn.innerHTML = '<i data-lucide="loader-circle"></i> Autenticando...';

      try {
        const res = await fetch(`${API_URL}/api/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password })
        });
        const data = await res.json();

        if (res.ok && data.success) {
          authToken = data.token;
          localStorage.setItem('adminToken', authToken);
          showDashboard();
        } else {
          loginError.textContent = data.error || 'Credenciales incorrectas';
          loginError.classList.remove('hidden');
        }
      } catch (err) {
        loginError.textContent = 'Error de conexión con el servidor backend';
        loginError.classList.remove('hidden');
      } finally {
        loginBtn.disabled = false;
        loginBtn.innerHTML = '<i data-lucide="log-in"></i> Iniciar Sesión';
      }
    });

    // Menú de cuenta administrativa: avatar, desplegable y cierre de sesión.
    const adminAvatarBtn = document.getElementById('adminAvatarBtn');
    const adminAvatarMenu = document.getElementById('adminAvatarMenu');
    const adminAccountMenu = document.getElementById('adminAccountMenu');
    function setAdminAccountMenuOpen(open) {
      adminAccountMenu?.classList.toggle('is-open', open);
      adminAvatarBtn?.setAttribute('aria-expanded', String(open));
      adminAvatarMenu?.setAttribute('aria-hidden', String(!open));
    }
    adminAvatarBtn?.addEventListener('click', event => {
      event.stopPropagation();
      setAdminAccountMenuOpen(!adminAccountMenu?.classList.contains('is-open'));
    });
    adminAvatarMenu?.addEventListener('click', event => event.stopPropagation());
    document.addEventListener('click', event => {
      if (adminAccountMenu && !adminAccountMenu.contains(event.target)) setAdminAccountMenuOpen(false);
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') setAdminAccountMenuOpen(false);
    });
    logoutBtn?.addEventListener('click', handleLogout);

    async function handleLogout() {
      setAdminAccountMenuOpen(false);
      const tokenToRevoke = authToken;
      if (tokenToRevoke) {
        try {
          const response = await fetch(`${API_URL}/api/admin/logout`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${tokenToRevoke}`, Accept: 'application/json' },
            keepalive: true
          });
          const result = await response.json().catch(() => null);
          if (!response.ok || !result?.success) {
            throw new Error(result?.error || `No se pudo revocar la sesión (HTTP ${response.status}).`);
          }
        } catch (error) {
          console.error('No se pudo confirmar la revocación de la sesión administrativa:', error);
          alert('No se pudo cerrar la sesión de forma segura porque el servidor no confirmó la revocación. Comprueba tu conexión e inténtalo de nuevo.');
          return;
        }
      }
      localStorage.removeItem('adminToken');
      authToken = null;
      dashboardSection.classList.add('hidden');
      loginSection.classList.remove('hidden');
      loginForm.reset();
    }

    function showDashboard() {
      loginSection.classList.add('hidden');
      dashboardSection.classList.remove('hidden');
      loadManageItems(document.getElementById('manageTypeSelect').value || 'posts');
    }

    // Menú lateral plegable y adaptado a pantallas táctiles.
    const adminWorkspace=document.querySelector('.admin-workspace');
    const adminSidebarToggle=document.getElementById('adminSidebarToggle');
    const adminSidebarCollapse=document.getElementById('adminSidebarCollapse');
    function setAdminSidebarOpen(open){if(!adminWorkspace)return;adminWorkspace.classList.toggle('is-sidebar-open',open);adminSidebarToggle?.setAttribute('aria-expanded',String(open));}
    adminSidebarToggle?.addEventListener('click',()=>{if(window.matchMedia('(max-width: 900px)').matches)setAdminSidebarOpen(!adminWorkspace?.classList.contains('is-sidebar-open'));else {const collapsed=adminWorkspace?.classList.toggle('is-sidebar-collapsed');adminSidebarCollapse?.setAttribute('aria-expanded',String(!collapsed));}});
    adminSidebarCollapse?.addEventListener('click',()=>{if(window.matchMedia('(max-width: 900px)').matches)setAdminSidebarOpen(false);else {const collapsed=adminWorkspace?.classList.toggle('is-sidebar-collapsed');adminSidebarCollapse?.setAttribute('aria-expanded',String(!collapsed));}});
    document.addEventListener('keydown',event=>{if(event.key==='Escape')setAdminSidebarOpen(false);});
    document.addEventListener('click',event=>{if(!window.matchMedia('(max-width: 900px)').matches||!adminWorkspace?.classList.contains('is-sidebar-open'))return;if(!event.target.closest('.admin-sidebar')&&!event.target.closest('#adminSidebarToggle'))setAdminSidebarOpen(false);});

    // Manejo de Tabs
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        if(window.matchMedia('(max-width: 900px)').matches)setAdminSidebarOpen(false);

        const tab = btn.getAttribute('data-tab');
        document.getElementById('tabCreate').classList.toggle('hidden', tab !== 'create');
        document.getElementById('tabManage').classList.toggle('hidden', tab !== 'manage');
        document.getElementById('tabSources').classList.toggle('hidden', tab !== 'sources');
        document.getElementById('tabTaxonomy').classList.toggle('hidden', tab !== 'taxonomy');
        document.getElementById('tabReports').classList.toggle('hidden', tab !== 'reports');
        document.getElementById('tabMaintenance').classList.toggle('hidden', tab !== 'maintenance');
        if (tab === 'sources') loadNewsSources();
        if (tab === 'taxonomy') loadTaxonomy();
        if (tab === 'reports') loadRepoReports();
        if (tab === 'reports') { loadAdminTickets(); loadAdminNotices(); }
        if (tab === 'maintenance') loadMaintenanceStorage();
      });
    });

    // Gestor de reportes enviados desde el previsualizador de Repositorios.
    const repoReportsList = document.getElementById('repoReportsList');
    const repoReportsStatus = document.getElementById('repoReportsStatus');
    const repoReportsCount = document.getElementById('repoReportsCount');
    const repoReportsMessage = document.getElementById('repoReportsStatusMessage');

    async function loadRepoReports() {
      if (!repoReportsList) return;
      repoReportsList.innerHTML = '<p class="admin-helper">Cargando reportes…</p>';
      try {
        const query = repoReportsStatus?.value ? '?status=' + encodeURIComponent(repoReportsStatus.value) : '';
        const response = await fetch(`${API_URL}/api/admin/repo-reports${query}`, {
          headers: { Accept: 'application/json', Authorization: `Bearer ${authToken}` }
        });
        if (response.status === 401) { handleLogout(); return; }
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.error || 'No se pudieron cargar los reportes.');
        const items = Array.isArray(data.items) ? data.items : [];
        const reasonLabels = { incorrect_info: 'Información incorrecta', broken_link: 'Enlace roto', security: 'Seguridad', other: 'Otro' };
        const statusLabels = { open: 'Pendiente', reviewing: 'En revisión', resolved: 'Resuelto', dismissed: 'Descartado' };
        repoReportsCount.textContent = items.length + ' reportes';
        repoReportsList.innerHTML = items.length ? items.map(item => `
          <article class="admin-taxonomy-item repo-report-item" data-report-id="${escapeHtml(item.id)}">
            <div class="repo-report-main">
              <strong>${escapeHtml(item.repo_title || 'Repositorio')}</strong>
              <span class="repo-report-meta">${escapeHtml(reasonLabels[item.reason] || item.reason)} · ${escapeHtml(new Date(item.created_at).toLocaleString('es-MX'))}</span>
              <p>${escapeHtml(item.details || '')}</p>
              <code>Repositorio: ${escapeHtml(item.repo_id)} · Discord: ${escapeHtml(item.discord_id)}</code>
            </div>
            <label class="repo-report-status-field">Estado
              <select class="form-select" data-report-status>
                <option value="open" ${item.status === 'open' ? 'selected' : ''}>Pendiente</option>
                <option value="reviewing" ${item.status === 'reviewing' ? 'selected' : ''}>En revisión</option>
                <option value="resolved" ${item.status === 'resolved' ? 'selected' : ''}>Resuelto</option>
                <option value="dismissed" ${item.status === 'dismissed' ? 'selected' : ''}>Descartado</option>
              </select>
            </label>
            <button type="button" class="admin-tool-btn repo-report-ticket" data-report-ticket data-ticket-id="${escapeHtml(item.ticket_id || '')}">${item.ticket_id ? (item.ticket_status === 'open' ? 'Ver ticket abierto' : 'Ver ticket cerrado') : 'Abrir ticket'}</button>
            <button type="button" class="admin-tool-btn repo-report-delete" data-report-delete aria-label="Eliminar reporte">
              <i data-lucide="trash-2" aria-hidden="true"></i> Eliminar
            </button>
          </article>`).join('') : '<p class="admin-helper">No hay reportes en este filtro.</p>';
        repoReportsList.querySelectorAll('[data-report-ticket]').forEach(button => {
          button.addEventListener('click', async () => {
            const card=button.closest('[data-report-id]');
            const reportId=card?.dataset.reportId;
            let ticketId=button.dataset.ticketId;
            if(!ticketId) {
              const opening=window.prompt('Escribe el mensaje inicial que recibirá el usuario en su ticket:');
              if(!opening || !opening.trim()) return;
              button.disabled=true;
              try {
                const response=await fetch(`${API_URL}/api/admin/repo-reports/${encodeURIComponent(reportId)}/ticket`,{
                  method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${authToken}`},body:JSON.stringify({message:opening.trim()})
                });
                const data=await response.json().catch(()=>({}));
                if(response.status===401){handleLogout();return;}
                if(!response.ok||!data.success) throw new Error(data.error||'No se pudo abrir el ticket.');
                ticketId=data.ticketId;
                if(repoReportsMessage) repoReportsMessage.textContent='Ticket abierto y notificación enviada al usuario.';
                await loadRepoReports();
                await loadAdminTickets();
              } catch(error) { if(repoReportsMessage) repoReportsMessage.textContent=error.message; }
              finally { button.disabled=false; }
            }
            if(ticketId) await openAdminTicket(ticketId);
          });
        });
        repoReportsList.querySelectorAll('[data-report-delete]').forEach(button => {
          button.addEventListener('click', async () => {
            const card = button.closest('[data-report-id]');
            const reportId = card?.dataset.reportId;
            if (!reportId || !window.confirm('¿Eliminar definitivamente este reporte? Esta acción no se puede deshacer.')) return;
            button.disabled = true;
            try {
              const response = await fetch(`${API_URL}/api/admin/repo-reports/${encodeURIComponent(reportId)}`, {
                method: 'DELETE',
                headers: { Accept: 'application/json', Authorization: `Bearer ${authToken}` }
              });
              const data = await response.json().catch(() => ({}));
              if (response.status === 401) { handleLogout(); return; }
              if (!response.ok || !data.success) throw new Error(data.error || 'No se pudo eliminar el reporte.');
              if (repoReportsMessage) repoReportsMessage.textContent = 'Reporte eliminado de la base de datos.';
              await loadRepoReports();
            } catch (error) {
              if (repoReportsMessage) repoReportsMessage.textContent = error.message;
              button.disabled = false;
            }
          });
        });
        repoReportsList.querySelectorAll('[data-report-status]').forEach(select => {
          select.addEventListener('change', async () => {
            const item = items.find(entry => entry.id === select.closest('[data-report-id]')?.dataset.reportId);
            if (!item) return;
            select.disabled = true;
            try {
              const response = await fetch(`${API_URL}/api/admin/repo-reports/${encodeURIComponent(item.id)}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
                body: JSON.stringify({ status: select.value })
              });
              const data = await response.json();
              if (response.status === 401) { handleLogout(); return; }
              if (!response.ok || !data.success) throw new Error(data.error || 'No se pudo actualizar el reporte.');
              if (repoReportsMessage) repoReportsMessage.textContent = 'Estado del reporte actualizado.';
            } catch (error) {
              if (repoReportsMessage) repoReportsMessage.textContent = error.message;
              await loadRepoReports();
            } finally {
              select.disabled = false;
            }
          });
        });
        refreshAdminIcons();
      } catch (error) {
        repoReportsList.innerHTML = '<p class="admin-helper">No se pudieron cargar los reportes.</p>';
        if (repoReportsMessage) repoReportsMessage.textContent = error.message;
      }
    }


    let activeAdminTicketId='';
    function adminTicketIdentity(profile) {
      const id=String(profile.discord_id||'');
      const username=String(profile.discord_username||'').trim();
      const displayName=String(profile.discord_global_name||username||'Usuario de Discord').trim();
      let avatarUrl='';
      if (/^\d{17,20}$/.test(id) && /^[a-f0-9]{32}$/i.test(String(profile.discord_avatar||''))) {
        avatarUrl=`https://cdn.discordapp.com/avatars/${id}/${profile.discord_avatar}.png?size=96`;
      } else if (/^\d{17,20}$/.test(id)) {
        try { avatarUrl=`https://cdn.discordapp.com/embed/avatars/${(BigInt(id)>>22n)%6n}.png`; } catch(error) {}
      }
      const avatar=avatarUrl
        ? `<img class="admin-ticket-user-avatar" src="${escapeHtml(avatarUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
        : '<span class="admin-ticket-user-avatar admin-ticket-user-avatar-fallback"><i data-lucide="user-round"></i></span>';
      return {name:displayName,username:username||id||'sin usuario',avatar};
    }
    async function loadAdminTickets() {
      const list=document.getElementById('adminTicketsList');
      if(!list) return;
      list.innerHTML='<p class="admin-helper">Cargando tickets…</p>';
      try {
        const response=await fetch(`${API_URL}/api/admin/tickets`,{headers:{Accept:'application/json',Authorization:`Bearer ${authToken}`}});
        const data=await response.json().catch(()=>({}));
        if(response.status===401){handleLogout();return;}
        if(!response.ok||!data.success) throw new Error(data.error||'No se pudieron cargar los tickets.');
        const items=Array.isArray(data.items)?data.items:[];
        list.innerHTML=items.length?items.map(item=>{
          const identity=adminTicketIdentity(item);
          return `
          <article class="admin-taxonomy-item admin-ticket-row">
            <div class="admin-ticket-row-main">
              <div class="admin-ticket-userline">${identity.avatar}<span><strong>${escapeHtml(identity.name)}</strong><small>@${escapeHtml(identity.username)}</small></span></div>
              <strong class="admin-ticket-subject">${escapeHtml(item.subject||item.repo_title||'Ticket')} ${item.status==='open'&&item.last_sender==='user'?'<span class="admin-ticket-new-message">Nuevo mensaje</span>':''}</strong>
              <span class="repo-report-meta">${escapeHtml(item.repo_title||'Reporte eliminado')} · Ticket de @${escapeHtml(identity.username)} · ${item.status==='open'?'Abierto':'Cerrado'}</span><p>${escapeHtml(item.last_message||'Conversación eliminada')}</p>
            </div>
            <button type="button" class="admin-tool-btn" data-admin-ticket-open="${escapeHtml(item.id)}">Ver conversación</button>
          </article>`;
        }).join(''):'<p class="admin-helper">Todavía no hay tickets.</p>';
        list.querySelectorAll('[data-admin-ticket-open]').forEach(button=>button.addEventListener('click',()=>openAdminTicket(button.dataset.adminTicketOpen)));
        refreshAdminIcons();
      } catch(error) { list.innerHTML='<p class="admin-helper">'+escapeHtml(error.message)+'</p>'; }
    }
    let adminTicketPollTimer=null, adminTicketPollBusy=false;
    function appendAdminTicketMessages(messages, forceBottom=false) {
      const list=document.getElementById('adminTicketMessages');
      if(!list) return;
      const nearBottom=list.scrollHeight-list.scrollTop-list.clientHeight<90;
      const known=new Set(Array.from(list.querySelectorAll('[data-ticket-message-id]')).map(node=>node.dataset.ticketMessageId));
      let added=0;
      if(!messages.length&&!list.children.length){list.innerHTML='<p class="admin-helper">El historial de conversación ya no está disponible.</p>';return;}
      list.querySelector('.admin-helper')?.remove();
      for(const message of messages) {
        if(!message.id||known.has(String(message.id))) continue;
        const fromUser=message.sender_type==='user';
        const article=document.createElement('article');
        article.className='bb-ticket-message '+(fromUser?'is-user':'is-admin');
        article.dataset.ticketMessageId=String(message.id);
        article.innerHTML='<span>'+(fromUser?'Tú':'Equipo Blogbaza')+'</span><p>'+escapeHtml(message.body)+'</p><time>'+escapeHtml(new Date(message.created_at).toLocaleString('es-MX'))+'</time>';
        list.appendChild(article);known.add(String(message.id));added++;
      }
      if(added&&(forceBottom||nearBottom))list.scrollTop=list.scrollHeight;
      return added;
    }
    async function pollAdminTicketMessages() {
      const dialog=document.getElementById('adminTicketDialog');
      if(!activeAdminTicketId||adminTicketPollBusy||document.visibilityState==='hidden'||!dialog?.open)return;
      const id=activeAdminTicketId;adminTicketPollBusy=true;
      try {
        const response=await fetch(`${API_URL}/api/admin/tickets/${encodeURIComponent(id)}`,{headers:{Accept:'application/json',Authorization:`Bearer ${authToken}`}});
        const data=await response.json().catch(()=>({}));
        if(response.status===401){handleLogout();return;}
        if(!response.ok||!data.success)throw new Error(data.error||'No se pudieron actualizar los mensajes.');
        if(activeAdminTicketId!==id||!dialog.open)return;
        appendAdminTicketMessages(data.messages||[]);
        document.getElementById('adminTicketTypingIndicator').hidden=!data.typing;
        const open=data.ticket.status==='open';
        const headerStatus=document.getElementById('adminTicketHeaderStatus');
        if(headerStatus){headerStatus.textContent=open?'Abierto':'Cerrado';headerStatus.classList.toggle('is-closed',!open);}
        document.getElementById('adminTicketReplyForm').hidden=!open;
        document.getElementById('adminTicketClose').hidden=!open;
        document.getElementById('adminTicketClosed').hidden=open;
      } catch(error) {
        const feedback=document.getElementById('adminTicketFeedback');
        if(feedback)feedback.textContent=error.message;
      } finally {adminTicketPollBusy=false;}
    }
    function startAdminTicketPolling() {
      if(adminTicketPollTimer)clearInterval(adminTicketPollTimer);
      adminTicketPollTimer=setInterval(pollAdminTicketMessages,3000);
    }
    async function openAdminTicket(id) {
      try {
        const response=await fetch(`${API_URL}/api/admin/tickets/${encodeURIComponent(id)}`,{headers:{Accept:'application/json',Authorization:`Bearer ${authToken}`}});
        const data=await response.json().catch(()=>({}));
        if(response.status===401){handleLogout();return;}
        if(!response.ok||!data.success) throw new Error(data.error||'No se pudo abrir el ticket.');
        activeAdminTicketId=id;
        document.getElementById('adminTicketTitle').textContent=data.ticket.subject||'Ticket';
        const headerStatus=document.getElementById('adminTicketHeaderStatus');
        if(headerStatus){headerStatus.textContent=data.ticket.status==='open'?'Abierto':'Cerrado';headerStatus.classList.toggle('is-closed',data.ticket.status!=='open');}
        const list=document.getElementById('adminTicketMessages');
        list.innerHTML='';
        appendAdminTicketMessages(data.messages||[],true);
        document.getElementById('adminTicketTypingIndicator').hidden=true;
        const open=data.ticket.status==='open';
        document.getElementById('adminTicketReplyForm').hidden=!open;
        document.getElementById('adminTicketClose').hidden=!open;
        document.getElementById('adminTicketClosed').hidden=open;
        const ticketDialog=document.getElementById('adminTicketDialog');
        if(!ticketDialog.open) ticketDialog.showModal();
        refreshAdminIcons();
        startAdminTicketPolling();
      } catch(error) { alert(error.message); }
    }
    let adminTypingHeartbeat=null,adminTypingStopTimer=null,adminTypingActive=false;
    async function setAdminTyping(typing) {
      if(!activeAdminTicketId)return;
      try{await fetch(`${API_URL}/api/admin/tickets/${encodeURIComponent(activeAdminTicketId)}/typing`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${authToken}`},body:JSON.stringify({typing})});}catch{}
    }
    function stopAdminTyping() {
      if(adminTypingHeartbeat){clearInterval(adminTypingHeartbeat);adminTypingHeartbeat=null;}
      if(adminTypingStopTimer){clearTimeout(adminTypingStopTimer);adminTypingStopTimer=null;}
      if(adminTypingActive){adminTypingActive=false;setAdminTyping(false);}
    }
    function updateAdminTyping() {
      const field=document.getElementById('adminTicketReply');
      if(!activeAdminTicketId||!document.getElementById('adminTicketDialog')?.open||!field)return;
      if(field.value.trim()) {
        if(!adminTypingActive){adminTypingActive=true;setAdminTyping(true);}
        if(adminTypingHeartbeat)clearInterval(adminTypingHeartbeat);
        adminTypingHeartbeat=setInterval(()=>{if(adminTypingActive)setAdminTyping(true);},3000);
        if(adminTypingStopTimer)clearTimeout(adminTypingStopTimer);
        adminTypingStopTimer=setTimeout(stopAdminTyping,3800);
      } else stopAdminTyping();
    }
    document.getElementById('adminTicketReply')?.addEventListener('input',updateAdminTyping);
    document.getElementById('adminTicketDialog')?.addEventListener('close',()=>{stopAdminTyping();document.getElementById('adminTicketTypingIndicator').hidden=true;if(adminTicketPollTimer){clearInterval(adminTicketPollTimer);adminTicketPollTimer=null;}activeAdminTicketId='';});
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')pollAdminTicketMessages();});
    document.getElementById('adminTicketDialogClose')?.addEventListener('click',()=>document.getElementById('adminTicketDialog').close());
    document.getElementById('adminTicketReplyForm')?.addEventListener('submit',async event=>{
      event.preventDefault();
      const field=document.getElementById('adminTicketReply'),button=document.getElementById('adminTicketSend'),message=field.value.trim();
      if(!activeAdminTicketId||!message)return;
      stopAdminTyping();
      button.disabled=true;
      try {
        const response=await fetch(`${API_URL}/api/admin/tickets/${encodeURIComponent(activeAdminTicketId)}/messages`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${authToken}`},body:JSON.stringify({message})});
        const data=await response.json().catch(()=>({}));
        if(response.status===401){handleLogout();return;}
        if(!response.ok||!data.success)throw new Error(data.error||'No se pudo enviar la respuesta.');
        field.value='';
        document.getElementById('adminTicketFeedback').textContent='';
        await openAdminTicket(activeAdminTicketId);await loadAdminTickets();
      } catch(error){document.getElementById('adminTicketFeedback').textContent=error.message;}
      finally{button.disabled=false;}
    });
    document.getElementById('adminTicketClose')?.addEventListener('click',async()=>{
      if(!activeAdminTicketId||!window.confirm('Al cerrar el ticket se eliminarán todos sus mensajes y notificaciones vinculadas. ¿Continuar?'))return;
      const button=document.getElementById('adminTicketClose');button.disabled=true;
      try {
        const response=await fetch(`${API_URL}/api/admin/tickets/${encodeURIComponent(activeAdminTicketId)}/close`,{method:'POST',headers:{Authorization:`Bearer ${authToken}`}});
        const data=await response.json().catch(()=>({}));
        if(response.status===401){handleLogout();return;}
        if(!response.ok||!data.success)throw new Error(data.error||'No se pudo cerrar el ticket.');
        document.getElementById('adminTicketDialog').close();
        await loadAdminTickets();await loadRepoReports();
      } catch(error){document.getElementById('adminTicketFeedback').textContent=error.message;}
      finally{button.disabled=false;}
    });
    document.getElementById('adminTicketsRefresh')?.addEventListener('click',loadAdminTickets);
    // Vista previa y contadores del publicador de avisos; no modifica el flujo de publicación.
    const noticeTitleField=document.getElementById('adminNoticeTitle'),noticeMessageField=document.getElementById('adminNoticeMessage'),noticeUrlField=document.getElementById('adminNoticeUrl'),noticeExpiryField=document.getElementById('adminNoticeExpiry');
    function updateAdminNoticePreview(){
      const title=noticeTitleField?.value.trim()||'Título del aviso',message=noticeMessageField?.value.trim()||'Aquí aparecerá el mensaje completo del aviso conforme lo escribas.';
      const titleCount=document.getElementById('adminNoticeTitleCount'),messageCount=document.getElementById('adminNoticeMessageCount');
      const previewTitle=document.getElementById('adminNoticePreviewTitle'),previewMessage=document.getElementById('adminNoticePreviewMessage'),previewUrl=document.getElementById('adminNoticePreviewUrl'),previewExpiry=document.getElementById('adminNoticePreviewExpiry');
      if(titleCount)titleCount.textContent=(noticeTitleField?.value.length||0)+'/120';if(messageCount)messageCount.textContent=(noticeMessageField?.value.length||0)+'/1500';
      if(previewTitle)previewTitle.textContent=title;if(previewMessage)previewMessage.textContent=message;if(previewExpiry)previewExpiry.textContent='Vigencia: '+(noticeExpiryField?.value||30)+' días';
      if(previewUrl){const raw=(noticeUrlField?.value||'').trim();let safe='';if(raw.startsWith('/')&&!raw.startsWith('//'))safe=raw;else if(raw){try{const parsed=new URL(raw);if(parsed.protocol==='https:'&&!parsed.username&&!parsed.password)safe=parsed.href;}catch(error){}}
        previewUrl.hidden=!safe;if(safe)previewUrl.href=safe;else previewUrl.removeAttribute('href');}
    }
    [noticeTitleField,noticeMessageField,noticeUrlField,noticeExpiryField].forEach(field=>field?.addEventListener('input',updateAdminNoticePreview));
    noticeExpiryField?.addEventListener('change',updateAdminNoticePreview);updateAdminNoticePreview();
    const noticePreviewDialog=document.getElementById('adminNoticePreviewDialog');
    document.getElementById('adminNoticePreviewOpen')?.addEventListener('click',()=>{
      updateAdminNoticePreview();
      if(noticePreviewDialog&&!noticePreviewDialog.open)noticePreviewDialog.showModal();
      refreshAdminIcons();
    });
    document.getElementById('adminNoticePreviewClose')?.addEventListener('click',()=>{if(noticePreviewDialog?.open)noticePreviewDialog.close();});
    noticePreviewDialog?.addEventListener('click',event=>{if(event.target===noticePreviewDialog)noticePreviewDialog.close();});


    document.getElementById('adminNoticeForm')?.addEventListener('submit',async event=>{
      event.preventDefault();
      const form=event.currentTarget,button=document.getElementById('adminNoticeSubmit'),status=document.getElementById('adminNoticeStatus');
      button.disabled=true;status.textContent='Publicando aviso…';
      try {
        const response=await fetch(`${API_URL}/api/admin/notices`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${authToken}`},body:JSON.stringify({title:document.getElementById('adminNoticeTitle').value,message:document.getElementById('adminNoticeMessage').value,url:document.getElementById('adminNoticeUrl').value,expiresInDays:Number(document.getElementById('adminNoticeExpiry').value)})});
        const data=await response.json().catch(()=>({}));
        if(response.status===401){handleLogout();return;}
        if(!response.ok||!data.success)throw new Error(data.error||'No se pudo publicar el aviso.');
        status.textContent='Aviso publicado para '+data.recipients+' cuentas de Discord.';
        form.reset();updateAdminNoticePreview();await loadAdminNotices();
      } catch(error){status.textContent=error.message;}
      finally{button.disabled=false;}
    });
    async function loadAdminNotices() {
      const list=document.getElementById('adminNoticeHistory');if(!list)return;
      try {
        const response=await fetch(`${API_URL}/api/admin/notices`,{headers:{Accept:'application/json',Authorization:`Bearer ${authToken}`}});
        const data=await response.json().catch(()=>({}));
        if(response.status===401){handleLogout();return;}
        if(!response.ok||!data.success)throw new Error(data.error||'No se pudo cargar el historial.');
        const items=data.items||[];
        list.innerHTML=items.length?items.map(item=>`
          <article class="admin-taxonomy-item admin-notice-row"><div><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.message)}</p><span class="repo-report-meta">Vence: ${escapeHtml(new Date(item.expires_at).toLocaleDateString('es-MX'))}</span></div><button type="button" class="admin-tool-btn repo-report-delete" data-notice-delete="${escapeHtml(item.id)}">Eliminar</button></article>`).join(''):'<p class="admin-helper">No hay avisos publicados.</p>';
        list.querySelectorAll('[data-notice-delete]').forEach(button=>button.addEventListener('click',async()=>{
          if(!window.confirm('¿Eliminar este aviso del historial y de las bandejas de usuarios?'))return;
          button.disabled=true;
          try {
            const res=await fetch(`${API_URL}/api/admin/notices/${encodeURIComponent(button.dataset.noticeDelete)}`,{method:'DELETE',headers:{Authorization:`Bearer ${authToken}`}});
            const payload=await res.json().catch(()=>({}));
            if(res.status===401){handleLogout();return;}
            if(!res.ok||!payload.success)throw new Error(payload.error||'No se pudo eliminar el aviso.');
            await loadAdminNotices();
          } catch(error){document.getElementById('adminNoticeStatus').textContent=error.message;button.disabled=false;}
        }));
      } catch(error){list.innerHTML='<p class="admin-helper">'+escapeHtml(error.message)+'</p>';}
    }

    repoReportsStatus?.addEventListener('change', loadRepoReports);
    document.getElementById('repoReportsRefresh')?.addEventListener('click',loadAdminTickets);
    document.getElementById('repoReportsRefresh')?.addEventListener('click',loadAdminNotices);
    document.getElementById('repoReportsRefresh')?.addEventListener('click', loadRepoReports);

    // Herramientas de mantenimiento de Cloudflare D1 y caché CDN.
    const maintenanceStorageStatus = document.getElementById('maintenanceStorageStatus');
    const maintenanceActionStatus = document.getElementById('maintenanceActionStatus');
    function formatStorageBytes(value) {
      const bytes = Math.max(0, Number(value) || 0);
      if (bytes < 1024) return bytes + ' B';
      const units = ['KB', 'MB', 'GB', 'TB'];
      let size = bytes / 1024, unit = 0;
      while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit++; }
      return size.toFixed(2) + ' ' + units[unit];
    }
    async function loadMaintenanceStorage() {
      const size = document.getElementById('maintenanceDbSize');
      const name = document.getElementById('maintenanceDbName');
      const measured = document.getElementById('maintenanceMeasuredAt');
      const cacheButton = document.getElementById('maintenancePurgeCache');
      const cacheStatus = document.getElementById('maintenanceCacheStatus');
      if (cacheButton) { cacheButton.disabled = true; cacheButton.textContent = 'Comprobando purga…'; }
      if (size) size.textContent = 'Consultando…';
      try {
        const response = await fetch(`${API_URL}/api/admin/maintenance/storage`, {
          headers: { Accept: 'application/json', Authorization: `Bearer ${authToken}` }
        });
        const data = await response.json().catch(() => ({}));
        if (response.status === 401) { handleLogout(); return; }
        if (!response.ok || !data.success) throw new Error(data.error || 'No se pudo consultar el almacenamiento D1.');
        if (size) size.textContent = formatStorageBytes(data.sizeBytes);
        if (name) name.textContent = data.database || 'D1';
        if (measured) measured.textContent = new Date(data.measuredAt).toLocaleTimeString('es-MX');
        if (maintenanceStorageStatus) maintenanceStorageStatus.textContent = 'Tamaño reportado por la API de Cloudflare. La cifra puede actualizarse con unos minutos de retraso.';
        if (cacheButton) {
          cacheButton.disabled = !data.cachePurgeAvailable;
          cacheButton.innerHTML = data.cachePurgeAvailable ? '<i data-lucide="trash-2"></i> Purgar caché del sitio' : '<i data-lucide="ban"></i> Purga no disponible';
          if (window.lucide) lucide.createIcons();
        }
        if (cacheStatus) cacheStatus.textContent = data.cachePurgeAvailable
          ? 'La purga está configurada para una zona DNS de Cloudflare.'
          : 'Blogbaza utiliza dominios gratuitos pages.dev y workers.dev, sin una zona DNS propia. La purga global por Zone ID no está disponible; no necesitas crear ese token por ahora.';
      } catch (error) {
        if (size) size.textContent = 'No disponible';
        if (name) name.textContent = '—';
        if (measured) measured.textContent = '—';
        if (cacheButton) { cacheButton.disabled = true; cacheButton.textContent = 'Purga no verificada'; }
        if (cacheStatus) cacheStatus.textContent = 'No se pudo verificar la configuración de caché. La acción permanece deshabilitada por seguridad.';
        if (maintenanceStorageStatus) maintenanceStorageStatus.textContent = error.message;
      }
    }
    document.getElementById('maintenanceRefresh')?.addEventListener('click', loadMaintenanceStorage);
    document.getElementById('maintenancePurgeCache')?.addEventListener('click', async event => {
      if (!window.confirm('¿Purgar toda la caché CDN de Cloudflare para el sitio? No elimina contenido ni datos de D1.')) return;
      const button = event.currentTarget;
      button.disabled = true;
      if (maintenanceActionStatus) maintenanceActionStatus.textContent = 'Solicitando purga de caché…';
      try {
        const response = await fetch(`${API_URL}/api/admin/maintenance/cache-purge`, {
          method: 'POST', headers: { Accept: 'application/json', Authorization: `Bearer ${authToken}` }
        });
        const data = await response.json().catch(() => ({}));
        if (response.status === 401) { handleLogout(); return; }
        if (!response.ok || !data.success) throw new Error(data.error || 'No se pudo purgar la caché.');
        if (maintenanceActionStatus) maintenanceActionStatus.textContent = data.message || 'Purga de caché solicitada correctamente.';
      } catch (error) {
        if (maintenanceActionStatus) maintenanceActionStatus.textContent = error.message;
      } finally { button.disabled = false; }
    });
    document.getElementById('maintenancePurgeReports')?.addEventListener('click', async event => {
      const days = Number(document.getElementById('maintenanceReportAge')?.value || 90);
      if (!window.confirm('Se eliminarán definitivamente los reportes resueltos o descartados con más de ' + days + ' días. ¿Continuar?')) return;
      const button = event.currentTarget;
      button.disabled = true;
      if (maintenanceActionStatus) maintenanceActionStatus.textContent = 'Limpiando reportes cerrados…';
      try {
        const response = await fetch(`${API_URL}/api/admin/maintenance/purge-reports`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify({ olderThanDays: days })
        });
        const data = await response.json().catch(() => ({}));
        if (response.status === 401) { handleLogout(); return; }
        if (!response.ok || !data.success) throw new Error(data.error || 'No se pudieron purgar los reportes.');
        if (maintenanceActionStatus) maintenanceActionStatus.textContent = 'Limpieza completada: ' + data.deleted + ' reportes eliminados.';
        await loadRepoReports();
      } catch (error) {
        if (maintenanceActionStatus) maintenanceActionStatus.textContent = error.message;
      } finally { button.disabled = false; }
    });

    // Gestor de categorías y etiquetas editoriales (Cloudflare D1).
    const taxonomyForm = document.getElementById('taxonomyForm');
    const taxonomyList = document.getElementById('taxonomyList');
    const taxonomyStatus = document.getElementById('taxonomyStatus');
    const taxonomySection = document.getElementById('taxonomySection');
    const taxonomyKind = document.getElementById('taxonomyKind');
    const taxonomyName = document.getElementById('taxonomyName');
    const taxonomyCount = document.getElementById('taxonomyCount');
    async function loadTaxonomy() {
      if (!taxonomyList) return;
      taxonomyList.innerHTML = '<p class="admin-helper">Consultando catálogo…</p>';
      try {
        const params = new URLSearchParams({section:taxonomySection.value});
        if (taxonomyKind.value === 'api-category') params.set('kind','api-category');
        const response = await fetch(`${API_URL}/api/admin/taxonomy?${params}`, {headers:{Accept:'application/json',Authorization:`Bearer ${authToken}`}});
        if (response.status === 401) { handleLogout(); return; }
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.error || 'No se pudo cargar el catálogo.');
        const items = Array.isArray(data.items) ? data.items : [];
        taxonomyCount.textContent = items.length + ' elementos en ' + taxonomySection.selectedOptions[0].textContent;
        const groups = taxonomyKind.value === 'api-category' ? ['api-category'] : ['category','tag'];
        taxonomyList.innerHTML = groups.map(kind => {
          const group = items.filter(item => item.kind === kind);
          const isApiCategory = kind === 'api-category';
          const title = kind === 'category' ? 'Categorías' : kind === 'tag' ? 'Etiquetas' : 'Categorías de API';
          return `<section class="admin-taxonomy-group"><div class="admin-taxonomy-group-title"><strong>${title}</strong><span>${group.length}</span></div><div class="admin-taxonomy-items">${group.length ? group.map(item => `
            <div class="admin-taxonomy-item${isApiCategory ? ' admin-taxonomy-api-item' : ''}" data-taxonomy-id="${escapeHtml(item.id)}">
              <span class="admin-taxonomy-item-name">${escapeHtml(item.name)}</span>
              <code>${escapeHtml(item.slug)}</code>
              ${isApiCategory ? `<span class="admin-taxonomy-api-origin">Origen: ${taxonomySection.value === 'noticias' ? 'API / RSS' : 'catálogo API'}</span>` : `<div class="admin-taxonomy-actions">
                <button type="button" class="btn-action edit" data-taxonomy-edit="${escapeHtml(item.id)}" title="Renombrar"><i data-lucide="pencil"></i></button>
                <button type="button" class="btn-action delete" data-taxonomy-delete="${escapeHtml(item.id)}" title="Eliminar"><i data-lucide="trash-2"></i></button>
              </div>`}
            </div>`).join('') : '<p class="admin-helper">Todavía no hay elementos de este tipo.</p>'}</div></section>`;
        }).join('');
        taxonomyList.querySelectorAll('[data-taxonomy-edit]').forEach(button => button.addEventListener('click', async () => {
          const item = items.find(entry => entry.id === button.dataset.taxonomyEdit);
          if (!item) return;
          const nextName = prompt('Nuevo nombre:', item.name);
          if (nextName === null || !nextName.trim() || nextName.trim() === item.name) return;
          try {
            const result = await fetch(`${API_URL}/api/admin/taxonomy/${encodeURIComponent(item.id)}`, {method:'PUT',headers:{'Content-Type':'application/json',Authorization:`Bearer ${authToken}`},body:JSON.stringify({name:nextName.trim()})});
            const payload = await result.json();
            if (!result.ok || !payload.success) throw new Error(payload.error || 'No se pudo renombrar.');
            taxonomyStatus.textContent = 'Nombre actualizado. Las publicaciones existentes conservan sus valores originales.';
            await loadTaxonomy();
          } catch(error) { taxonomyStatus.textContent = error.message; }
        }));
        taxonomyList.querySelectorAll('[data-taxonomy-delete]').forEach(button => button.addEventListener('click', async () => {
          const item = items.find(entry => entry.id === button.dataset.taxonomyDelete);
          if (!item || !confirm('¿Eliminar "'+item.name+'" del catálogo? Las publicaciones existentes no se borrarán ni cambiarán.')) return;
          try {
            const result = await fetch(`${API_URL}/api/admin/taxonomy/${encodeURIComponent(item.id)}`, {method:'DELETE',headers:{Authorization:`Bearer ${authToken}`}});
            const payload = await result.json();
            if (!result.ok || !payload.success) throw new Error(payload.error || 'No se pudo eliminar.');
            taxonomyStatus.textContent = 'Elemento eliminado del catálogo. Los registros históricos permanecen intactos.';
            await loadTaxonomy();
          } catch(error) { taxonomyStatus.textContent = error.message; }
        }));
        refreshAdminIcons();
      } catch(error) {
        taxonomyList.innerHTML = '<p class="admin-helper">No se pudo cargar el catálogo.</p>';
        taxonomyStatus.textContent = error.message || 'Error al consultar categorías.';
      }
    }
    taxonomyForm?.addEventListener('submit', async event => {
      event.preventDefault();
      const submit = document.getElementById('taxonomySubmit');
      if (taxonomyKind.value === 'api-category' || !taxonomyName.value.trim()) return;
      submit.disabled = true;
      taxonomyStatus.textContent = 'Guardando elemento…';
      try {
        const response = await fetch(`${API_URL}/api/admin/taxonomy`, {method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${authToken}`},body:JSON.stringify({section:taxonomySection.value,kind:taxonomyKind.value,name:taxonomyName.value.trim()})});
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.error || 'No se pudo guardar.');
        taxonomyName.value = '';
        taxonomyStatus.textContent = 'Elemento agregado correctamente.';
        await loadTaxonomy();
      } catch(error) { taxonomyStatus.textContent = error.message || 'Error al guardar.'; }
      finally { submit.disabled = false; }
    });
    function updateTaxonomyKindControls() {
      const apiOption = [...taxonomyKind.options].find(option => option.value === 'api-category');
      if (apiOption) apiOption.hidden = !['noticias','repos'].includes(taxonomySection.value);
      if (taxonomyKind.value === 'api-category' && !['noticias','repos'].includes(taxonomySection.value)) taxonomyKind.value = 'category';
      const readOnlyApi = taxonomyKind.value === 'api-category';
      taxonomyName.disabled = readOnlyApi;
      document.getElementById('taxonomySubmit').disabled = readOnlyApi;
      taxonomyName.placeholder = readOnlyApi ? 'Las categorías se obtienen automáticamente del catálogo API / RSS' : 'Ej. Tutoriales, Xbox, Actualizaciones...';
      if (readOnlyApi) taxonomyStatus.textContent = taxonomySection.value === 'noticias' ? 'Estas categorías se detectan desde las noticias importadas y son de solo lectura.' : 'Estas categorías se obtienen directamente del catálogo API de Repositorios y son de solo lectura.';
    }
    taxonomySection?.addEventListener('change',() => { updateTaxonomyKindControls(); loadTaxonomy(); });
    taxonomyKind?.addEventListener('change',() => { updateTaxonomyKindControls(); loadTaxonomy(); });
    updateTaxonomyKindControls();
    document.getElementById('taxonomyRefresh')?.addEventListener('click',loadTaxonomy);

    // Gestor aislado de fuentes de noticias
    const newsSourcesList = document.getElementById('newsSourcesList');
    const newsSourcesStatus = document.getElementById('newsSourcesStatus');
    const addNewsSourceForm = document.getElementById('addNewsSourceForm');
    const syncNewsSourcesBtn = document.getElementById('syncNewsSourcesBtn');

    async function loadNewsSources() {
      if (!newsSourcesList) return;
      newsSourcesStatus.textContent = 'Consultando fuentes registradas…';
      try {
        const response = await fetch(`${API_URL}/api/admin/news-sources`, {
          headers: { 'Accept':'application/json', 'Authorization': `Bearer ${authToken}` }
        });
        if (response.status === 401) { handleLogout(); return; }
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.error || 'No se pudieron cargar las fuentes.');
        const items = Array.isArray(data.items) ? data.items : [];
        newsSourcesStatus.textContent = items.length + ' fuente(s) registradas.';
        newsSourcesList.innerHTML = items.map(source => {
          const isRss = String(source.platform || '').toLowerCase() === 'rss';
          const handle = escapeHtml(isRss ? 'RSS Feed' : '@' + source.handle);
          const feedUrlLabel = isRss ? escapeHtml(source.feed_url || '') : '';
          const name = escapeHtml(source.display_name || source.handle);
          const active = Number(source.active) === 1;
          const last = source.last_synced_at ? new Date(source.last_synced_at).toLocaleString('es-MX') : 'Pendiente';
          const error = source.last_error ? `<p style="margin:8px 0 0;color:#fca5a5;font-size:.82rem;">${escapeHtml(source.last_error)}</p>` : '';
          return `<article style="padding:16px;border:1px solid rgba(148,163,184,.18);border-radius:14px;background:rgba(15,23,42,.55);">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
              <div><strong style="display:block;color:#f8fafc;">${name}</strong><span style="color:#94a3b8;font-size:.85rem;">${handle} · ${isRss ? "RSS Feed" : "X / Twitter"}</span>${isRss ? `<span style="display:block;margin-top:4px;color:#64748b;font-size:.78rem;overflow-wrap:anywhere;">${feedUrlLabel}</span>` : ''}</div>
              <span style="font-size:.78rem;color:${active?'#4ade80':'#94a3b8'};">${active?'● Activa':'● Pausada'}</span>
            </div>
            <div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:12px;color:#94a3b8;font-size:.82rem;">
              <span>Importadas: ${Number(source.imported_count)||0}</span><span>Eliminadas en última limpieza: ${Number(source.last_deleted_count)||0}</span><span>Última sincronización: ${escapeHtml(last)}</span>${source.last_deleted_at ? `<span>Última eliminación: ${escapeHtml(new Date(source.last_deleted_at).toLocaleString('es-MX'))}</span>` : ''}
            </div>${error}
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;">
              <button type="button" class="btn-action" data-source-toggle="${escapeHtml(source.id)}" data-active="${active?'1':'0'}">${active?'Pausar':'Activar'}</button>
              <button type="button" class="btn-action" data-source-backfill="${escapeHtml(source.id)}">Publicar noticias anteriores</button>
              <button type="button" class="btn-action delete" data-source-delete="${escapeHtml(source.id)}">Eliminar fuente</button>
            </div>
          </article>`;
        }).join('') || '<p class="admin-helper">Todavía no hay fuentes registradas.</p>';
        newsSourcesList.querySelectorAll('[data-source-toggle]').forEach(button => button.addEventListener('click', async () => {
          const id = button.dataset.sourceToggle;
          const active = button.dataset.active !== '1';
          button.disabled = true;
          try {
            const response = await fetch(`${API_URL}/api/admin/news-sources/${encodeURIComponent(id)}`, {
              method:'PUT', headers:{'Content-Type':'application/json','Authorization':`Bearer ${authToken}`},
              body:JSON.stringify({active})
            });
            const result = await response.json();
            if (!response.ok || !result.success) throw new Error(result.error || 'No se pudo actualizar la fuente.');
            await loadNewsSources();
          } catch(error) { newsSourcesStatus.textContent = error.message; button.disabled = false; }
        }));
        newsSourcesList.querySelectorAll('[data-source-backfill]').forEach(button => button.addEventListener('click', async () => {
          const id = button.dataset.sourceBackfill;
          if (!confirm('¿Buscar e importar publicaciones anteriores disponibles de esta fuente? Las noticias que ya existen se omitirán.')) return;
          button.disabled = true;
          const originalText = button.textContent;
          button.textContent = 'Buscando anteriores…';
          newsSourcesStatus.textContent = 'Recuperando publicaciones anteriores de la fuente seleccionada…';
          try {
            const response = await fetch(`${API_URL}/api/admin/news-sources/${encodeURIComponent(id)}/backfill`, {
              method:'POST', headers:{'Authorization':`Bearer ${authToken}`}
            });
            const result = await response.json();
            if (!response.ok || !result.success) throw new Error(result.error || 'No se pudieron importar las publicaciones anteriores.');
            const item = result.outcome || {};
            newsSourcesStatus.textContent = '@'+(item.handle || 'fuente')+': '+(item.imported||0)+' noticias anteriores nuevas de '+(item.fetched||0)+' detectadas; '+(item.skipped||0)+' ya existentes. Vínculos antiguos liberados: '+(item.orphanMappingsRemoved||0)+'. Total actualmente registradas: '+(item.importedCount ?? 'no disponible')+'.'
            await loadNewsSources();
          } catch(error) {
            newsSourcesStatus.textContent = error.message || 'Error al recuperar publicaciones anteriores.';
          } finally {
            button.disabled = false;
            button.textContent = originalText;
          }
        }));
        newsSourcesList.querySelectorAll('[data-source-delete]').forEach(button => button.addEventListener('click', async () => {
          if (!confirm('¿Eliminar esta fuente? Las noticias ya publicadas se conservarán.')) return;
          button.disabled = true;
          try {
            const response = await fetch(`${API_URL}/api/admin/news-sources/${encodeURIComponent(button.dataset.sourceDelete)}`, {
              method:'DELETE', headers:{'Authorization':`Bearer ${authToken}`}
            });
            const result = await response.json();
            if (!response.ok || !result.success) throw new Error(result.error || 'No se pudo eliminar la fuente.');
            await loadNewsSources();
          } catch(error) { newsSourcesStatus.textContent = error.message; button.disabled = false; }
        }));
        refreshAdminIcons();
      } catch(error) { newsSourcesStatus.textContent = error.message || 'Error al consultar fuentes.'; }
    }

    document.getElementById('addRssSourceForm')?.addEventListener('submit', async event => {
      event.preventDefault();
      const form=event.currentTarget,nameInput=document.getElementById('rssSourceName'),urlInput=document.getElementById('rssSourceUrl'),submit=form.querySelector('button[type="submit"]');
      submit.disabled=true;newsSourcesStatus.textContent='Validando y registrando el feed RSS…';
      try {
        const response=await fetch(`${API_URL}/api/admin/news-sources`,{method:'POST',headers:{'Content-Type':'application/json','Authorization':`Bearer ${authToken}`},body:JSON.stringify({platform:'rss',displayName:nameInput.value.trim(),feedUrl:urlInput.value.trim()})});
        const result=await response.json();
        if(!response.ok||!result.success)throw new Error(result.error||'No se pudo agregar el RSS.');
        form.reset();await loadNewsSources();
      } catch(error){newsSourcesStatus.textContent=error.message||'Error al agregar el RSS.';}
      finally{submit.disabled=false;}
    });

    addNewsSourceForm?.addEventListener('submit', async event => {
      event.preventDefault();
      const input = document.getElementById('newsSourceHandle');
      const handle = input.value.trim().replace(/^@/, '');
      if (!handle) return;
      const submit = addNewsSourceForm.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        const response = await fetch(`${API_URL}/api/admin/news-sources`, {
          method:'POST', headers:{'Content-Type':'application/json','Authorization':`Bearer ${authToken}`},
          body:JSON.stringify({handle})
        });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.error || 'No se pudo agregar la fuente.');
        input.value = '';
        await loadNewsSources();
      } catch(error) { newsSourcesStatus.textContent = error.message; }
      finally { submit.disabled = false; }
    });

    syncNewsSourcesBtn?.addEventListener('click', async () => {
      syncNewsSourcesBtn.disabled = true;
      newsSourcesStatus.textContent = 'Sincronizando publicaciones…';
      try {
        const response = await fetch(`${API_URL}/api/admin/news-sources/sync`, {
          method:'POST', headers:{'Authorization':`Bearer ${authToken}`}
        });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.error || 'No se pudo sincronizar.');
        const summary = (result.outcomes || []).map(item => item.success
          ? '@'+item.handle+': '+item.imported+' nuevas de '+item.fetched+' detectadas ('+(item.provider || 'fuente externa')+'), '+item.skipped+' ya existentes'
          : '@'+item.handle+': '+item.error).join(' · ');
        newsSourcesStatus.textContent = summary || 'No hay fuentes activas.';
        await loadNewsSources();
      } catch(error) { newsSourcesStatus.textContent = error.message || 'Error de sincronización.'; }
      finally { syncNewsSourcesBtn.disabled = false; }
    });

    async function refreshEditorTaxonomy(section) {
      if (!authToken) return;
      try {
        const headers = { 'Accept':'application/json', 'Authorization': `Bearer ${authToken}` };
        const requests = [fetch(`${API_URL}/api/admin/taxonomy?section=${encodeURIComponent(section)}&kind=category`, {headers})];
        if (section === 'repos') {
          requests.push(fetch(`${API_URL}/api/admin/taxonomy?section=repos&kind=api-category`, {headers}));
        }
        const responses = await Promise.all(requests);
        if (responses[0].status === 401 || responses.some(response => response.status === 401)) { handleLogout(); return; }
        const primaryPayload = await responses[0].json();
        if (!responses[0].ok || !primaryPayload.success) return;
        let items = Array.isArray(primaryPayload.items) ? primaryPayload.items : [];
        let apiItemsPayload = null;
        if (section === 'repos' && responses[1]?.ok) {
          apiItemsPayload = await responses[1].json().catch(() => null);
        }
        if (section === 'repos' && Array.isArray(apiItemsPayload?.items)) {
          const aliases = {app:'apps',application:'apps',emulator:'emuladores',emulators:'emuladores',experimental:'experimental-apps','experimental-app':'experimental-apps',frontend:'frontends','gzdoom-mod':'gzdoom-mods','media-app':'media-apps',port:'ports',utility:'utilities'};
          const apiItems = apiItemsPayload.items.map(item => {
            const rawSlug = String(item.slug || item.name || '').trim().toLowerCase();
            const slug = aliases[rawSlug] || rawSlug;
            const labels = {apps:'Apps',emuladores:'Emulators','experimental-apps':'Experimental Apps',frontends:'Frontends','gzdoom-mods':'GZDoom Mods','media-apps':'Media Apps',ports:'Ports',utilities:'Utilities'};
            return {...item,slug,name:labels[slug] || item.name};
          });
          const merged = new Map(items.map(item => [String(item.slug || '').toLowerCase(),item]));
          apiItems.forEach(item => { if (item.slug && !merged.has(item.slug)) merged.set(item.slug,item); });
          items = [...merged.values()].sort((a,b)=>String(a.name).localeCompare(String(b.name),'es'));
        }
        const datalist = document.getElementById('editorCategoryOptions');
        if (datalist && section === 'noticias') {
          datalist.innerHTML = items.map(item => '<option value="' + escapeHtml(item.name) + '"></option>').join('');
        }
        if (section === 'posts') {
          const select = document.getElementById('postCategorySelect');
          const current = select.value;
          const options = items.map(item => '<option value="' + escapeHtml(item.name) + '">' + escapeHtml(item.name) + '</option>');
          if (!items.some(item => item.name.toLocaleLowerCase() === 'general')) options.unshift('<option value="General">General</option>');
          if (current && !items.some(item => item.name.toLocaleLowerCase() === current.toLocaleLowerCase()) && current.toLocaleLowerCase() !== 'general') {
            options.push('<option value="' + escapeHtml(current) + '">' + escapeHtml(current) + ' (existente)</option>');
          }
          select.innerHTML = options.join('');
          if ([...select.options].some(option => option.value === current)) select.value = current;
        }
        if (section === 'repos') {
          const select = document.getElementById('repoCategory');
          const current = select.value;
          if (items.length) {
            const options = items.map(item => '<option value="' + escapeHtml(item.slug) + '">' + escapeHtml(item.name) + '</option>');
            if (current && !items.some(item => item.slug === current)) options.push('<option value="' + escapeHtml(current) + '">' + escapeHtml(current.replace(/[-_]+/g,' ')) + ' (existente)</option>');
            select.innerHTML = options.join('');
            if ([...select.options].some(option => option.value === current)) select.value = current;
          }
        }
      } catch (error) {
        console.warn('No se pudo cargar el catálogo editorial:', error);
      }
    }

    // Control de campos condicionales según el tipo seleccionado
    contentType.addEventListener('change', () => {
      const type = contentType.value;
      refreshEditorTaxonomy(type);
      const categoryLabel = document.getElementById('categoryLabel');
      const coverUrlBox = document.getElementById('coverUrlBox');
      const coverUrlLabel = document.getElementById('coverUrlLabel');
      const contentBox = document.getElementById('contentBox');
      const contentLabel = document.getElementById('contentLabel');
      const itemCategory = document.getElementById('itemCategory');
      const postCategorySelect = document.getElementById('postCategorySelect');
      itemCategory.classList.toggle('hidden', type === 'posts');
      postCategorySelect.classList.toggle('hidden', type !== 'posts');
      document.getElementById('postButtonsEditor').classList.toggle('hidden',type!=='posts'&&type!=='noticias');updateAdminPublicationPreview();

      if (type === 'videos') {
        document.getElementById('postFields').classList.add('hidden');
        document.getElementById('videoFields').classList.remove('hidden');
        document.getElementById('reposFields').classList.add('hidden');
      } else if (type === 'repos') { 
        document.getElementById('postFields').classList.add('hidden');
        document.getElementById('videoFields').classList.add('hidden');
        document.getElementById('reposFields').classList.remove('hidden');
      } else if (type === 'noticias') {
        document.getElementById('postFields').classList.remove('hidden');
        document.getElementById('videoFields').classList.add('hidden');
        document.getElementById('reposFields').classList.add('hidden');
        
        categoryLabel.textContent = 'Sub-Tag / Etiqueta de Noticia';
        newsSubTagSelect.classList.remove('hidden');
        
        // Habilitar campos de imagen y contenido opcional para noticias
        coverUrlBox.classList.remove('hidden');
        coverUrlLabel.innerHTML = '<i data-lucide="image"></i> URL de Imagen / Twitter (Opcional)';
        contentBox.classList.remove('hidden');
        contentLabel.innerHTML = '<i data-lucide="code"></i> Texto Adicional o Código Twitter (Opcional)';

        if (!itemCategory.value) {
          itemCategory.value = newsSubTagSelect.value !== 'custom' ? newsSubTagSelect.value : '';
        }
      } else { // posts
        document.getElementById('postFields').classList.remove('hidden');
        document.getElementById('videoFields').classList.add('hidden');
        document.getElementById('reposFields').classList.add('hidden');
        
        categoryLabel.textContent = 'Categoría';
        newsSubTagSelect.classList.add('hidden');
        coverUrlBox.classList.remove('hidden');
        coverUrlLabel.innerHTML = '<i data-lucide="image"></i> URL de Imagen de Portada';
        contentBox.classList.remove('hidden');
        contentLabel.innerHTML = '<i data-lucide="code"></i> Cuerpo del Post / Contenido Extendido (HTML Soportado)';
      }
    });

    // Inicializa los campos según el tipo predeterminado y carga sus categorías.
    contentType.dispatchEvent(new Event('change'));

    // Sincronización del desplegable de Sub-Tag
    newsSubTagSelect.addEventListener('change', () => {
      const itemCategory = document.getElementById('itemCategory');
      if (newsSubTagSelect.value !== 'custom') {
        itemCategory.value = newsSubTagSelect.value;
      } else {
        itemCategory.value = '';
        itemCategory.focus();
      }
    });

    // Crear o Editar Publicación
   document.getElementById('createForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const type = contentType.value;
      const editingId = document.getElementById('editingItemId').value;
      const isEditing = Boolean(editingId);

      const existingItem = isEditing ? loadedItemsMap[editingId] : null;
      const createdDateISO = existingItem ? (existingItem.createdAt || existingItem.timestamp || new Date().toISOString()) : new Date().toISOString();

      let payload = {
        titulo: document.getElementById('itemTitle').value.trim(),
        autor: document.getElementById('itemAuthor').value,
        author: document.getElementById('itemAuthor').value,
        avatar: document.getElementById('itemAvatar').value,
        authorAvatar: document.getElementById('itemAvatar').value,
        createdAt: createdDateISO,
        timestamp: createdDateISO
      };

      if (type === 'posts') {
        payload.subtitulo = document.getElementById('itemSubtitle').value.trim();
        payload.categoria = document.getElementById('postCategorySelect').value || 'General';
        payload.etiquetas = (document.getElementById('itemTags').value || '').split(',').map(tag=>tag.trim()).filter(Boolean).slice(0,20);
        payload.coverUrl = document.getElementById('itemCoverUrl').value.trim();
        payload.content = document.getElementById('itemContent').value;
        payload.buttons = collectPostButtons();
      } else if (type === 'videos') {
        payload.youtubeId = document.getElementById('youtubeId').value.trim();
        payload.descripcion = document.getElementById('videoDesc').value.trim();
        payload.badgeText = 'Video';
      } else if (type === 'noticias') {
        payload.subtitulo = document.getElementById('itemSubtitle').value.trim();
        payload.categoria = document.getElementById('itemCategory').value.trim() || '📌 Aviso';
        payload.etiquetas = (document.getElementById('itemTags').value || '').split(',').map(tag=>tag.trim()).filter(Boolean).slice(0,20);
        payload.coverUrl = document.getElementById('itemCoverUrl').value.trim();
        payload.content = document.getElementById('itemContent').value;
        payload.buttons = collectPostButtons();
        payload.badgeColor = 'green';
      } else if (type === 'repos') {
        payload.categoria = document.getElementById('repoCategory').value;
        payload.category = document.getElementById('repoCategory').value;
        payload.etiquetas = (document.getElementById('repoTags').value || '').split(',').map(tag=>tag.trim()).filter(Boolean).slice(0,20);
        payload.version = document.getElementById('repoVersion').value.trim();
        payload.size = document.getElementById('repoSize').value.trim() || 'Open Source';
        payload.downloadUrl = document.getElementById('repoDownloadUrl').value.trim();
        payload.logoUrl = document.getElementById('repoLogoUrl').value.trim();
        payload.bannerUrl = document.getElementById('repoBannerUrl').value.trim();
        payload.webUrl = document.getElementById('repoWebUrl').value.trim();
        payload.descripcion = document.getElementById('repoDesc').value.trim();
        payload.extendedDesc = document.getElementById('repoExtendedDesc').value.trim();
      }

      const endpoint = isEditing ? `${API_URL}/api/admin/update/${type}/${editingId}` : `${API_URL}/api/admin/create`;
      const method = isEditing ? 'PUT' : 'POST';

      submitBtn.disabled = true;
      submitBtn.innerHTML = `<i data-lucide="loader-circle"></i> ${isEditing ? 'Guardando...' : 'Publicando...'}`;

      try {
        const res = await fetch(endpoint, {
          method: method,
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`
          },
          body: JSON.stringify(isEditing ? { payload } : { type, payload })
        });

        if (res.status === 401) {
          alert('Sesión expirada. Por favor vuelve a iniciar sesión.');
          handleLogout();
          return;
        }

        if (res.ok) {
          alert(isEditing ? '¡Publicación actualizada con éxito!' : '¡Publicación creada exitosamente!');
          resetFormState();
          loadManageItems(type);
        } else {
          const errData = await res.json();
          alert(`Error: ${errData.error || 'No se pudo procesar la solicitud'}`);
        }
      } catch (err) {
        alert('Error de red al conectar con el backend.');
      } finally {
        submitBtn.disabled = false;
        if (!document.getElementById('editingItemId').value) {
          submitBtn.innerHTML = `<i data-lucide="cloud-upload"></i> Publicar Ahora`;
        } else {
          submitBtn.innerHTML = `<i data-lucide="save"></i> Guardar Cambios`;
        }
      }
    });


    const manageSearch=document.getElementById('manageSearch');
    const manageSort=document.getElementById('manageSort');
    const manageCategoryFilter=document.getElementById('manageCategoryFilter');
    const manageTagFilter=document.getElementById('manageTagFilter');
    function filterManageRows() {
      const container=document.getElementById('itemsContainer');
      const query=(manageSearch?.value || '').trim().toLocaleLowerCase('es-MX');
      const rows=Array.from(container.querySelectorAll('.item-list-row'));
      const category=manageCategoryFilter?.value || '';
      const tag=manageTagFilter?.value || '';
      rows.forEach(row=>{const matchesText=!query || row.textContent.toLocaleLowerCase('es-MX').includes(query);const matchesCategory=!category || (row.dataset.category || '')===category;const tags=(row.dataset.tags || '').split('|').filter(Boolean);const matchesTag=!tag || tags.includes(tag);row.hidden=!(matchesText && matchesCategory && matchesTag);});
      const visible=rows.filter(row=>!row.hidden).length;
      const count=document.getElementById('manageResultsCount');
      if(count) count.textContent=visible+' de '+rows.length+' publicaciones';
    }
    manageSearch?.addEventListener('input',filterManageRows);
    manageCategoryFilter?.addEventListener('change',filterManageRows);
    manageTagFilter?.addEventListener('change',filterManageRows);
    manageSort?.addEventListener('change',()=>{
      const container=document.getElementById('itemsContainer');
      const rows=Array.from(container.querySelectorAll('.item-list-row'));
      rows.sort((a,b)=>{
        if(manageSort.value==='title') return a.querySelector('h4').textContent.localeCompare(b.querySelector('h4').textContent,'es');
        const da=Date.parse(a.dataset.sortDate||'')||0,db=Date.parse(b.dataset.sortDate||'')||0;
        return manageSort.value==='oldest'?da-db:db-da;
      }).forEach(row=>container.appendChild(row));
      filterManageRows();
    });

    // Gestor de Contenidos Registrados
    const manageTypeSelect = document.getElementById('manageTypeSelect');
    manageTypeSelect.addEventListener('change', () => loadManageItems(manageTypeSelect.value));

    const itemsContainer = document.getElementById('itemsContainer');
    itemsContainer?.addEventListener('click', event => {
      const button = event.target.closest('[data-admin-action]');
      if (!button || !itemsContainer.contains(button)) return;
      const action = button.dataset.adminAction;
      const id = button.dataset.itemId;
      const type = button.dataset.itemType;
      if (!id) return;
      if (action === 'featured' && ['posts','noticias'].includes(type)) setFeatured(id, type);
      else if (action === 'edit' && ['posts','noticias','repos','videos'].includes(type)) startEditingItem(type, id);
      else if (action === 'delete' && ['posts','noticias','repos','videos'].includes(type)) deleteItem(type, id);
      else if (action === 'emulator-visibility') setEmulatorVisibility(id, button.dataset.nextVisible === 'true');
    });
    async function loadManageItems(type) {
      const container = document.getElementById('itemsContainer');
      container.innerHTML = '<p style="color: var(--text-muted)">Cargando contenido...</p>'; if(manageSearch) manageSearch.value='';

      try {
        if (type === 'emuladores') {
          const res = await fetch(`${API_URL}/api/admin/emulators`, {
            headers: { 'Accept': 'application/json', 'Authorization': `Bearer ${authToken}` }
          });
          if (res.status === 401) {
            alert('Sesión expirada. Por favor vuelve a iniciar sesión.');
            handleLogout();
            return;
          }
          if (!res.ok) throw new Error('No se pudo consultar el catálogo de emuladores');
          const data = await res.json();
          const items = Array.isArray(data.items) ? data.items : [];
          const categories = Array.isArray(data.categories) ? data.categories : [];
          const statPosts=document.getElementById('statPosts'); if(statPosts) statPosts.textContent=items.filter(item=>item.visible!==false && item.categoryVisible!==false).length.toLocaleString('es-MX');
          loadedItemsMap = {};
          if (manageCategoryFilter) manageCategoryFilter.innerHTML = '<option value="">Todas las categorías</option>' + categories.map(category => '<option value="'+escapeHtml(category.slug)+'">'+escapeHtml(category.name)+'</option>').join('');
          if (manageTagFilter) manageTagFilter.innerHTML = '<option value="">Todas las etiquetas</option>';
          const categoryControls = categories.map(category => {
            const active = category.visible !== false;
            return '<div class="admin-emulation-category-row"><div class="admin-emulation-category-info"><strong>'+escapeHtml(category.name)+'</strong><span>'+Number(category.total||0)+' proyectos en el catálogo</span></div><button type="button" class="btn-action '+(active?'edit':'delete')+'" data-emulation-category="'+escapeHtml(category.slug)+'" data-visible="'+(active?'1':'0')+'" aria-pressed="'+active+'"><i data-lucide="'+(active?'eye':'eye-off')+'"></i> '+(active?'Mostrar categoría':'Ocultar categoría')+'</button></div>';
          }).join('');
          const projectRows = items.map(item => {
            loadedItemsMap[item.id] = item;
            const title = escapeHtml(item.titulo || item.title || 'Sin título');
            const visible = item.visible !== false;
            const categoryVisible = item.categoryVisible !== false;
            return '<div class="item-list-row" data-category="'+escapeHtml(item.categorySlug||'')+'" data-tags=""><div class="item-info"><h4>'+title+'</h4><span>Origen: <strong>Emulation Revival</strong> · Categoría: <strong>'+escapeHtml(item.categoryLabel||item.categorySlug||'')+'</strong> · ID: <code>'+escapeHtml(item.id)+'</code> · Versión: <strong>'+escapeHtml(item.version||'N/D')+'</strong></span><span class="admin-emulation-project-state">'+(!categoryVisible?'Categoría oculta · ': '')+(visible?'Proyecto individual visible':'Proyecto oculto individualmente')+'</span></div><div class="item-actions"><button class="btn-action '+(visible?'delete':'edit')+'" data-admin-action="emulator-visibility" data-item-id="'+escapeHtml(item.id)+'" data-next-visible="'+(!visible)+'" title="'+(visible?'Ocultar proyecto':'Mostrar proyecto')+'"><i data-lucide="'+(visible?'eye-off':'eye')+'"></i> '+(visible?'Ocultar proyecto':'Mostrar proyecto')+'</button></div></div>';
          }).join('');
          container.innerHTML = '<section class="admin-emulation-categories"><div class="admin-emulation-heading"><strong>Visibilidad por categoría</strong><span>Activa u oculta una categoría sin perder los estados individuales.</span></div>'+categoryControls+'</section><div class="admin-emulation-projects-heading"><strong>Proyectos individuales</strong><span>'+items.length+' proyectos detectados</span></div>'+(projectRows||'<p class="admin-helper">La API no devolvió proyectos en las categorías compatibles.</p>');
          container.querySelectorAll('[data-emulation-category]').forEach(button => button.addEventListener('click', async () => {
            const slug=button.dataset.emulationCategory, visible=button.dataset.visible!=='1';
            button.disabled=true;
            try {
              const response=await fetch(API_URL+'/api/admin/emulator-categories/'+encodeURIComponent(slug)+'/visibility',{method:'PUT',headers:{'Content-Type':'application/json','Authorization':'Bearer '+authToken},body:JSON.stringify({visible})});
              if(response.status===401){handleLogout();return;}
              const result=await response.json();
              if(!response.ok||!result.success) throw new Error(result.error||'No se pudo actualizar la categoría.');
              await loadManageItems('emuladores');
            } catch(error){alert(error.message||'Error al guardar la categoría.');button.disabled=false;}
          }));
          filterManageRows();
          refreshAdminIcons();
          return;
        }

        const res = await fetch(`${API_URL}/api/${type}`);
        if (!res.ok) throw new Error('Error al consultar servidor');

        const items = await res.json();
        const statPosts=document.getElementById('statPosts'); if(statPosts) statPosts.textContent=Array.isArray(items)?items.length.toLocaleString('es-MX'):'0';
        loadedItemsMap = {};

        if (!items || items.length === 0) {
          container.innerHTML = '<p style="color: var(--text-muted)">No hay contenido registrado en esta sección.</p>';
          return;
        }

        container.innerHTML = items.map(item => {
          loadedItemsMap[item.id] = item;

          const title = escapeHtml(item.titulo || item.title || 'Sin Título');
          const author = escapeHtml(item.autor || item.author || 'N/A');
          const category = escapeHtml(item.categoria || item.category || 'N/A');
          const rawDate=item.createdAt || item.timestamp || '';
          const dateStr = rawDate ? new Date(rawDate).toLocaleDateString() : 'Sin fecha';

          return `
            <div class="item-list-row" data-sort-date="${escapeHtml(rawDate)}" data-category="${escapeHtml(item.categoria || item.category || '')}" data-tags="${escapeHtml(Array.isArray(item.etiquetas) ? item.etiquetas.join('|') : '')}">
              <div class="item-info">
                <h4>${title}</h4>
                <span>ID: <code>${escapeHtml(item.id)}</code> | Autor: <strong>${author}</strong> | Cat: <strong>${category}</strong> | Fecha: <strong>${dateStr}</strong></span>
              </div>
              <div class="item-actions">
                ${(type === 'posts' || type === 'noticias') ? `
                  <button class="btn-action star ${item.destacado ? 'active' : ''}" data-admin-action="featured" data-item-id="${escapeHtml(item.id)}" data-item-type="${type}" title="Destacar en Inicio">
                    <i data-lucide="star"></i> ${item.destacado ? 'Destacado' : 'Destacar'}
                  </button>
                ` : ''}
                <button class="btn-action edit" data-admin-action="edit" data-item-id="${escapeHtml(item.id)}" data-item-type="${type}" title="Editar contenido">
                  <i data-lucide="pencil"></i> Editar
                </button>
                <button class="btn-action delete" data-admin-action="delete" data-item-id="${escapeHtml(item.id)}" data-item-type="${type}" title="Eliminar contenido">
                  <i data-lucide="trash-2"></i> Eliminar
                </button>
              </div>
            </div>
          `;
        }).join('');
        filterManageRows();
        refreshAdminIcons();

      } catch (err) {
        container.innerHTML = '<p style="color: #ef4444"><i data-lucide="alert-triangle"></i> Error al cargar datos del servidor.</p>';
      }
    }

    async function setEmulatorVisibility(id, visible) {
      try {
        const res = await fetch(`${API_URL}/api/admin/emulators/${encodeURIComponent(id)}/visibility`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`
          },
          body: JSON.stringify({ visible })
        });
        if (res.status === 401) {
          alert('Sesión expirada. Por favor vuelve a iniciar sesión.');
          handleLogout();
          return;
        }
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'No se pudo actualizar la visibilidad');
        await loadManageItems('emuladores');
      } catch (err) {
        alert(err.message || 'Error al guardar la visibilidad del emulador.');
      }
    }

    // Cargar datos en el formulario para iniciar edición
    function startEditingItem(type, id) {
      const item = loadedItemsMap[id];
      if (!item) return;

      document.getElementById('editingItemId').value = id;
      contentType.value = type;
      contentType.dispatchEvent(new Event('change'));

      document.getElementById('itemTitle').value = item.titulo || item.title || '';
      updateContentPreview();
      document.getElementById('itemAuthor').value = item.autor || item.author || 'El Tio Baza';
      
      let avatarVal = item.avatar || item.authorAvatar || 'Avatar Baza';
      if (avatarVal === 'roxi' || avatarVal === 'rxx8' || avatarVal === 'Avatar Roxi') avatarVal = 'Avatar RXx8';
      document.getElementById('itemAvatar').value = avatarVal;

      if (type === 'posts') {
        document.getElementById('itemSubtitle').value = item.subtitulo || '';
        const postCategorySelect = document.getElementById('postCategorySelect');
        const savedPostCategory = item.categoria || 'General';
        if (![...postCategorySelect.options].some(option => option.value === savedPostCategory)) {
          postCategorySelect.add(new Option(savedPostCategory, savedPostCategory));
        }
        postCategorySelect.value = savedPostCategory;
        document.getElementById('itemTags').value = Array.isArray(item.etiquetas) ? item.etiquetas.join(', ') : '';
        document.getElementById('itemCoverUrl').value = item.coverUrl || '';
        document.getElementById('itemContent').value = item.content || '';
        setPostButtons(item.buttons || []);
      } else if (type === 'noticias') {
        document.getElementById('itemSubtitle').value = item.subtitulo || '';
        document.getElementById('itemCoverUrl').value = item.coverUrl || '';
        document.getElementById('itemContent').value = item.content || '';
        setPostButtons(item.buttons || []);
        const cat = item.categoria || item.category || '📌 Aviso';
        document.getElementById('itemCategory').value = cat;
        document.getElementById('itemTags').value = Array.isArray(item.etiquetas) ? item.etiquetas.join(', ') : '';

        const matchingOption = Array.from(newsSubTagSelect.options).find(opt => opt.value === cat);
        if (matchingOption) {
          newsSubTagSelect.value = matchingOption.value;
        } else {
          newsSubTagSelect.value = 'custom';
        }
      } else if (type === 'videos') {
        document.getElementById('youtubeId').value = item.youtubeId || '';
        document.getElementById('videoDesc').value = item.descripcion || '';
      } else if (type === 'repos') { 
        const repoCategorySelect = document.getElementById('repoCategory');
        const savedRepoCategory = item.categoria || item.category || 'xbox';
        if (![...repoCategorySelect.options].some(option => option.value === savedRepoCategory)) {
          repoCategorySelect.add(new Option(savedRepoCategory.replace(/[-_]+/g,' '), savedRepoCategory));
        }
        repoCategorySelect.value = savedRepoCategory;
        document.getElementById('repoTags').value = Array.isArray(item.etiquetas) ? item.etiquetas.join(', ') : '';
        document.getElementById('repoVersion').value = item.version || '';
        document.getElementById('repoSize').value = item.size || '';
        document.getElementById('repoDownloadUrl').value = item.downloadUrl || '';
        document.getElementById('repoLogoUrl').value = item.logoUrl || '';
        document.getElementById('repoBannerUrl').value = item.bannerUrl || '';
        document.getElementById('repoWebUrl').value = item.webUrl || '';
        document.getElementById('repoDesc').value = item.descripcion || '';
        document.getElementById('repoExtendedDesc').value = item.extendedDesc || '';
      }

      document.getElementById('formCardTitle').innerHTML = `<i data-lucide="pencil"></i> Editando Publicación`;
      submitBtn.innerHTML = `<i data-lucide="save"></i> Guardar Cambios`;
      document.getElementById('tabCreateText').textContent = 'Editando Publicación';
      document.getElementById('cancelEditBtn').classList.remove('hidden');

      document.getElementById('tabBtnCreate').click();
    }

    // Resetear formulario a modo creación
    function resetFormState() {
      document.getElementById('createForm').reset();      document.getElementById('itemTags').value = '';
      document.getElementById('repoTags').value = '';

      document.getElementById('editingItemId').value = '';
      updateDefaultAvatar('El Tio Baza');

      document.getElementById('formCardTitle').innerHTML = `<i data-lucide="square-pen"></i> Crear Nueva Publicación`;
      submitBtn.innerHTML = `<i data-lucide="cloud-upload"></i> Publicar Ahora`;
      document.getElementById('tabCreateText').textContent = 'Publicar Nuevo';
      document.getElementById('cancelEditBtn').classList.add('hidden');

      contentType.value = 'posts';
      contentType.dispatchEvent(new Event('change'));
      setPostButtons([]);
      updateContentPreview();updateAdminPublicationPreview();
      ['itemCoverUrl','repoLogoUrl','repoBannerUrl'].forEach(id=>document.getElementById(id)?.dispatchEvent(new Event('input')));
    }

    // Eliminar Ítem
    async function deleteItem(type, id) {
      if (!confirm('¿Seguro que deseas eliminar este contenido permanentemente?')) return;

      try {
        const res = await fetch(`${API_URL}/api/admin/delete/${type}/${id}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${authToken}` }
        });

        if (res.status === 401) {
          alert('Sesión expirada.');
          handleLogout();
          return;
        }

        if (res.ok) {
          loadManageItems(type);
        } else {
          alert('No se pudo eliminar el elemento.');
        }
      } catch (err) {
        alert('Error de red al intentar eliminar.');
      }
    }

    // Cambiar estado destacado por separado para Posts y Noticias.
    async function setFeatured(id, type = 'posts') {
      try {
        const safeType = type === 'noticias' ? 'noticias' : 'posts';
        const res = await fetch(`${API_URL}/api/admin/set-featured/${safeType}/${encodeURIComponent(id)}`, {
          method: 'PUT',
          headers: { 'Authorization': `Bearer ${authToken}` }
        });

        if (res.status === 401) {
          alert('Sesión expirada.');
          handleLogout();
          return;
        }

        if (res.ok) {
          loadManageItems(safeType);
        } else {
          alert('No se pudo actualizar el estado de destacado.');
        }
      } catch (err) {
        alert('Error al conectar con el servidor.');
      }
    }
  