/**
 * @fileoverview Centralized UI Manager: screen routing, HUD updates, calibration indicators,
 * accessibility attributes, toast notifications, and keyboard menu navigation.
 */

const OPPONENT_DISPLAY = Object.freeze({
  'NEON INITIATE': { displayName: 'NEO RONIN', portrait: '#portrait-ronin' },
  'CYBER RONIN': { displayName: 'PHANTOM MERCENARY', portrait: '#portrait-mercenary' },
  'PHANTOM ENFORCER': { displayName: 'SHADOW ELITE', portrait: '#portrait-shadow' },
  'OMEGA SHADOW': { displayName: 'OMEGA TITAN', portrait: '#portrait-titan' }
});

export class UIManager {
  constructor() {
    this.screens = {
      menu: document.getElementById('screen-menu'),
      calibration: document.getElementById('screen-calibration'),
      gameplay: document.getElementById('screen-gameplay'),
      result: document.getElementById('screen-result'),
      stats: document.getElementById('screen-stats'),
      settings: document.getElementById('screen-settings')
    };

    this.activeScreen = 'menu';
    this.previousScreen = 'menu';
    this.pauseModal = document.getElementById('modal-pause');
    this.toastContainer = document.getElementById('toast-container');
    this.announcer = document.getElementById('sr-announcer');

    // HUD cached elements
    this.hud = {
      playerHp: document.getElementById('hud-player-hp'),
      playerHpTrail: document.getElementById('hud-player-hp-trail'),
      playerHpText: document.getElementById('hud-player-hp-text'),
      playerEnergy: document.getElementById('hud-player-energy'),
      playerEnergyText: document.getElementById('hud-player-energy-text'),
      cannonFill: document.getElementById('hud-cannon-fill'),
      cannonText: document.getElementById('hud-cannon-text'),
      playerState: document.getElementById('hud-player-state'),
      aiName: document.getElementById('hud-ai-name'),
      aiPortraitUse: document.getElementById('hud-ai-portrait-use'),
      aiHp: document.getElementById('hud-ai-hp'),
      aiHpTrail: document.getElementById('hud-ai-hp-trail'),
      aiHpText: document.getElementById('hud-ai-hp-text'),
      aiEnergy: document.getElementById('hud-ai-energy'),
      aiEnergyText: document.getElementById('hud-ai-energy-text'),
      aiState: document.getElementById('hud-ai-state'),
      difficultyTag: document.getElementById('hud-difficulty-tag'),
      timer: document.getElementById('hud-timer'),
      score: document.getElementById('hud-score'),
      comboBox: document.getElementById('hud-combo-box'),
      comboCount: document.getElementById('hud-combo-count'),
      specialPrompt: document.getElementById('hud-special-prompt'),
      techPrompt: document.getElementById('hud-tech-prompt'),
      techText: document.getElementById('hud-tech-text'),
      centerBanner: document.getElementById('hud-center-banner'),
      bannerSub: document.getElementById('hud-banner-sub'),
      bannerMain: document.getElementById('hud-banner-main'),
      trackingAlert: document.getElementById('hud-tracking-alert'),
      trackingAlertText: document.getElementById('hud-tracking-alert-text'),
      pipMonitor: document.querySelector('.pip-monitor'),
      pipGesture: document.getElementById('pip-gesture'),
      pipFps: document.getElementById('pip-fps')
    };
  }

  showScreen(name) {
    if (!this.screens[name]) return;
    if (this.activeScreen !== name) {
      this.previousScreen = this.activeScreen;
    }

    for (const [key, el] of Object.entries(this.screens)) {
      const isTarget = key === name;
      el.hidden = !isTarget;
      el.classList.toggle('screen-active', isTarget);
    }

    this.activeScreen = name;
    this.announce(`Navigated to ${name} screen`);

    // Focus first interactive element for keyboard accessibility
    const firstFocusable = this.screens[name].querySelector('button:not([disabled]), select, input');
    if (firstFocusable && name !== 'gameplay') {
      firstFocusable.focus({ preventScroll: true });
    }
  }

  setPauseModal(visible) {
    this.pauseModal.hidden = !visible;
    if (visible) {
      const resumeBtn = document.getElementById('btn-resume-game');
      if (resumeBtn) resumeBtn.focus();
    }
  }

  applyAppearanceSettings(settings) {
    document.documentElement.style.setProperty('--ui-scale', String((settings.uiScale || 100) / 100));
    document.documentElement.setAttribute('data-high-contrast', settings.highContrast === 'on' ? 'true' : 'false');
    document.documentElement.setAttribute('data-large-text', settings.largeText === 'on' ? 'true' : 'false');
    document.body.classList.toggle('effects-off', settings.effects === 'off');
    if (this.hud.pipMonitor) {
      this.hud.pipMonitor.hidden = settings.showPip === 'off';
    }
  }

