(function () {
  'use strict';

  // Disuasión de menús contextuales para enlaces, botones e imágenes.
  // La selección y copia normal de texto permanece disponible.
  if (window.__blogbazaInteractionProtectionLoaded) return;
  window.__blogbazaInteractionProtectionLoaded = true;

  function closestElement(target, selector) {
    return target && target.closest ? target.closest(selector) : null;
  }

  document.addEventListener('contextmenu', function (event) {
    const target = event.target;
    if (closestElement(target, 'input, textarea, select, [contenteditable="true"], [contenteditable=""]')) {
      return;
    }

    // No mostrar menús que expongan acciones como copiar/abrir/guardar enlaces o imágenes.
    if (closestElement(target, 'a[href], img, button, [role="button"], [role="link"]')) {
      event.preventDefault();
      return;
    }

    const selection = window.getSelection ? String(window.getSelection()) : '';
    if (!selection.trim()) event.preventDefault();
  }, true);

  // Evita arrastrar enlaces o imágenes al escritorio/barra de direcciones.
  document.addEventListener('dragstart', function (event) {
    if (closestElement(event.target, 'a[href], img')) event.preventDefault();
  }, true);

  // Mantiene habilitada la selección de texto y los eventos normales de copiar/pegar.
})();
