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

  const API_BASE_URL = 'https://blogbaza-api.rxxsk8.workers.dev';
  const FALLBACK_JSON_URL = 'https://raw.githubusercontent.com/RXxsk/Blogbaza/main/data';

  const CONTENT_TYPES = {
    noticias: { endpoint: '/api/noticias', json: 'noticias.json' },
    posts: { endpoint: '/api/posts', json: 'posts.json' },
    repos: { endpoint: '/api/repos', json: 'repos.json' },
    videos: { endpoint: '/api/videos', json: 'videos.json' }
  };

  function extractItems(payload, type) {
    if (Array.isArray(payload)) return payload;
    if (!payload || typeof payload !== 'object') return null;

    // Respuestas habituales de la API y de los respaldos JSON.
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
   * Obtiene publicaciones de un tipo.
   * Si Worker responde correctamente con [], se respeta el vacío:
   * no se mezclan publicaciones antiguas del respaldo.
   *
   * @param {'noticias'|'posts'|'repos'|'videos'} type
   * @param {{allowFallback?: boolean}} options
   * @returns {Promise<{items: Array, source: 'cloudflare'|'json'}>}
   */
  async function getContent(type, options) {
    const config = CONTENT_TYPES[type];
    if (!config) {
      throw new Error('Tipo de contenido no reconocido: ' + type);
    }

    const settings = Object.assign({ allowFallback: true }, options || {});

    try {
      const payload = await readJson(API_BASE_URL + config.endpoint);
      const items = extractItems(payload, type);

      if (items === null) {
        throw new Error('La respuesta de Cloudflare no contiene una lista válida');
      }

      // Las fuentes históricas siguen en el respaldo JSON mientras se completa
      // su migración a D1. Si la API aún no tiene registros, recuperarlas solo
      // para "repos" evita mostrar un catálogo vacío sin alterar otros módulos.
      if (type === 'repos' && items.length === 0 && settings.allowFallback) {
        const fallbackPayload = await readJson(
          FALLBACK_JSON_URL + '/' + config.json
        );
        const fallbackItems = extractItems(fallbackPayload, type);

        if (fallbackItems === null) {
          throw new Error('El respaldo JSON no contiene una lista válida');
        }

        return { items: fallbackItems, source: 'json' };
      }

      return { items: items, source: 'cloudflare' };
    } catch (apiError) {
      if (!settings.allowFallback) throw apiError;

      const fallbackPayload = await readJson(
        FALLBACK_JSON_URL + '/' + config.json
      );
      const fallbackItems = extractItems(fallbackPayload, type);

      if (fallbackItems === null) {
        throw new Error('El respaldo JSON no contiene una lista válida');
      }

      return { items: fallbackItems, source: 'json' };
    }
  }

  window.BlogbazaDataLoader = Object.freeze({
    getContent: getContent,
    apiBaseUrl: API_BASE_URL,
    fallbackBaseUrl: FALLBACK_JSON_URL,
    contentTypes: Object.freeze(Object.keys(CONTENT_TYPES))
  });
})(window);
