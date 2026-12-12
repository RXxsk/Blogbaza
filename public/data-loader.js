/**
 * Blogbaza — Cargador centralizado de contenido
 * Prioridad: Cloudflare Worker + D1.
 * Respaldo: archivos JSON públicos de GitHub.
 *
 * Este archivo solo expone utilidades. No modifica el DOM ni inicia
 * cargas automáticamente; cada página decidirá cuándo y cómo renderizar.
 */
(function (window) {
  'use strict';

  const API_BASE_URL = 'https://blogbaza-api.rxxsk.workers.dev';
  const CONTENT_TYPES = {
    noticias: { endpoint: '/api/noticias' },
    posts: { endpoint: '/api/posts' },
    repos: { endpoint: '/api/repos' },
    videos: { endpoint: '/api/videos' }
  };

  function extractItems(payload, type) {
    if (Array.isArray(payload)) return payload;
    if (!payload || typeof payload !== 'object') return null;

    // Formatos de respuesta admitidos por Cloudflare Worker.
    const candidates = [
      payload[type],
      payload.items,
      payload.data,
      payload.results
    ];

    for (const candidate of candidates) {
      if (Array.isArray(candidate)) return candidate;

      if (candidate && typeof candidate === 'object') {
        const nested = [
          candidate[type],
          candidate.items,
          candidate.results
        ];
        for (const value of nested) {
          if (Array.isArray(value)) return value;
        }
      }
    }

    return null;
  }

  async function readJson(url) {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store'
    });

    if (!response.ok) {
      throw new Error('Solicitud fallida (' + response.status + ')');
    }

    return response.json();
  }

  /**
   * Obtiene publicaciones exclusivamente desde Cloudflare Worker.
   * Un error de API se propaga a la página; no se consulta ningún JSON.
   *
   * @param {'noticias'|'posts'|'repos'|'videos'} type
   * @returns {Promise<{items: Array, source: 'cloudflare'}>}
   */
  async function getContent(type) {
    const config = CONTENT_TYPES[type];
    if (!config) {
      throw new Error('Tipo de contenido no reconocido: ' + type);
    }

    const payload = await readJson(API_BASE_URL + config.endpoint);
    const items = extractItems(payload, type);

    if (items === null) {
      throw new Error('La respuesta de Cloudflare no contiene una lista válida');
    }

    return { items: items, source: 'cloudflare' };
  }

  window.BlogbazaDataLoader = Object.freeze({
    getContent: getContent,
    apiBaseUrl: API_BASE_URL,
    contentTypes: Object.freeze(Object.keys(CONTENT_TYPES))
  });
})(window);
