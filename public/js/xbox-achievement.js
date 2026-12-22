(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', async function () {
    const toast = document.getElementById('xboxAchievementToast');
    const audio = document.getElementById('xboxAchievementSound');
    const audioButton = document.getElementById('xboxAchievementAudio');
    if (!toast || !audio) return;

    const pendingKey = 'bbDiscordAchievementPending';
    const shownKey = 'bbDiscordAchievementShown';
    let pendingAt = 0;

    try {
      pendingAt = Number(window.localStorage.getItem(pendingKey)) || 0;
      if (!pendingAt || Date.now() - pendingAt > 15 * 60 * 1000 ||
          window.localStorage.getItem(shownKey) === '1') {
        if (pendingAt && Date.now() - pendingAt > 15 * 60 * 1000) {
          window.localStorage.removeItem(pendingKey);
        }
        return;
      }
    } catch (storageError) {
      return;
    }

    try {
      const response = await fetch('/api/auth/discord/me', {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
        cache: 'no-store'
      });
      if (!response.ok) {
        window.localStorage.removeItem(pendingKey);
        return;
      }
      const payload = await response.json();
      if (!payload || !payload.authenticated || !payload.user || !payload.user.id) {
        window.localStorage.removeItem(pendingKey);
        return;
      }

      // Se marca antes de mostrar para impedir repeticiones por recargas o reingresos.
      window.localStorage.setItem(shownKey, '1');
      window.localStorage.removeItem(pendingKey);
    } catch (error) {
      console.warn('No se pudo confirmar el inicio de sesión para el logro Xbox.', error);
      return;
    }

    let hideTimer = null;
    let dismissed = false;

    function hideAchievement() {
      if (dismissed) return;
      dismissed = true;
      if (hideTimer) window.clearTimeout(hideTimer);
      toast.classList.remove('is-visible');
      toast.classList.add('is-leaving');
      toast.setAttribute('aria-hidden', 'true');
      window.setTimeout(function () {
        toast.hidden = true;
      }, 400);
    }

    function startDisplayTimer(duration) {
      if (hideTimer) window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(hideAchievement, duration);
    }

    toast.hidden = false;
    toast.classList.remove('is-leaving');
    toast.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(function () {
      toast.classList.add('is-visible');
    });

    audio.volume = 0.85;
    audio.currentTime = 0;
    try {
      const playback = audio.play();
      if (playback && typeof playback.then === 'function') {
        await playback;
      }
      startDisplayTimer(8500);
    } catch (playError) {
      // Los navegadores pueden bloquear audio automático tras una redirección OAuth.
      if (audioButton) {
        audioButton.hidden = false;
        audioButton.addEventListener('click', async function () {
          audioButton.disabled = true;
          try {
            audio.currentTime = 0;
            await audio.play();
            audioButton.hidden = true;
            startDisplayTimer(8500);
          } catch (error) {
            audioButton.disabled = false;
            audioButton.textContent = 'Toca para volver a intentar el sonido';
          }
        }, { once: true });
      }
      startDisplayTimer(8500);
    }

    audio.addEventListener('ended', hideAchievement, { once: true });
  });
})();