  announce(message) {
    if (this.announcer) {
      this.announcer.textContent = message;
    }
  }

  toast(message, variant = 'info', durationMs = 3400) {
    const el = document.createElement('div');
    el.className = `toast toast-${variant}`;
    el.textContent = message;
    this.toastContainer.appendChild(el);
    window.setTimeout(() => {
      el.remove();
    }, durationMs);
  }

  updateMenuSummary(stats, selectedDifficulty) {
    const bestScoreEl = document.getElementById('menu-best-score');
    const winLossEl = document.getElementById('menu-win-loss');
    const bestComboEl = document.getElementById('menu-best-combo');

    if (bestScoreEl) bestScoreEl.textContent = stats.bestScore.toLocaleString();
    if (winLossEl) winLossEl.textContent = `${stats.wins} / ${stats.losses}`;
    if (bestComboEl) bestComboEl.textContent = `${stats.bestCombo}x`;

    const cards = document.querySelectorAll('#difficulty-selector .diff-card');
    cards.forEach((card) => {
      const selected = card.dataset.difficulty === selectedDifficulty;
      card.classList.toggle('is-selected', selected);
      card.setAttribute('aria-checked', selected ? 'true' : 'false');
    });
  }

  setCalibrationCheck(id, status, detailText) {
    const item = document.getElementById(id);
    const detail = document.getElementById(`${id}-detail`);
    if (!item) return;

    item.classList.remove('pending', 'pass', 'warn', 'fail');
    item.classList.add(status);

    const iconEl = item.querySelector('.chk-icon');
    if (iconEl) {
      iconEl.textContent = status === 'pass' ? '✓' : status === 'warn' ? '!' : status === 'fail' ? '✕' : '○';
    }
    if (detail && detailText !== undefined) {
      detail.textContent = detailText;
    }
  }

  setCalibrationProgress(pct, label = 'SCANNING') {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    const circle = document.getElementById('calib-progress-circle');
    const pctEl = document.getElementById('calib-progress-pct');
    const lblEl = document.getElementById('calib-ring-label');

    if (circle) {
      const circumference = 326.73;
      circle.style.strokeDashoffset = String(circumference * (1 - clamped / 100));
      circle.style.stroke = clamped >= 100 ? '#00ff9d' : '#00f0ff';
    }
    if (pctEl) pctEl.textContent = `${clamped}%`;
    if (lblEl) lblEl.textContent = label;
  }

  showCalibrationError(visible, code = '', title = '', message = '') {
    const overlay = document.getElementById('calib-error-overlay');
    if (!overlay) return;
    overlay.hidden = !visible;
    if (visible) {
      document.getElementById('calib-error-code').textContent = code || 'SENSOR ERROR';
      document.getElementById('calib-error-title').textContent = title || 'Camera Error';
      document.getElementById('calib-error-msg').textContent = message || 'Unable to access webcam.';
    }
  }

