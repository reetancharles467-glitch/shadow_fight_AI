/**
 * @fileoverview Application entry point for SHADOW FIGHTER AI.
 * Coordinates menus, calibration loop, MediaPipe/TF.js initialization, gameplay lifecycle,
 * statistics recording, settings, and accessibility keyboard navigation.
 */

import { AudioEngine } from './core/audio.js';
import {
  createSessionStats,
  loadSettings,
  loadStats,
  resetAllStats,
  saveSettings,
  saveStats
} from './core/storage.js';
import { WebcamManager } from './vision/webcamManager.js';
import { PoseTracker } from './vision/poseTracker.js';
import { GestureEngine } from './vision/gestureEngine.js';
import { GameEngine } from './game/gameEngine.js';
import { UIManager } from './ui/uiManager.js';
import { SettingsUI } from './ui/settingsUI.js';
import { StatsUI } from './ui/statsUI.js';

class ShadowFighterApp {
  constructor() {
    this.settings = loadSettings();
    this.stats = loadStats();
    this.sessionStats = createSessionStats();

    this.audio = new AudioEngine();
    this.ui = new UIManager();
    this.statsUI = new StatsUI();

    this.videoEl = document.getElementById('webcam-video');
    this.calibCanvas = document.getElementById('calib-canvas');
    this.calibCtx = this.calibCanvas.getContext('2d');

    this.webcam = new WebcamManager(this.videoEl);
    this.poseTracker = new PoseTracker();
    this.gestureEngine = new GestureEngine();

    this.gameEngine = new GameEngine({
      arenaCanvas: document.getElementById('arena-canvas'),
      pipCanvas: document.getElementById('pip-canvas'),
      videoEl: this.videoEl,
      poseTracker: this.poseTracker,
      gestureEngine: this.gestureEngine,
      webcamManager: this.webcam,
      audio: this.audio,
      onHudUpdate: (hud) => this.ui.updateHud(hud),
      onMatchEnd: (summary) => this._handleMatchEnd(summary),
      onTrackingWarning: (msg) => this.ui.setTrackingWarning(msg)
    });

    this.settingsUI = new SettingsUI(this.settings, (changedKey) => this._onSettingChanged(changedKey));

    this.calibLoopActive = false;
    this.calibRafId = null;
    this.calibProgress = 0;
    this.lastCalibTime = 0;
    this.returnScreenFromSettings = 'menu';

    this._init();
  }

  _init() {
    this.ui.applyAppearanceSettings(this.settings);
    this.audio.setVolumes(this.settings.sfxVolume, this.settings.musicVolume);
    this.ui.updateMenuSummary(this.stats, this.settings.selectedDifficulty);
    this._bindNavigationEvents();
    this._bindKeyboardAccessibility();
  }

