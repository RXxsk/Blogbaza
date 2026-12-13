(function () {
  'use strict';

  const byId = function (id) { return document.getElementById(id); };
  const card = byId('bbProfileCard');
  const login = byId('bbProfileLogin');
  const form = byId('bbProfileForm');
  const usernameInput = byId('bbProfileUsername');
  const avatarInput = byId('bbProfileAvatarUrl');
  const bannerInput = byId('bbProfileBannerUrl');
  const avatarImage = byId('bbProfileAvatarImage');
  const avatarFallback = byId('bbProfileAvatarFallback');
  const bannerImage = byId('bbProfileBannerImage');
  const displayName = byId('bbProfileDisplayName');
  const handle = byId('bbProfileHandle');
  const saveButton = byId('bbProfileSave');
  const status = byId('bbProfileStatus');
  let defaultAvatarUrl = '';

  function setStatus(message, state) {
    status.textContent = message || '';
    status.dataset.state = state || '';
  }
  function setImage(image, url, fallback) {
    const safeUrl = String(url || '').trim();
    if (!safeUrl) {
      image.hidden = true;
      image.removeAttribute('src');
      if (fallback) fallback.hidden = false;
      return;
    }
    image.onerror = function () {
      image.hidden = true;
      if (fallback) fallback.hidden = false;
    };
    image.onload = function () {
      image.hidden = false;
      if (fallback) fallback.hidden = true;
    };
    image.src = safeUrl;
  }
  function updatePreview() {
    const name = usernameInput.value.trim() || 'usuario';
    displayName.textContent = name;
    handle.textContent = '@' + name;
    setImage(avatarImage, avatarInput.value.trim() || defaultAvatarUrl, avatarFallback);
    setImage(bannerImage, bannerInput.value.trim(), null);
  }
  function validateImageUrl(value) {
    if (!value.trim()) return true;
    try { return new URL(value).protocol === 'https:'; } catch (_) { return false; }
  }

  [usernameInput, avatarInput, bannerInput].forEach(function (input) {
    input.addEventListener('input', updatePreview);
  });

  fetch('/api/auth/profile', {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    cache: 'no-store'
  }).then(function (response) {
    if (response.status === 401) {
      login.hidden = false;
      return null;
    }
    if (!response.ok) throw new Error('No se pudo cargar tu perfil.');
    return response.json();
  }).then(function (payload) {
    if (!payload || !payload.profile) return;
    const profile = payload.profile;
    defaultAvatarUrl = profile.defaultAvatarUrl || '';
    usernameInput.value = profile.username || '';
    avatarInput.value = profile.avatarUrl || '';
    bannerInput.value = profile.bannerUrl || '';
    card.hidden = false;
    updatePreview();
    if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();
  }).catch(function (error) {
    setStatus(error.message || 'Ocurrió un error al cargar tu perfil.', 'error');
    card.hidden = false;
  });

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    const username = usernameInput.value.trim();
    if (!/^[A-Za-z0-9_.-]{3,32}$/.test(username)) {
      setStatus('Revisa el nombre de usuario: debe tener entre 3 y 32 caracteres válidos.', 'error');
      usernameInput.focus();
      return;
    }
    if (!validateImageUrl(avatarInput.value) || !validateImageUrl(bannerInput.value)) {
      setStatus('Los enlaces de imagen deben ser URL HTTPS válidas.', 'error');
      return;
    }
    saveButton.disabled = true;
    setStatus('Guardando cambios…', '');
    try {
      const response = await fetch('/api/auth/profile', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          username: username,
          avatarUrl: avatarInput.value.trim(),
          bannerUrl: bannerInput.value.trim()
        })
      });
      const payload = await response.json().catch(function () { return {}; });
      if (!response.ok || !payload.success) throw new Error(payload.error || 'No se pudieron guardar los cambios.');
      setStatus('Tu perfil se actualizó correctamente.', 'success');
      updatePreview();
    } catch (error) {
      setStatus(error.message || 'No se pudieron guardar los cambios.', 'error');
    } finally {
      saveButton.disabled = false;
    }
  });
})();
