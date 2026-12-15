(function () {
  'use strict';



  async function loadMobileBottomNav() {
    const mount = document.querySelector('[data-blogbaza-component="mobile-bottom-nav"]');
    if (!mount) return;

    try {
      const response = await fetch('/components/mobile-bottom-nav.html', {
        method: 'GET',
        headers: { Accept: 'text/html' },
        cache: 'no-cache'
      });
      if (!response.ok) throw new Error('No se pudo cargar la navegación (' + response.status + ')');

      const currentPage = mount.getAttribute('data-page') ||
        window.location.pathname.split('/').pop().replace(/\.html?$/i, '') || 'index';
      mount.outerHTML = await response.text();

      const pageKey = currentPage === 'index' || currentPage === '' ? 'home' : currentPage;
      const nav = document.querySelector('.mobile-bottom-nav');
      if (nav) {
        nav.querySelectorAll('[data-nav-only]').forEach(function (link) {
          link.hidden = link.getAttribute('data-nav-only') !== currentPage;
        });
        nav.querySelectorAll('[data-nav-hide-on-admin]').forEach(function (link) {
          link.hidden = currentPage === 'admin';
        });
        nav.querySelectorAll('[data-nav-key]').forEach(function (link) {
          const active = link.getAttribute('data-nav-key') === pageKey;
          link.classList.toggle('active', active);
          if (active) link.setAttribute('aria-current', 'page');
          else link.removeAttribute('aria-current');
        });
      }
      if (nav && !nav.dataset.blogbazaMotionBound) {
        nav.dataset.blogbazaMotionBound = 'true';
        nav.addEventListener('click', function (event) {
          const link = event.target.closest('a.mobile-nav-item');
          if (!link || event.defaultPrevented || event.button !== 0 ||
              event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
              (link.target && link.target !== '_self')) return;
          const destination = link.getAttribute('href');
          if (!destination || destination.charAt(0) === '#') return;
          const current = window.location.pathname.split('/').pop() || 'index.html';
          if (destination.split('/').pop() === current) return;
          event.preventDefault();
          nav.classList.add('is-transitioning');
          link.classList.add('is-selected');
          window.setTimeout(function () {
            window.location.assign(destination);
          }, 130);
        });
      }
      if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
    } catch (error) {
      console.error('Blogbaza: error al cargar la navegación móvil compartida.', error);
    }
  }

  async function loadFooter() {
    const mount = document.querySelector('[data-blogbaza-component="footer"]');
    if (!mount) return;

    try {
      const response = await fetch('/components/footer.html', {
        method: 'GET',
        headers: { Accept: 'text/html' },
        cache: 'no-cache'
      });
      if (!response.ok) throw new Error('No se pudo cargar el footer (' + response.status + ')');

      const footerMarkup = await response.text();
      const wrapper = document.createElement('div');
      wrapper.innerHTML = footerMarkup;
      const footer = wrapper.querySelector('footer');
      if (!footer) throw new Error('La plantilla del footer no es válida');

      const copy = mount.getAttribute('data-footer-copy') || '© 2026 El Tio Baza Blog.';
      footer.querySelector('[data-footer-copy]').textContent = copy;
      if (mount.getAttribute('data-footer-variant') === 'home') {
        try {
          const extraResponse = await fetch('/components/footer-home-extra.html', {
            method: 'GET',
            headers: { Accept: 'text/html' },
            cache: 'no-cache'
          });
          if (!extraResponse.ok) throw new Error('No se pudo cargar el contenido adicional del footer (' + extraResponse.status + ')');
          footer.querySelector('[data-footer-extra]').innerHTML = await extraResponse.text();
        } catch (extraError) {
          console.error('Blogbaza: no se pudo cargar el contenido adicional del footer de Inicio.', extraError);
        }
      }
      mount.replaceWith(footer);
    } catch (error) {
      console.error('Blogbaza: error al cargar el footer compartido.', error);
    }
  }


  const HEADER_CONFIG = {"index":{"active":"index","nav":[["index","Inicio"],["noticias","Noticias"],["posts","Posts"],["videos","Videos"],["repos","Repositorios"],["about","Acerca"]],"menu":[["noticias","newspaper","Ver Noticias"],["repos","database","Recursos"]]},"noticias":{"active":"noticias","nav":[["index","Inicio"],["noticias","Noticias"],["posts","Posts"],["videos","Videos"],["repos","Repositorios"],["about","Acerca"]],"menu":[["noticias","newspaper","Ver Noticias"],["divider"],["#","folder-down","Descargas & Scripts"]]},"posts":{"active":"posts","nav":[["index","Inicio"],["noticias","Noticias"],["posts","Posts"],["videos","Videos"],["repos","Repositorios"],["about","Acerca"]],"menu":[["posts","file-text","Ver Todos los Posts"],["noticias","newspaper","Ver Noticias"],["divider"],["#","folder-down","Descargas & Scripts"]]},"repos":{"active":"repos","nav":[["index","Inicio"],["noticias","Noticias"],["posts","Posts"],["videos","Videos"],["repos","Repositorios"],["about","Acerca"]],"menu":[["index","home","Ir a Inicio"],["posts","file-text","Ver Posts"]]},"videos":{"active":"videos","nav":[["index","Inicio"],["noticias","Noticias"],["posts","Posts"],["videos","Videos"],["repos","Repositorios"],["about","Acerca"]],"menu":[["posts","file-text","Ver Todos los Posts"],["noticias","newspaper","Ver Noticias"],["#","folder-down","Descargas & Scripts"]]},"about":{"active":"about","nav":[["index","Inicio"],["noticias","Noticias"],["posts","Posts"],["videos","Videos"],["repos","Repositorio"],["about","Acerca de"]],"menu":[["index","home","Ir a Inicio"],["about","info","Acerca de"]],"theme":false},"profile":{"active":"profile","nav":[["index","Inicio"],["noticias","Noticias"],["posts","Posts"],["videos","Videos"],["repos","Repositorios"],["about","Acerca"]],"menu":[["noticias","newspaper","Ver Noticias"],["repos","database","Recursos"]]},"admin":{"active":"admin","admin":true,"nav":[["index","Ir a la Web","house"],["posts","Posts"],["noticias","Noticias"],["repos","Repositorio"]]}};
  function pageHref(key) { return key === 'index' ? 'index.html' : key + '.html'; }
  async function buildHeader(page) {
    const cfg = HEADER_CONFIG[page];
    if (!cfg) return null;

    async function loadTemplate(path) {
      const response = await fetch(path, {
        method: 'GET',
        headers: { Accept: 'text/html' },
        cache: 'no-cache'
      });
      if (!response.ok) throw new Error('No se pudo cargar el componente ' + path + ' (' + response.status + ')');
      return response.text();
    }

    const templates = await Promise.all([
      loadTemplate('/components/header.html'),
      cfg.admin ? Promise.resolve('') : loadTemplate('/components/sidebar.html')
    ]);
    const headerTemplate = templates[0];
    const sidebarTemplate = templates[1];

    const links = cfg.nav.map(function (item) {
      const key = item[0], label = item[1], icon = item[2];
      const active = key === cfg.active;
      const iconMarkup = icon ? '<i class="fa-solid fa-' + icon + '"></i> ' : '';
      return '<a href="' + pageHref(key) + '" class="nav-link' + (active ? ' active' : '') + '">' + iconMarkup + label + '</a>';
    }).join('');

    let actions = '';
    if (cfg.admin) {
      actions = '<div style="display:flex;align-items:center;gap:10px;"><a href="index.html" class="icon-btn desktop-only" title="Volver al inicio"><i class="fa-solid fa-arrow-left"></i></a></div>';
    } else if (cfg.menu) {
      actions += '<div class="dropdown-wrapper"><button id="kebabBtn" class="icon-btn" type="button" aria-label="Abrir menú" aria-controls="siteMenu" aria-expanded="false"><i data-lucide="menu"></i></button></div>';
      actions += '<div class="discord-auth" id="discordAuth" style="visibility:hidden"><a class="discord-login-btn" id="discordLoginBtn" href="/api/auth/discord/start" aria-label="Iniciar sesión con Discord"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg><span>Login</span></a><div class="discord-profile hidden" id="discordProfile"><button class="discord-avatar-btn" id="discordAvatarBtn" type="button" aria-label="Abrir menú de usuario" aria-expanded="false"><img id="discordAvatar" alt="Avatar de Discord"><span class="discord-avatar-fallback" id="discordAvatarFallback"></span><span class="discord-online-dot"></span></button><div class="discord-profile-menu" id="discordProfileMenu" aria-hidden="true"><div class="discord-profile-summary"><img id="discordMenuAvatar" alt=""><div><strong id="discordDisplayName"></strong><span id="discordUsername"></span></div></div><div class="discord-profile-divider"></div><button class="discord-logout-btn" id="discordLogoutBtn" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 17l5-5-5-5M15 12H3m9-9h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/></svg><span>Cerrar sesión</span></button></div></div></div>';
    }

    const brand = '<img src="/img/logo.jpg" alt="Logo de El Tio Baza Blog" class="nav-brand-image" style="width:28px;height:28px;object-fit:contain;border-radius:4px;display:block;">';
    const brandName = cfg.admin ? 'Admin' : 'Blog';
    const header = headerTemplate
      .replace('{{BRAND_IMAGE}}', brand)
      .replace('{{BRAND_NAME}}', brandName)
      .replace('{{NAV_LINKS}}', links)
      .replace('{{ACTIONS}}', actions);

    if (header === headerTemplate || header.includes('{{')) {
      throw new Error('La plantilla del encabezado contiene marcadores sin resolver.');
    }
    return header + sidebarTemplate;
  }
  async function loadHeader() {
    const mount = document.querySelector('[data-blogbaza-component="header"]');
    if (!mount) return;
    try {
      const page = mount.getAttribute('data-page') || 'index';
      const header = await buildHeader(page);
      if (!header) throw new Error('Configuración de encabezado no encontrada: ' + page);
      mount.outerHTML = header;
      initializeLanguageTranslator();
      let appearancePreference = 'dark';
      try {
        const savedAppearance = window.localStorage.getItem('blogbaza-appearance');
        if (['dark', 'light', 'auto'].includes(savedAppearance)) appearancePreference = savedAppearance;
      } catch (appearanceError) {}
      document.querySelectorAll('[data-theme-choice]').forEach(function (button) {
        button.setAttribute('aria-pressed', button.getAttribute('data-theme-choice') === appearancePreference ? 'true' : 'false');
      });
      if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
      const desktopNav = document.querySelector('.nav-sections');
      if (desktopNav && !desktopNav.dataset.blogbazaDragBound) {
        desktopNav.dataset.blogbazaDragBound = 'true';
        let isDragging = false;
        let startX = 0;
        let startScrollLeft = 0;
        let moved = false;
        let activePointerId = null;

        desktopNav.addEventListener('pointerdown', function (event) {
          if (event.pointerType !== 'mouse' || event.button !== 0) return;
          isDragging = true;
          moved = false;
          activePointerId = event.pointerId;
          startX = event.clientX;
          startScrollLeft = desktopNav.scrollLeft;
          desktopNav.classList.add('is-dragging');
          if (desktopNav.setPointerCapture) desktopNav.setPointerCapture(event.pointerId);
        });

        desktopNav.addEventListener('pointermove', function (event) {
          if (!isDragging || event.pointerId !== activePointerId) return;
          const distance = event.clientX - startX;
          if (Math.abs(distance) > 5) moved = true;
          if (moved) {
            desktopNav.scrollLeft = startScrollLeft - distance;
            event.preventDefault();
          }
        });

        const stopDragging = function (event) {
          if (!isDragging || (event && event.pointerId !== activePointerId)) return;
          const pointerId = activePointerId;
          isDragging = false;
          activePointerId = null;
          desktopNav.classList.remove('is-dragging');
          if (moved) {
            desktopNav.dataset.suppressClick = 'true';
            window.setTimeout(function () {
              delete desktopNav.dataset.suppressClick;
            }, 120);
          }
          if (pointerId !== null && desktopNav.hasPointerCapture &&
              desktopNav.hasPointerCapture(pointerId)) {
            desktopNav.releasePointerCapture(pointerId);
          }
        };

        desktopNav.addEventListener('pointerup', stopDragging);
        desktopNav.addEventListener('pointercancel', stopDragging);
        desktopNav.addEventListener('lostpointercapture', stopDragging);
        desktopNav.addEventListener('click', function (event) {
          if (desktopNav.dataset.suppressClick === 'true') {
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
            delete desktopNav.dataset.suppressClick;
          }
        }, true);
      }
      const menuButton = document.getElementById('kebabBtn');
      const siteMenu = document.getElementById('siteMenu');
      const menuCloseButton = document.getElementById('siteMenuClose');
      if (menuButton && siteMenu && menuCloseButton && !menuButton.dataset.blogbazaBound) {
        menuButton.dataset.blogbazaBound = 'true';
        const closeSiteMenu = function (restoreFocus) {
          siteMenu.classList.remove('is-open');
          siteMenu.setAttribute('aria-hidden', 'true');
          menuButton.setAttribute('aria-expanded', 'false');
          document.body.classList.remove('site-menu-open');
          if (restoreFocus) menuButton.focus({ preventScroll: true });
        };
        menuButton.addEventListener('click', function () {
          siteMenu.classList.add('is-open');
          siteMenu.setAttribute('aria-hidden', 'false');
          menuButton.setAttribute('aria-expanded', 'true');
          document.body.classList.add('site-menu-open');
          menuCloseButton.focus({ preventScroll: true });
        });
        menuCloseButton.addEventListener('click', function () { closeSiteMenu(true); });
        siteMenu.addEventListener('click', function (event) {
          if (event.target === siteMenu) closeSiteMenu(true);
          if (event.target.closest('a')) closeSiteMenu(false);
        });
        document.addEventListener('keydown', function (event) {
          if (event.key === 'Escape' && siteMenu.classList.contains('is-open')) {
            event.preventDefault();
            closeSiteMenu(true);
          }
        });
      }
      initializeDiscordHeader();
      if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
    } catch (error) {
      console.error('Blogbaza: error al cargar el encabezado compartido.', error);
    }
  }


  function initializeDiscordHeader() {
    const root = document.getElementById('discordAuth');
    if (!root || root.dataset.initialized === 'true') return;
    root.dataset.initialized = 'true';
    const login = document.getElementById('discordLoginBtn');
    const profile = document.getElementById('discordProfile');
    const avatarButton = document.getElementById('discordAvatarBtn');
    const profileMenu = document.getElementById('discordProfileMenu');
    const avatar = document.getElementById('discordAvatar');
    const menuAvatar = document.getElementById('discordMenuAvatar');
    const fallback = document.getElementById('discordAvatarFallback');
    const logout = document.getElementById('discordLogoutBtn');
    const displayName = document.getElementById('discordDisplayName');
    const username = document.getElementById('discordUsername');
    const siteMenuGuest = document.getElementById('siteMenuGuest');
    const siteMenuUser = document.getElementById('siteMenuUser');
    const siteMenuAvatar = document.getElementById('siteMenuAvatar');
    const siteMenuAvatarFallback = document.getElementById('siteMenuAvatarFallback');
    const siteMenuDisplayName = document.getElementById('siteMenuDisplayName');
    const siteMenuUsername = document.getElementById('siteMenuUsername');
    const menuWrapper = root.parentElement ? root.parentElement.querySelector('.dropdown-wrapper') : null;
    let isAuthenticated = false;

    function closeMenu() {
      profileMenu.classList.remove('is-open');
      avatarButton.classList.remove('is-animating');
      profileMenu.setAttribute('aria-hidden', 'true');
      avatarButton.setAttribute('aria-expanded', 'false');
    }
    function setAvatarImage(user) {
      const id = String(user.id || '');
      const hash = String(user.avatar || '');
      let imageUrl = user.profile && /^https:\/\//i.test(String(user.profile.avatarUrl || ''))
        ? String(user.profile.avatarUrl) : '';
      if (!imageUrl && /^\d{17,20}$/.test(id) && /^[a-f0-9]{20,40}$/i.test(hash)) {
        imageUrl = 'https://cdn.discordapp.com/avatars/' + id + '/' + hash + '.png?size=128';
      } else if (!imageUrl && /^\d{17,20}$/.test(id)) {
        try { imageUrl = 'https://cdn.discordapp.com/embed/avatars/' + Number((BigInt(id) >> 22n) % 6n) + '.png'; } catch (_) {}
      }
      [avatar, menuAvatar, siteMenuAvatar].filter(Boolean).forEach(function (image) {
        image.hidden = !imageUrl;
        image.onerror = function () {
          image.hidden = true;
          if (image === avatar) fallback.hidden = false;
          if (image === siteMenuAvatar && siteMenuAvatarFallback) siteMenuAvatarFallback.hidden = false;
        };
        if (imageUrl) image.src = imageUrl;
        else image.removeAttribute('src');
      });
      fallback.textContent = (user.globalName || user.username || 'U').trim().charAt(0).toUpperCase();
      fallback.hidden = !!imageUrl;
      if (siteMenuAvatarFallback) siteMenuAvatarFallback.hidden = !!imageUrl;
    }
    function showAuthenticatedUser(user) {
      if (!user || !user.id || !user.username) return;
      isAuthenticated = true;
      displayName.textContent = String(user.globalName || user.username).slice(0, 100);
      username.textContent = '@' + String(user.profile && user.profile.username || user.username).slice(0, 100);
      setAvatarImage(user);
      root.classList.add('is-authenticated');
      login.classList.add('hidden');
      login.setAttribute('aria-hidden', 'true');
      profile.classList.remove('hidden');
      if (siteMenuGuest) siteMenuGuest.hidden = true;
      if (siteMenuUser) siteMenuUser.hidden = false;
      if (siteMenuDisplayName) siteMenuDisplayName.textContent = String(user.globalName || user.username).slice(0, 100);
      if (siteMenuUsername) siteMenuUsername.textContent = '@' + String(user.profile && user.profile.username || user.username).slice(0, 100);
    }

    avatarButton.addEventListener('click', function (event) {
      event.stopPropagation();
      const open = !profileMenu.classList.contains('is-open');
      profileMenu.classList.toggle('is-open', open);
      avatarButton.classList.toggle('is-animating', open);
      profileMenu.setAttribute('aria-hidden', open ? 'false' : 'true');
      avatarButton.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    profileMenu.addEventListener('click', function (event) { event.stopPropagation(); });
    document.addEventListener('click', closeMenu);
    document.addEventListener('keydown', function (event) { if (event.key === 'Escape') closeMenu(); });

    logout.addEventListener('click', async function () {
      logout.disabled = true;
      try {
        const response = await fetch('/api/auth/discord/logout', {
          method: 'POST', credentials: 'same-origin',
          headers: { 'Accept': 'application/json' }
        });
        if (!response.ok) throw new Error('No se pudo cerrar la sesión.');
        window.location.reload();
      } catch (error) {
        console.error('Blogbaza: no se pudo cerrar la sesión de Discord.', error);
        logout.disabled = false;
      }
    });

    fetch('/api/auth/discord/me', {
      method: 'GET', credentials: 'same-origin',
      headers: { 'Accept': 'application/json' }, cache: 'no-store'
    }).then(function (response) {
      if (!response.ok) return null;
      return response.json();
    }).then(function (payload) {
      if (payload && payload.authenticated && payload.user) showAuthenticatedUser(payload.user);
    }).catch(function (error) {
      console.warn('Blogbaza: no se pudo consultar la sesión de Discord.', error);
    }).finally(function () {
      if (!isAuthenticated) {
        if (siteMenuGuest) siteMenuGuest.hidden = false;
        root.classList.add('is-guest');
        if (menuWrapper) menuWrapper.classList.add('discord-login-arriving');
      }
      root.classList.add('is-ready');
      root.style.visibility = 'visible';
    });
  }

  function initializeLanguageTranslator() {
    const selector = document.getElementById('siteMenuLanguageSelector');
    if (!selector) return;

    let translateTarget = document.getElementById('google_translate_element');
    if (!translateTarget) {
      translateTarget = document.createElement('div');
      translateTarget.id = 'google_translate_element';
      translateTarget.setAttribute('aria-hidden', 'true');
      document.body.appendChild(translateTarget);
    }

    function syncLanguageSelector() {
      const match = document.cookie.match(/(?:^|;) *googtrans=([^;]*)/);
      if (!match || !match[1]) return;
      const language = match[1].split('/').pop();
      if (language && selector.querySelector('option[value="' + language + '"]')) {
        selector.value = language;
      }
    }

    window.googleTranslateElementInit = function () {
      if (!window.google || !window.google.translate || !window.google.translate.TranslateElement) return;
      new window.google.translate.TranslateElement({
        pageLanguage: 'es',
        autoDisplay: false
      }, 'google_translate_element');
      syncLanguageSelector();
    };

    if (!document.getElementById('blogbaza-google-translate-script')) {
      const script = document.createElement('script');
      script.id = 'blogbaza-google-translate-script';
      script.type = 'text/javascript';
      script.async = true;
      script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
      document.head.appendChild(script);
    }

    if (!selector.dataset.blogbazaBound) {
      selector.dataset.blogbazaBound = 'true';
      selector.addEventListener('change', function () {
        const language = selector.value;
        const domain = window.location.hostname;
        document.cookie = 'googtrans=/es/' + language + '; path=/;';
        if (domain) {
          document.cookie = 'googtrans=/es/' + language + '; path=/; domain=' + domain + ';';
        }
        const googleSelector = document.querySelector('.goog-te-combo');
        if (googleSelector) {
          googleSelector.value = language;
          googleSelector.dispatchEvent(new Event('change'));
        } else {
          window.location.reload();
        }
      });
    }
    syncLanguageSelector();
  }

  function initializeAppearance() {
    const root = document.documentElement;
    const storageKey = 'blogbaza-appearance';
    const systemTheme = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    let preference = 'dark';
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (['dark', 'light', 'auto'].includes(saved)) preference = saved;
    } catch (error) {
      // La apariencia sigue funcionando aunque el almacenamiento esté bloqueado.
    }
    function applyAppearance() {
      const effective = preference === 'auto'
        ? (systemTheme && systemTheme.matches ? 'dark' : 'light')
        : preference;
      root.setAttribute('data-theme', effective);
      document.querySelectorAll('[data-theme-choice]').forEach(function (button) {
        button.setAttribute('aria-pressed', button.getAttribute('data-theme-choice') === preference ? 'true' : 'false');
      });
    }
    document.addEventListener('click', function (event) {
      const button = event.target.closest('[data-theme-choice]');
      if (!button) return;
      const next = button.getAttribute('data-theme-choice');
      if (!['dark', 'light', 'auto'].includes(next)) return;
      preference = next;
      try { window.localStorage.setItem(storageKey, preference); } catch (error) {}
      applyAppearance();
    });
    if (systemTheme) {
      const onSystemThemeChange = function () { if (preference === 'auto') applyAppearance(); };
      if (systemTheme.addEventListener) systemTheme.addEventListener('change', onSystemThemeChange);
      else if (systemTheme.addListener) systemTheme.addListener(onSystemThemeChange);
    }
    applyAppearance();
  }

  function initializeComponents() {
    loadHeader();
    initializeAppearance();
    loadMobileBottomNav();
    loadFooter();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeComponents, { once: true });
  } else {
    initializeComponents();
  }
})();