  _bindNavigationEvents() {
    // Difficulty cards
    document.querySelectorAll('#difficulty-selector .diff-card').forEach((card) => {
      card.addEventListener('click', () => {
        this.audio.playSfx('ui');
        this.settings.selectedDifficulty = card.dataset.difficulty;
        saveSettings(this.settings);
        this.ui.updateMenuSummary(this.stats, this.settings.selectedDifficulty);
      });
    });

    // Main Menu CTAs
    document.getElementById('btn-start-fight').addEventListener('click', () => {
      this.audio.playSfx('ui');
      this.startCalibrationFlow();
    });

    document.getElementById('btn-open-stats').addEventListener('click', () => {
      this.audio.playSfx('ui');
      this.ui.showScreen('stats');
      this.statsUI.render(this.stats, this.sessionStats);
    });

    document.getElementById('btn-open-settings').addEventListener('click', () => {
      this.audio.playSfx('ui');
      this.returnScreenFromSettings = 'menu';
      this.ui.showScreen('settings');
    });

    // Calibration controls
    document.getElementById('btn-calib-back').addEventListener('click', () => {
      this.audio.playSfx('ui');
      this.stopCalibrationLoop();
      this.webcam.stop();
      this.ui.showScreen('menu');
    });

    document.getElementById('btn-calib-retry').addEventListener('click', () => {
      this.audio.playSfx('ui');
      this.startCalibrationFlow();
    });

    document.getElementById('btn-calib-settings').addEventListener('click', () => {
      this.audio.playSfx('ui');
      this.stopCalibrationLoop();
      this.returnScreenFromSettings = 'calibration';
      this.ui.showScreen('settings');
    });

    document.getElementById('calib-camera-select').addEventListener('change', async (e) => {
      const deviceId = e.target.value;
      if (!deviceId) return;
      try {
        await this.webcam.start(this.settings.cameraQuality, deviceId);
        this.calibProgress = 0;
      } catch (err) {
        this.ui.showCalibrationError(true, err.code, err.title, err.message);
      }
    });

    // Gameplay Pause & Modal controls
    document.getElementById('btn-pause-game').addEventListener('click', () => this._pauseMatch());

    document.getElementById('btn-resume-game').addEventListener('click', () => {
      this.audio.playSfx('ui');
      this.ui.setPauseModal(false);
      this.gameEngine.resume();
    });

    document.getElementById('btn-recalibrate').addEventListener('click', () => {
      this.audio.playSfx('ui');
      this.ui.setPauseModal(false);
      this.gameEngine.stop();
      this.startCalibrationFlow();
    });

    document.getElementById('btn-pause-settings').addEventListener('click', () => {
      this.audio.playSfx('ui');
      this.ui.setPauseModal(false);
      this.returnScreenFromSettings = 'gameplay';
      this.ui.showScreen('settings');
    });

    document.getElementById('btn-quit-match').addEventListener('click', () => {
      this.audio.playSfx('ui');
      this.ui.setPauseModal(false);
      this.gameEngine.stop();
      this.webcam.stop();
      this.ui.updateMenuSummary(this.stats, this.settings.selectedDifficulty);
      this.ui.showScreen('menu');
    });

    // Result Screen actions
    document.getElementById('btn-rematch').addEventListener('click', () => {
      this.audio.playSfx('ui');
      if (this.webcam.isActive() && this.poseTracker.baseline) {
        this._launchMatch();
      } else {
        this.startCalibrationFlow();
      }
    });

    document.getElementById('btn-result-stats').addEventListener('click', () => {
      this.audio.playSfx('ui');
      this.webcam.stop();
      this.ui.showScreen('stats');
      this.statsUI.render(this.stats, this.sessionStats);
    });

    document.getElementById('btn-result-menu').addEventListener('click', () => {
      this.audio.playSfx('ui');
      this.webcam.stop();
      this.ui.updateMenuSummary(this.stats, this.settings.selectedDifficulty);
      this.ui.showScreen('menu');
    });

    // Stats & Settings back buttons
    document.getElementById('btn-stats-back').addEventListener('click', () => {
      this.audio.playSfx('ui');
      this.ui.updateMenuSummary(this.stats, this.settings.selectedDifficulty);
      this.ui.showScreen('menu');
    });

    document.getElementById('btn-reset-stats').addEventListener('click', () => {
      this.audio.playSfx('ui');
      this.stats = resetAllStats();
      this.sessionStats = createSessionStats();
      this.statsUI.render(this.stats, this.sessionStats);
      this.ui.toast('Combat analytics cleared.', 'info');
    });

    document.getElementById('btn-settings-back').addEventListener('click', () => {
      this.audio.playSfx('ui');
      if (this.returnScreenFromSettings === 'calibration') {
        this.startCalibrationFlow();
      } else if (this.returnScreenFromSettings === 'gameplay') {
        this.ui.showScreen('gameplay');
        this.ui.setPauseModal(true);
      } else {
        this.ui.showScreen('menu');
      }
    });
  }

