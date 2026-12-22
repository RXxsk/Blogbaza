(function (global) {
  'use strict';

  // Reproductor visual reutilizable. No depende de Discord, OAuth ni localStorage.
  async function play(root, options) {
    if (!root || !root.matches || !root.matches('[data-xbox-achievement-component]')) {
      return Promise.reject(new Error('Se requiere el contenedor del componente Xbox Achievement.'));
    }

    const settings = Object.assign({
      introText: 'Congratulations',
      kicker: 'LOGRO DESBLOQUEADO',
      title: 'Registro exitoso',
      subtitle: 'Baza Gamer Blood',
      soundSrc: '/assets/audio/xbox-achievement.mp3',
      introDuration: 3000,
      displayDuration: 8500,
      volume: 0.85
    }, options || {});

    const intro = root.querySelector('[data-xbox-intro]');
    const toast = root.querySelector('[data-xbox-toast]');
    const audio = root.querySelector('[data-xbox-audio]');
    const audioButton = root.querySelector('[data-xbox-audio-button]');
    if (!intro || !toast || !audio || !audioButton) {
      return Promise.reject(new Error('La plantilla Xbox Achievement está incompleta.'));
    }

    root.querySelector('[data-xbox-intro-text]').textContent = String(settings.introText);
    root.querySelector('[data-xbox-kicker]').textContent = String(settings.kicker);
    root.querySelector('[data-xbox-title]').textContent = String(settings.title);
    root.querySelector('[data-xbox-subtitle]').textContent = String(settings.subtitle);
    if (settings.soundSrc) audio.src = String(settings.soundSrc);
    else audio.removeAttribute('src');

    let dismissed = false;
    let hideTimer = null;
    let retryBound = false;
    const wait = ms => new Promise(resolve => global.setTimeout(resolve, ms));

    function hideToast() {
      if (dismissed) return;
      dismissed = true;
      if (hideTimer) global.clearTimeout(hideTimer);
      toast.classList.remove('is-visible');
      toast.classList.add('is-leaving');
      toast.setAttribute('aria-hidden', 'true');
      global.setTimeout(() => { toast.hidden = true; }, 400);
    }

    function setDisplayTimer() {
      if (hideTimer) global.clearTimeout(hideTimer);
      hideTimer = global.setTimeout(hideToast, Math.max(1000, Number(settings.displayDuration) || 8500));
    }

    async function playSound() {
      if (!settings.soundSrc) {
        audioButton.hidden = true;
        setDisplayTimer();
        return;
      }
      audio.volume = Math.min(1, Math.max(0, Number(settings.volume)));
      try {
        audio.currentTime = 0;
        await audio.play();
        audioButton.hidden = true;
      } catch (error) {
        audioButton.hidden = false;
        audioButton.disabled = false;
        audioButton.textContent = 'Activar sonido del logro';
        if (!retryBound) {
          retryBound = true;
          audioButton.addEventListener('click', async function () {
            audioButton.disabled = true;
            try {
              audio.currentTime = 0;
              await audio.play();
              audioButton.hidden = true;
              setDisplayTimer();
            } catch (retryError) {
              audioButton.disabled = false;
              audioButton.textContent = 'Toca para volver a intentar el sonido';
            }
          });
        }
      }
      setDisplayTimer();
    }

    dismissed = false;
    intro.hidden = false;
    intro.classList.remove('is-exiting');
    intro.setAttribute('aria-hidden', 'false');
    await wait(Math.max(0, Number(settings.introDuration) || 0));
    intro.classList.add('is-exiting');
    await wait(430);
    intro.hidden = true;
    intro.setAttribute('aria-hidden', 'true');

    toast.hidden = false;
    toast.classList.remove('is-leaving');
    toast.setAttribute('aria-hidden', 'false');
    global.requestAnimationFrame(() => toast.classList.add('is-visible'));
    audio.addEventListener('ended', hideToast, { once: true });
    await playSound();
  }

  global.BlogbazaXboxAchievement = Object.freeze({ play: play });
})(window);
