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

      if (!response.ok) {
        throw new Error('No se pudo cargar la navegación (' + response.status + ')');
      }

      mount.outerHTML = await response.text();

      const currentPage = mount.getAttribute('data-page') ||
        window.location.pathname.split('/').pop().replace(/\.html?$/i, '') ||
        'index';

      const pageKey = currentPage === 'index' || currentPage === '' ? 'home' : currentPage;
      const nav = document.querySelector('.mobile-bottom-nav');

      if (nav) {
        nav.querySelectorAll('[data-nav-key]').forEach(function (link) {
          const isActive = link.getAttribute('data-nav-key') === pageKey;
          link.classList.toggle('active', isActive);
          if (isActive) {
            link.setAttribute('aria-current', 'page');
          } else {
            link.removeAttribute('aria-current');
          }
        });
      }

      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    } catch (error) {
      console.error('Blogbaza: error al cargar la navegación móvil compartida.', error);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadMobileBottomNav, { once: true });
  } else {
    loadMobileBottomNav();
  }
})();
