/**
 * Blogbaza — Cargador centralizado de contenido
 * Fuente única: Cloudflare Worker + D1.
 *
 * Este archivo solo expone utilidades. No modifica el DOM ni inicia
 * cargas automáticamente; cada página decidirá cuándo y cómo renderizar.
 */
(function (window) {
  'use strict';

  const API_BASE_URL = 'https://blogbaza-api.rxxsk8.workers.dev';
  const CONTENT_TYPES = {
    noticias: { endpoint: '/api/noticias' },
    posts: { endpoint: '/api/posts' },
    repos: { endpoint: '/api/repos' },
    videos: { endpoint: '/api/videos' }
  };

  function extractItems(payload, type) {
    if (Array.isArray(payload)) return payload;
    if (!payload || typeof payload !== 'object') return null;

    // Formatos habituales de respuesta de la API.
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

  async function getContent(type, limit) {
    const config = CONTENT_TYPES[type];
    if (!config) {
      throw new Error('Tipo de contenido no reconocido: ' + type);
    }

    const requestedLimit = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 500) : null;
    const endpoint = config.endpoint + (requestedLimit ? '?limit=' + requestedLimit : '');
    const response = await fetch(API_BASE_URL + endpoint, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store'
    });

    if (!response.ok) {
      throw new Error('Solicitud a Cloudflare fallida (' + response.status + ')');
    }

    const payload = await response.json();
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
