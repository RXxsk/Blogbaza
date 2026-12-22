(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', async function () {
    const intro = document.getElementById('xboxAchievementIntro');
    const toast = document.getElementById('xboxAchievementToast');
    const audio = document.getElementById('xboxAchievementSound');
    const audioButton = document.getElementById('xboxAchievementAudio');
    if (!intro || !toast || !audio) return;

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

      // Se marca antes de iniciar la secuencia para evitar repeticiones por recargas.
      window.localStorage.setItem(shownKey, '1');
      window.localStorage.removeItem(pendingKey);
    } catch (error) {
      console.warn('No se pudo confirmar el inicio de sesión para el logro Xbox.', error);
      return;
    }

    let hideTimer = null;
    let dismissed = false;
    let audioStarted = false;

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

    async function playAchievementSound() {
      if (audioStarted) return;
      audioStarted = true;
      audio.volume = 0.85;
      try {
        audio.currentTime = 0;
        await audio.play();
        if (audioButton) audioButton.hidden = true;
        startDisplayTimer(8500);
      } catch (playError) {
        // Una redirección OAuth no conserva el permiso de reproducción automática
        // en todos los navegadores. Se ofrece un control solo si el navegador lo exige.
        if (audioButton) {
          audioButton.hidden = false;
          audioButton.disabled = false;
          audioButton.textContent = 'Activar sonido del logro';
          audioButton.addEventListener('click', async function retryAudio() {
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
          });
        }
        startDisplayTimer(8500);
      }
    }

    // Primera escena: emblema Xbox y partículas durante tres segundos.
    intro.hidden = false;
    intro.setAttribute('aria-hidden', 'false');
    await new Promise(function (resolve) {
      window.setTimeout(resolve, 3000);
    });

    intro.classList.add('is-exiting');
    await new Promise(function (resolve) {
      window.setTimeout(resolve, 430);
    });
    intro.hidden = true;
    intro.setAttribute('aria-hidden', 'true');

    // Segunda escena: entra la tarjeta de logro y se intenta reproducir el MP3.
    toast.hidden = false;
    toast.classList.remove('is-leaving');
    toast.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(function () {
      toast.classList.add('is-visible');
    });

    await playAchievementSound();
    audio.addEventListener('ended', hideAchievement, { once: true });
  });
})();