  updateHud(state) {
    const pPct = Math.max(0, (state.playerHp / state.playerMaxHp) * 100);
    const aPct = Math.max(0, (state.aiHp / state.aiMaxHp) * 100);

    this.hud.playerHp.style.width = `${pPct}%`;
    this.hud.playerHpTrail.style.width = `${pPct}%`;
    this.hud.playerHpText.textContent = `${Math.ceil(state.playerHp)} / ${state.playerMaxHp}`;
    this.hud.playerEnergy.style.width = `${Math.round(state.playerEnergy)}%`;
    this.hud.playerEnergyText.textContent = `ENERGY ${Math.round(state.playerEnergy)}%`;

    if (this.hud.cannonFill && this.hud.cannonText) {
      if (state.cannonCooldownMs > 0) {
        const cdPct = Math.max(0, 100 - (state.cannonCooldownMs / 12000) * 100);
        this.hud.cannonFill.style.width = `${Math.round(cdPct)}%`;
        this.hud.cannonText.textContent = `SHADOW CANNON COOLDOWN ${Math.ceil(state.cannonCooldownMs / 1000)}s`;
      } else if (state.cannonReady) {
        this.hud.cannonFill.style.width = '100%';
        this.hud.cannonText.textContent = 'SHADOW CANNON CHARGED — PUSH BOTH HANDS FORWARD!';
      } else if (state.cannonCharge > 0.02) {
        const pct = Math.round(state.cannonCharge * 100);
        this.hud.cannonFill.style.width = `${pct}%`;
        this.hud.cannonText.textContent = `SHADOW CANNON CHARGING ${pct}%`;
      } else {
        this.hud.cannonFill.style.width = '0%';
        this.hud.cannonText.textContent = 'SHADOW CANNON READY: HOLD HANDS AT CHEST (2s)';
      }
    }

    this.hud.playerState.textContent = state.playerState;

    const mappedOpponent = OPPONENT_DISPLAY[state.aiName];
    this.hud.aiName.textContent = mappedOpponent ? mappedOpponent.displayName : state.aiName;
    if (this.hud.aiPortraitUse && mappedOpponent) {
      this.hud.aiPortraitUse.setAttribute('href', mappedOpponent.portrait);
    }
    this.hud.aiHp.style.width = `${aPct}%`;
    this.hud.aiHpTrail.style.width = `${aPct}%`;
    this.hud.aiHpText.textContent = `${Math.ceil(state.aiHp)} / ${state.aiMaxHp}`;
    this.hud.aiEnergy.style.width = `${Math.round(state.aiEnergy)}%`;
    this.hud.aiEnergyText.textContent = `AI CHARGE ${Math.round(state.aiEnergy)}%`;
    this.hud.aiState.textContent = state.aiState;

    this.hud.timer.textContent = String(state.timer);
    this.hud.score.textContent = `SCORE ${state.score.toLocaleString()}`;

    this.hud.comboBox.hidden = state.combo < 2;
    this.hud.comboCount.textContent = `${state.combo}x`;

    this.hud.specialPrompt.hidden = !state.specialReady;

    if (this.hud.techPrompt && this.hud.techText) {
      if (state.cannonReady) {
        this.hud.techPrompt.hidden = false;
        this.hud.techText.textContent = '⚡ SHADOW CANNON READY — PUSH BOTH HANDS FORWARD!';
      } else if (state.counterReady) {
        this.hud.techPrompt.hidden = false;
        this.hud.techText.textContent = 'COUNTER WINDOW — PUNCH NOW!';
      } else if (state.comboSeqStep === 1) {
        this.hud.techPrompt.hidden = false;
        this.hud.techText.textContent = 'COMBO CHAIN: LEFT ✓ → RIGHT PUNCH → JUMP';
      } else if (state.comboSeqStep === 2) {
        this.hud.techPrompt.hidden = false;
        this.hud.techText.textContent = 'COMBO FINISHER: LEFT ✓ → RIGHT ✓ → JUMP NOW!';
      } else {
        this.hud.techPrompt.hidden = true;
      }
    }

    this.hud.centerBanner.hidden = !state.banner.visible;
    if (state.banner.visible) {
      this.hud.bannerSub.textContent = state.banner.sub;
      this.hud.bannerMain.textContent = state.banner.main;
    }

    this.hud.pipGesture.textContent = state.gestureLabel;
    this.hud.pipFps.textContent = `${state.fps} FPS`;
  }

  setTrackingWarning(message) {
    this.hud.trackingAlert.hidden = !message;
    if (message) {
      this.hud.trackingAlertText.textContent = message;
    }
  }

  renderResultScreen(summary, isNewBest) {
    const outcomeEl = document.getElementById('result-outcome');
    const subEl = document.getElementById('result-subtitle');
    const badgeEl = document.getElementById('result-badge');
    const highTag = document.getElementById('result-highscore-tag');

    outcomeEl.textContent = summary.win ? 'VICTORY' : 'DEFEAT';
    outcomeEl.className = `neon-title ${summary.win ? 'accent-cyan' : 'accent-red'}`;
    badgeEl.textContent = `${summary.difficulty.toUpperCase()} MODE`;
    const mappedOpponent = OPPONENT_DISPLAY[summary.aiName];
    const displayAi = mappedOpponent ? mappedOpponent.displayName : summary.aiName;
    subEl.textContent = summary.win
      ? `You defeated ${displayAi} using pure body combat!`
      : `${displayAi} prevailed. Adjust your stance or recalibrate for a rematch!`;

    highTag.hidden = !isNewBest;

    document.getElementById('res-score').textContent = summary.score.toLocaleString();
    document.getElementById('res-combo').textContent = `${summary.maxCombo}x`;
    document.getElementById('res-accuracy').textContent = `${summary.accuracy}%`;
    document.getElementById('res-reaction').textContent = summary.avgReactionMs ? `${summary.avgReactionMs} ms` : '-- ms';
    document.getElementById('res-damage').textContent = String(summary.damageDealt);
    document.getElementById('res-time').textContent = `${summary.timeRemaining}s`;
  }
}
