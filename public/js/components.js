(function () {
  'use strict';



  // Al regresar con el historial, evita que el puntero deje la campana visualmente resaltada.
  window.addEventListener('pageshow', function () {
    const bell = document.getElementById('discordNotificationsBtn');
    if (!bell) return;
    bell.blur();
    document.documentElement.classList.add('bb-reset-bell-hover');
    const clearBellReset = function () {
      document.documentElement.classList.remove('bb-reset-bell-hover');
      window.removeEventListener('pointermove', clearBellReset);
      window.removeEventListener('pointerdown', clearBellReset);
    };
    window.addEventListener('pointermove', clearBellReset, { once: true, passive: true });
    window.addEventListener('pointerdown', clearBellReset, { once: true, passive: true });
  });

  async function loadMobileBottomNav() {
    const mount = document.querySelector('[data-blogbaza-component="mobile-bottom-nav"]');
    if (!mount || mount.dataset.loading === 'true') return;
    mount.dataset.loading = 'true';

    try {
      const response = await fetch('/components/mobile-bottom-nav.html', {
        method: 'GET',
        headers: { Accept: 'text/html' },
        cache: 'no-cache'
      });
      if (!response.ok) throw new Error('No se pudo cargar la navegación móvil (' + response.status + ')');

      const markup = await response.text();
      const wrapper = document.createElement('div');
      wrapper.innerHTML = markup;
      const nav = wrapper.querySelector('.mobile-bottom-nav');
      if (!nav) throw new Error('La plantilla de navegación móvil no es válida');

      const page = mount.getAttribute('data-page') || '';
      nav.setAttribute('data-page', page);
      nav.querySelectorAll('a.mobile-nav-item').forEach(function (link) {
        const active = link.getAttribute('data-nav-key') === page;
        link.classList.toggle('active', active);
        if (active) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
        if (page === 'admin' && link.hasAttribute('data-nav-hide-on-admin')) link.hidden = true;
      });

      mount.replaceWith(nav);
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
      try {
        if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons({ root: nav });
      } finally {
        // Mostrar la barra solo cuando el componente y sus iconos estén preparados.
        nav.classList.add('is-ready');
      }
    } catch (error) {
      console.error('Blogbaza: error al cargar la navegación móvil compartida.', error);
      mount.removeAttribute('data-loading');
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
      const copyElement = footer.querySelector('[data-footer-copy]');
      copyElement.textContent = copy;
      if (mount.getAttribute('data-footer-variant') === 'repos') {
        footer.classList.add('footer-repos');
        const copyParts = copy.split(/\n/, 2);
        if (copyParts.length === 2) {
          const brandLine = document.createElement('span');
          brandLine.className = 'footer-repos-brand';
          brandLine.textContent = copyParts[0];
          const description = document.createElement('span');
          description.className = 'footer-repos-description';
          description.textContent = copyParts[1];
          copyElement.replaceChildren(brandLine, description);
        }
      }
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


  function loadHeader() {
    if (!document.querySelector('.navbar')) return;
    try {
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
          // No capturar el puntero en un clic normal: hacerlo aquí puede
          // cambiar el destino del evento click e impedir que los enlaces naveguen.
        });

        desktopNav.addEventListener('pointermove', function (event) {
          if (!isDragging || event.pointerId !== activePointerId) return;
          const distance = event.clientX - startX;
          if (Math.abs(distance) > 5) {
            moved = true;
            // Capturar solo cuando ya existe un arrastre real.
            if (desktopNav.setPointerCapture && !desktopNav.hasPointerCapture(event.pointerId)) {
              desktopNav.setPointerCapture(event.pointerId);
            }
          }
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

        document.addEventListener('pointerup', stopDragging);
        document.addEventListener('pointercancel', stopDragging);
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
    const loginNotice = document.getElementById('discordLoginNotice');
    const loginNoticeButton = document.getElementById('discordLoginNoticeLogin');
    const loginNoticeDismiss = document.getElementById('discordLoginNoticeDismiss');
    // El aviso debe vivir directamente en body para escapar del contexto de apilamiento del navbar.
    if (loginNotice && loginNotice.parentElement !== document.body) document.body.appendChild(loginNotice);
    let loginNoticeIntroTimer = null;

    function closeLoginNotice() {
      if (!loginNotice) return;
      loginNotice.classList.remove('is-open', 'is-intro');
      if (loginNoticeIntroTimer) { clearTimeout(loginNoticeIntroTimer); loginNoticeIntroTimer = null; }
      loginNotice.setAttribute('aria-hidden', 'true');
    }
    function openLoginNotice() {
      if (!loginNotice || isAuthenticated) return;
      if (loginNoticeIntroTimer) clearTimeout(loginNoticeIntroTimer);
      loginNotice.classList.add('is-open', 'is-intro');
      loginNotice.setAttribute('aria-hidden', 'false');
      loginNoticeIntroTimer = setTimeout(function () {
        loginNotice.classList.remove('is-intro');
        loginNoticeIntroTimer = null;
        if (loginNoticeDismiss) loginNoticeDismiss.focus();
      }, 720);
    }
    if (login) login.addEventListener('click', function (event) {
      if (isAuthenticated || !loginNotice) return;
      event.preventDefault();
      openLoginNotice();
    });
    let discordRedirectStarted = false;
    const redirectOverlay = document.getElementById('discordRedirectOverlay');

    if (loginNoticeButton) loginNoticeButton.addEventListener('click', function () {
      if (discordRedirectStarted) return;
      discordRedirectStarted = true;
      loginNoticeButton.disabled = true;
      if (loginNoticeDismiss) loginNoticeDismiss.disabled = true;
      closeLoginNotice();
      try {
        window.localStorage.setItem('bbDiscordAchievementPending', String(Date.now()));
      } catch (storageError) {}

      if (redirectOverlay) {
        redirectOverlay.classList.add('is-active');
        redirectOverlay.setAttribute('aria-hidden', 'false');
        document.body.classList.add('discord-redirecting');
      }

      window.setTimeout(function () {
        window.location.assign('/api/auth/discord/start');
      }, 1350);
    });
    if (loginNoticeDismiss) loginNoticeDismiss.addEventListener('click', closeLoginNotice);
    if (loginNotice) {
      loginNotice.addEventListener('click', function (event) {
        if (event.target === loginNotice) closeLoginNotice();
      });
    }
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && loginNotice && loginNotice.classList.contains('is-open')) closeLoginNotice();
    });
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
    function refreshDiscordNotificationBell() {
      const bell = document.getElementById('discordNotificationsBtn');
      const countNode = document.getElementById('discordNotificationsCount');
      if (!bell || !countNode) return;
      // La campana es un acceso permanente para cualquier usuario autenticado.
      bell.classList.remove('hidden');
      bell.setAttribute('aria-label', 'Abrir notificaciones');
      bell.title = 'Notificaciones';
      countNode.hidden = true;
      countNode.textContent = '';
      // En la bandeja ya se están consultando los avisos: no mostrar el contador allí.
      if (document.body.classList.contains('bb-notifications-page-shell')) return;
      fetch('/api/notifications', { credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store' })
        .then(response => response.ok ? response.json() : null)
        .then(payload => {
          if (!payload || !Array.isArray(payload.notifications)) return;
          const unread = payload.notifications.filter(item => !item.read_at).length;
          countNode.textContent = unread > 99 ? '99+' : String(unread);
          countNode.hidden = unread < 1;
          bell.setAttribute('aria-label', unread ? unread + ' notificaciones sin leer' : 'Abrir notificaciones');
          bell.title = unread ? unread + ' notificaciones sin leer' : 'Notificaciones';
        })
        .catch(() => {
          // El acceso sigue disponible aunque falle temporalmente la consulta del contador.
          countNode.hidden = true;
          countNode.textContent = '';
        });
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
      refreshDiscordNotificationBell();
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

        if (language === 'es') {
          const expired = 'googtrans=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/;';
          document.cookie = expired;
          if (domain) {
            document.cookie = expired + ' domain=' + domain + ';';
            document.cookie = expired + ' domain=.' + domain + ';';
          }
          window.location.reload();
          return;
        }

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

  function loadInteractionProtection() {
    if (document.getElementById('blogbaza-interaction-protection')) return;
    const script = document.createElement('script');
    script.id = 'blogbaza-interaction-protection';
    script.src = '/js/interaction-protection.js';
    script.defer = true;
    document.head.appendChild(script);
  }

  function initializeComponents() {
    loadInteractionProtection();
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
