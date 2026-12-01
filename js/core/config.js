/**
 * @fileoverview Central configuration, presets, landmark indices, and constants for SHADOW FIGHTER AI.
 */

export const APP_INFO = Object.freeze({
  name: 'SHADOW FIGHTER AI',
  tagline: 'No Controller. No Keyboard. Become The Controller.',
  version: '1.0.0'
});

export const CDN_URLS = Object.freeze({
  mediapipePose: 'https://cdn.jsdelivr.net/npm/@mediapipe/pose/pose.js',
  mediapipeBase: 'https://cdn.jsdelivr.net/npm/@mediapipe/pose/',
  tfjs: 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs',
  chartjs: 'https://cdn.jsdelivr.net/npm/chart.js'
});

export const STORAGE_KEYS = Object.freeze({
  settings: 'shadow_fighter_ai_settings_v1',
  stats: 'shadow_fighter_ai_stats_v1'
});

export const CAMERA_PRESETS = Object.freeze({
  '360p': { width: 640, height: 360, label: '360p (640x360)' },
  '480p': { width: 640, height: 480, label: '480p (640x480)' },
  '720p': { width: 1280, height: 720, label: '720p (1280x720)' },
  '1080p': { width: 1920, height: 1080, label: '1080p (1920x1080)' }
});

export const GRAPHICS_PRESETS = Object.freeze({
  low: {
    dprCap: 1,
    blurEnabled: false,
    gridDetail: 10,
    poseComplexity: 0,
    baseFrameSkip: 2,
    particleMultiplier: 0.45
  },
  medium: {
    dprCap: 1.25,
    blurEnabled: true,
    gridDetail: 16,
    poseComplexity: 1,
    baseFrameSkip: 1,
    particleMultiplier: 0.75
  },
  high: {
    dprCap: 2,
    blurEnabled: true,
    gridDetail: 24,
    poseComplexity: 1,
    baseFrameSkip: 1,
    particleMultiplier: 1.0
  }
});

export const PARTICLE_COUNTS = Object.freeze({
  low: 8,
  medium: 16,
  high: 28
});

export const SMOOTHING_ALPHA = Object.freeze({
  low: 0.68,
  medium: 0.48,
  high: 0.32
});

export const DEFAULT_SETTINGS = Object.freeze({
  graphics: 'medium',
  fpsLimit: 60, // 30, 60, or 0 (unlimited)
  cameraQuality: '480p',
  effects: 'on',
  particles: 'medium',
  poseSmoothing: 'medium',
  mirrorCamera: 'on',
  showPip: 'on',
  sfxVolume: 80,
  musicVolume: 50,
  uiScale: 100,
  highContrast: 'off',
  largeText: 'off',
  selectedDifficulty: 'medium'
});

/**
 * AI Opponent behavior profiles across all 4 difficulty tiers.
 */
export const DIFFICULTY_PROFILES = Object.freeze({
  easy: {
    id: 'easy',
    name: 'NEON INITIATE',
    badge: 'EASY',
    maxHp: 100,
    damageScale: 0.72,
    reactionMsMin: 560,
    reactionMsMax: 840,
    attackCooldownMs: 1650,
    comboChance: 0.08,
    maxComboHits: 1,
    blockChance: 0.16,
    dodgeChance: 0.10,
    counterChance: 0.06,
    specialChance: 0.05,
    aggression: 0.42,
    adaptivity: 0.0,
    accentColor: '#2979ff'
  },
  medium: {
    id: 'medium',
    name: 'CYBER RONIN',
    badge: 'MEDIUM',
    maxHp: 115,
    damageScale: 0.95,
    reactionMsMin: 340,
    reactionMsMax: 520,
    attackCooldownMs: 1200,
    comboChance: 0.36,
    maxComboHits: 2,
    blockChance: 0.36,
    dodgeChance: 0.25,
    counterChance: 0.28,
    specialChance: 0.20,
    aggression: 0.60,
    adaptivity: 0.25,
    accentColor: '#b429ff'
  },
  hard: {
    id: 'hard',
    name: 'PHANTOM ENFORCER',
    badge: 'HARD',
    maxHp: 130,
    damageScale: 1.15,
    reactionMsMin: 200,
    reactionMsMax: 330,
    attackCooldownMs: 920,
    comboChance: 0.62,
    maxComboHits: 3,
    blockChance: 0.56,
    dodgeChance: 0.44,
    counterChance: 0.52,
    specialChance: 0.40,
    aggression: 0.76,
    adaptivity: 0.55,
    accentColor: '#ff2a55'
  },
  nightmare: {
    id: 'nightmare',
    name: 'OMEGA SHADOW',
    badge: 'NIGHTMARE',
    maxHp: 150,
    damageScale: 1.32,
    reactionMsMin: 110,
    reactionMsMax: 200,
    attackCooldownMs: 720,
    comboChance: 0.82,
    maxComboHits: 4,
    blockChance: 0.74,
    dodgeChance: 0.62,
    counterChance: 0.75,
    specialChance: 0.65,
    aggression: 0.90,
    adaptivity: 0.90,
    accentColor: '#ff0044'
  }
});

/**
 * MediaPipe Pose landmark indices used for biomechanical detection & skeleton rendering.
 */
export const POSE_LANDMARKS = Object.freeze({
  NOSE: 0,
  LEFT_EYE: 2,
  RIGHT_EYE: 5,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28
});

export const SKELETON_CONNECTIONS = Object.freeze([
  [11, 12], [11, 13], [13, 15],
  [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27],
  [24, 26], [26, 28]
]);

export const GESTURES = Object.freeze({
  NEUTRAL: 'NEUTRAL',
  RIGHT_PUNCH: 'RIGHT_PUNCH',
  LEFT_PUNCH: 'LEFT_PUNCH',
  UPPERCUT: 'UPPERCUT',
  FLYING_KICK: 'FLYING_KICK',
  COUNTER_ATTACK: 'COUNTER_ATTACK',
  SPECIAL_COMBO: 'SPECIAL_COMBO',
  BLOCK: 'BLOCK',
  JUMP: 'JUMP',
  LEAN_LEFT: 'LEAN_LEFT',
  LEAN_RIGHT: 'LEAN_RIGHT',
  SQUAT: 'SQUAT',
  SPECIAL: 'SPECIAL',
  CANNON_CHARGE: 'CANNON_CHARGE',
  SHADOW_CANNON: 'SHADOW_CANNON'
});
