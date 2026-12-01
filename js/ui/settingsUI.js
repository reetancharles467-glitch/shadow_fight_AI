/**
 * @fileoverview Settings screen bindings for Graphics, FPS Limit, Camera Quality, Effects,
 * Particles, Audio/Music Volume, UI Scale, and Accessibility options.
 */

import { DEFAULT_SETTINGS } from '../core/config.js';
import { saveSettings } from '../core/storage.js';

export class SettingsUI {
  /**
   * @param {object} settings Mutable settings object
   * @param {function} onChange Callback invoked whenever any setting changes
   */
  constructor(settings, onChange) {
    this.settings = settings;
    this.onChange = onChange;

    this.controls = {
      graphics: document.getElementById('set-graphics'),
      fpsLimit: document.getElementById('set-fps'),
      effects: document.getElementById('set-effects'),
      particles: document.getElementById('set-particles'),
      cameraQuality: document.getElementById('set-camera-quality'),
      poseSmoothing: document.getElementById('set-pose-smoothing'),
      mirrorCamera: document.getElementById('set-mirror-cam'),
      showPip: document.getElementById('set-show-pip'),
      sfxVolume: document.getElementById('set-sfx-vol'),
      musicVolume: document.getElementById('set-music-vol'),
      uiScale: document.getElementById('set-ui-scale'),
      highContrast: document.getElementById('set-high-contrast'),
      largeText: document.getElementById('set-large-text')
    };

    this.valueLabels = {
      sfxVolume: document.getElementById('val-sfx-vol'),
      musicVolume: document.getElementById('val-music-vol'),
      uiScale: document.getElementById('val-ui-scale')
    };

    this._bindEvents();
    this.syncInputs();
  }

  syncInputs() {
    for (const [key, el] of Object.entries(this.controls)) {
      if (!el) continue;
      el.value = String(this.settings[key]);
    }
    this._updateRangeLabels();
  }

  _updateRangeLabels() {
    if (this.valueLabels.sfxVolume) this.valueLabels.sfxVolume.textContent = `${this.settings.sfxVolume}%`;
    if (this.valueLabels.musicVolume) this.valueLabels.musicVolume.textContent = `${this.settings.musicVolume}%`;
    if (this.valueLabels.uiScale) this.valueLabels.uiScale.textContent = `${this.settings.uiScale}%`;
  }

  _bindEvents() {
    const numericKeys = new Set(['fpsLimit', 'sfxVolume', 'musicVolume', 'uiScale']);

    for (const [key, el] of Object.entries(this.controls)) {
      if (!el) continue;
      const evt = el.type === 'range' ? 'input' : 'change';
      el.addEventListener(evt, () => {
        const raw = el.value;
        this.settings[key] = numericKeys.has(key) ? Number(raw) : raw;
        this._updateRangeLabels();
        saveSettings(this.settings);
        this.onChange(key, this.settings);
      });
    }

    const resetBtn = document.getElementById('btn-settings-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        const preservedDiff = this.settings.selectedDifficulty;
        Object.assign(this.settings, DEFAULT_SETTINGS, { selectedDifficulty: preservedDiff });
        saveSettings(this.settings);
        this.syncInputs();
        this.onChange('reset', this.settings);
      });
    }
  }
}
