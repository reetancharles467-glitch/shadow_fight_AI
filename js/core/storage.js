/**
 * @fileoverview Safe localStorage persistence and session statistics state management.
 */

import { DEFAULT_SETTINGS, STORAGE_KEYS } from './config.js';

function safeParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function createDefaultStats() {
  return {
    wins: 0,
    losses: 0,
    bestScore: 0,
    bestCombo: 0,
    totalCombos: 0,
    totalPunchesThrown: 0,
    totalPunchesLanded: 0,
    bestReactionMs: null,
    reactionSamples: [],
    actionCounts: {
      attacks: 0,
      blocks: 0,
      dodges: 0,
      charges: 0,
      specials: 0,
      ultimates: 0
    },
    matchHistory: [] // { date, difficulty, win, score, accuracy, avgReactionMs, maxCombo }
  };
}

/**
 * Loads user settings merged safely with defaults.
 */
export function loadSettings() {
  try {
    const stored = safeParse(localStorage.getItem(STORAGE_KEYS.settings), {});
    return { ...DEFAULT_SETTINGS, ...stored };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * Persists user settings to localStorage.
 */
export function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private browsing errors gracefully.
  }
}

/**
 * Loads lifetime player statistics safely.
 */
export function loadStats() {
  const defaults = createDefaultStats();
  try {
    const stored = safeParse(localStorage.getItem(STORAGE_KEYS.stats), null);
    if (!stored) return defaults;
    return {
      ...defaults,
      ...stored,
      actionCounts: {
        ...defaults.actionCounts,
        ...(stored.actionCounts || {})
      },
      reactionSamples: Array.isArray(stored.reactionSamples) ? stored.reactionSamples.slice(-50) : [],
      matchHistory: Array.isArray(stored.matchHistory) ? stored.matchHistory.slice(-20) : []
    };
  } catch {
    return defaults;
  }
}

/**
 * Persists lifetime player statistics.
 */
export function saveStats(stats) {
  try {
    localStorage.setItem(STORAGE_KEYS.stats, JSON.stringify(stats));
  } catch {
    // Ignore storage errors gracefully.
  }
}

/**
 * Clears all stored statistics and returns fresh defaults.
 */
export function resetAllStats() {
  const fresh = createDefaultStats();
  saveStats(fresh);
  return fresh;
}

/**
 * Ephemeral in-memory session tracker (resets when tab closes).
 */
export function createSessionStats() {
  return {
    matches: 0,
    wins: 0,
    bestCombo: 0,
    reactionTimes: []
  };
}