  _bindKeyboardAccessibility() {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.ui.activeScreen === 'gameplay') {
          if (this.ui.pauseModal.hidden) {
            this._pauseMatch();
          } else {
            this.ui.setPauseModal(false);
            this.gameEngine.resume();
          }
        } else if (this.ui.activeScreen === 'settings') {
          document.getElementById('btn-settings-back').click();
        } else if (this.ui.activeScreen === 'stats') {
          document.getElementById('btn-stats-back').click();
        }
      }

      // Arrow key navigation inside Difficulty Selector
      if (this.ui.activeScreen === 'menu' && document.activeElement?.classList.contains('diff-card')) {
        const cards = Array.from(document.querySelectorAll('#difficulty-selector .diff-card'));
        const idx = cards.indexOf(document.activeElement);
        if (idx >= 0 && (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowUp')) {
          e.preventDefault();
          const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
          const next = cards[(idx + delta + cards.length) % cards.length];
          next.focus();
          next.click();
        }
      }
    });
  }

  async _onSettingChanged(key) {
    this.ui.applyAppearanceSettings(this.settings);
    this.audio.setVolumes(this.settings.sfxVolume, this.settings.musicVolume);
    this.gameEngine.applySettings(this.settings);

    if (key === 'cameraQuality' && this.webcam.isActive()) {
      try {
        await this.webcam.start(this.settings.cameraQuality, this.webcam.activeDeviceId);
        this.ui.toast(`Camera switched to ${this.settings.cameraQuality}`, 'success');
      } catch (err) {
        this.ui.toast(err.message, 'error');
      }
    }
    if (key === 'reset') {
      this.ui.toast('Settings restored to defaults.', 'info');
    }
  }

  async startCalibrationFlow() {
    this.ui.showScreen('calibration');
    this.ui.showCalibrationError(false);
    this.calibProgress = 0;
    this.ui.setCalibrationProgress(0, 'INITIALIZING');

    const badge = document.getElementById('calib-engine-badge');
    badge.className = 'status-pill status-loading';
    badge.textContent = 'LOADING VISION AI...';

    this.ui.setCalibrationCheck('chk-camera', 'pending', 'Requesting camera stream...');
    this.ui.setCalibrationCheck('chk-lighting', 'pending', 'Waiting for video...');
    this.ui.setCalibrationCheck('chk-fullbody', 'pending', 'Step back until head & ankles are visible');
    this.ui.setCalibrationCheck('chk-confidence', 'pending', 'Waiting for pose AI...');

    try {
      await this.webcam.start(this.settings.cameraQuality);
      this.ui.setCalibrationCheck('chk-camera', 'pass', `Active (${this.webcam.getResolutionLabel()})`);
      document.getElementById('calib-res-val').textContent = this.webcam.getResolutionLabel();
      await this._populateCameraSelect();
    } catch (err) {
      badge.className = 'status-pill status-error';
      badge.textContent = err.code || 'CAMERA ERROR';
      this.ui.setCalibrationCheck('chk-camera', 'fail', err.message);
      this.ui.showCalibrationError(true, err.code, err.title, err.message);
      return;
    }

    try {
      await this.poseTracker.init(this.settings);
      document.getElementById('calib-tf-backend').textContent = this.poseTracker.tfBackend.toUpperCase();
      badge.className = 'status-pill status-ready';
      badge.textContent = 'AI SENSOR ONLINE';
    } catch (err) {
      badge.className = 'status-pill status-error';
      badge.textContent = 'AI LOAD FAILED';
      this.ui.showCalibrationError(
        true,
        'AI_LOAD_ERROR',
        'Failed to Load Pose AI',
        'Could not load MediaPipe Pose or TensorFlow.js from CDN. Verify internet connectivity and click Retry.'
      );
      return;
    }

    this._startCalibrationLoop();
  }

  async _populateCameraSelect() {
    const select = document.getElementById('calib-camera-select');
    const devices = await this.webcam.listCameras();
    select.replaceChildren();

    if (devices.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Default Camera';
      select.appendChild(opt);
      return;
    }

    devices.forEach((dev, index) => {
      const opt = document.createElement('option');
      opt.value = dev.deviceId;
      opt.textContent = dev.label || `Camera ${index + 1}`;
      if (dev.deviceId === this.webcam.activeDeviceId) opt.selected = true;
      select.appendChild(opt);
    });
  }

  _startCalibrationLoop() {
    this.stopCalibrationLoop();
    this.calibLoopActive = true;
    this.lastCalibTime = performance.now();

    const step = (now) => {
      if (!this.calibLoopActive) return;
      this.calibRafId = requestAnimationFrame(step);

      const dt = Math.min(0.1, (now - this.lastCalibTime) / 1000);
      this.lastCalibTime = now;

      this.poseTracker.processFrame(this.videoEl);
      this.poseTracker.renderPreview(this.calibCtx, this.videoEl, this.calibCanvas.width, this.calibCanvas.height, true);

      const luma = this.webcam.sampleLuminance();
      document.getElementById('calib-luma-val').textContent = `${luma.luma} / 255`;
      if (luma.status === 'dark') {
        this.ui.setCalibrationCheck('chk-lighting', 'warn', 'Poor lighting — add front light if tracking drops');
      } else if (luma.status === 'dim') {
        this.ui.setCalibrationCheck('chk-lighting', 'warn', 'Slightly dim — playable, brighter light helps');
      } else {
        this.ui.setCalibrationCheck('chk-lighting', 'pass', 'Good balanced lighting');
      }

      const confPct = Math.round(this.poseTracker.confidence * 100);
      document.getElementById('calib-conf-val').textContent = `${confPct}%`;

      if (this.poseTracker.fullBodyVisible) {
        this.ui.setCalibrationCheck('chk-fullbody', 'pass', 'Head, torso, arms & legs inside frame');
      } else {
        this.ui.setCalibrationCheck('chk-fullbody', 'fail', 'Step back so full body (head to ankles) fits');
      }

      const confAcceptable = this.poseTracker.confidence >= 0.60 && !this.poseTracker.trackingLost;
      if (confAcceptable) {
        this.ui.setCalibrationCheck('chk-confidence', 'pass', `Locked (${confPct}% confidence)`);
      } else {
        this.ui.setCalibrationCheck('chk-confidence', 'warn', `Confidence ${confPct}% (need >= 60%)`);
      }

      // Game starts ONLY when entire body is visible AND tracking confidence is acceptable
      if (this.poseTracker.fullBodyVisible && confAcceptable) {
        this.calibProgress = Math.min(100, this.calibProgress + dt * 68);
        this.ui.setCalibrationProgress(this.calibProgress, 'HOLD STANCE');
        if (this.calibProgress >= 100) {
          this.poseTracker.captureBaseline();
          this.stopCalibrationLoop();
          this.ui.setCalibrationProgress(100, 'LOCKED IN');
          this.ui.toast('Calibration locked! Entering combat arena.', 'success', 2000);
          window.setTimeout(() => this._launchMatch(), 380);
        }
      } else {
        this.calibProgress = Math.max(0, this.calibProgress - dt * 45);
        this.ui.setCalibrationProgress(this.calibProgress, 'SCANNING');
      }
    };

    this.calibRafId = requestAnimationFrame(step);
  }

  stopCalibrationLoop() {
    this.calibLoopActive = false;
    if (this.calibRafId) {
      cancelAnimationFrame(this.calibRafId);
      this.calibRafId = null;
    }
  }

  _launchMatch() {
    this.ui.showScreen('gameplay');
    this.ui.applyAppearanceSettings(this.settings);
    document.getElementById('hud-difficulty-tag').textContent = this.settings.selectedDifficulty.toUpperCase();
    this.gameEngine.startMatch(this.settings.selectedDifficulty, this.settings);
  }

  _pauseMatch() {
    if (this.ui.activeScreen !== 'gameplay') return;
    this.audio.playSfx('ui');
    this.gameEngine.pause();
    this.ui.setPauseModal(true);
  }

  _handleMatchEnd(summary) {
    // Update Lifetime Statistics
    if (summary.win) this.stats.wins++;
    else this.stats.losses++;

    const isNewBest = summary.score > this.stats.bestScore;
    if (isNewBest) this.stats.bestScore = summary.score;
    if (summary.maxCombo > this.stats.bestCombo) this.stats.bestCombo = summary.maxCombo;
    if (summary.maxCombo >= 2) this.stats.totalCombos++;

    this.stats.totalPunchesThrown += summary.punchesThrown;
    this.stats.totalPunchesLanded += summary.punchesLanded;

    for (const [k, v] of Object.entries(summary.actionCounts)) {
      this.stats.actionCounts[k] = (this.stats.actionCounts[k] || 0) + v;
    }

    if (summary.reactionSamples.length > 0) {
      const minReact = Math.min(...summary.reactionSamples);
      if (this.stats.bestReactionMs === null || minReact < this.stats.bestReactionMs) {
        this.stats.bestReactionMs = minReact;
      }
      this.stats.reactionSamples.push(...summary.reactionSamples);
      this.stats.reactionSamples = this.stats.reactionSamples.slice(-50);
    }

    this.stats.matchHistory.push({
      date: new Date().toISOString(),
      difficulty: summary.difficulty,
      win: summary.win,
      score: summary.score,
      accuracy: summary.accuracy,
      avgReactionMs: summary.avgReactionMs,
      maxCombo: summary.maxCombo
    });
    this.stats.matchHistory = this.stats.matchHistory.slice(-20);
    saveStats(this.stats);

    // Update Ephemeral Session Statistics
    this.sessionStats.matches++;
    if (summary.win) this.sessionStats.wins++;
    if (summary.maxCombo > this.sessionStats.bestCombo) this.sessionStats.bestCombo = summary.maxCombo;
    if (summary.avgReactionMs) this.sessionStats.reactionTimes.push(summary.avgReactionMs);

    this.ui.renderResultScreen(summary, isNewBest);
    this.ui.showScreen('result');
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new ShadowFighterApp();
});
