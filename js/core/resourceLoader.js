/**
 * @fileoverview Lazy script loader with in-memory Promise caching for CDN dependencies.
 * Prevents duplicate network requests and keeps initial page load ultra-fast.
 */

import { CDN_URLS } from './config.js';

const scriptCache = new Map();

/**
 * Lazily injects and caches an external script tag once per URL.
 * @param {string} url
 * @returns {Promise<void>}
 */
export function loadScriptOnce(url) {
  if (scriptCache.has(url)) {
    return scriptCache.get(url);
  }

  const promise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${url}"]`);
    if (existing && existing.dataset.loaded === 'true') {
      resolve();
      return;
    }

    const script = document.createElement('script');
    script.src = url;
    script.async = true;
    script.crossOrigin = 'anonymous';

    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };

    script.onerror = () => {
      scriptCache.delete(url);
      reject(new Error(`Failed to load external library: ${url}`));
    };

    document.head.appendChild(script);
  });

  scriptCache.set(url, promise);
  return promise;
}

/**
 * Ensures MediaPipe Pose and TensorFlow.js are loaded and ready.
 */
export async function ensureVisionLibraries() {
  await Promise.all([
    loadScriptOnce(CDN_URLS.mediapipePose),
    loadScriptOnce(CDN_URLS.tfjs)
  ]);

  if (typeof window.Pose !== 'function') {
    throw new Error('MediaPipe Pose failed to register window.Pose.');
  }
  if (!window.tf) {
    throw new Error('TensorFlow.js failed to register window.tf.');
  }

  return {
    Pose: window.Pose,
    tf: window.tf
  };
}

/**
 * Lazily loads Chart.js only when the Statistics screen is opened.
 */
export async function ensureChartLibrary() {
  await loadScriptOnce(CDN_URLS.chartjs);
  if (typeof window.Chart !== 'function') {
    throw new Error('Chart.js failed to initialize.');
  }
  return window.Chart;
}
