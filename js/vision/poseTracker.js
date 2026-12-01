/**
 * @fileoverview MediaPipe Pose tracker with EMA landmark smoothing, adaptive frame skipping,
 * full-body calibration evaluation, and skeleton rendering.
 */

import {
  CDN_URLS,
  GRAPHICS_PRESETS,
  POSE_LANDMARKS,
  SKELETON_CONNECTIONS,
  SMOOTHING_ALPHA
} from '../core/config.js';
import { ensureVisionLibraries } from '../core/resourceLoader.js';

const CALIBRATION_LANDMARK_IDS = [
  POSE_LANDMARKS.NOSE,
  POSE_LANDMARKS.LEFT_SHOULDER,
  POSE_LANDMARKS.RIGHT_SHOULDER,
  POSE_LANDMARKS.LEFT_WRIST,
  POSE_LANDMARKS.RIGHT_WRIST,
  POSE_LANDMARKS.LEFT_HIP,
  POSE_LANDMARKS.RIGHT_HIP,
  POSE_LANDMARKS.LEFT_KNEE,
  POSE_LANDMARKS.RIGHT_KNEE,
  POSE_LANDMARKS.LEFT_ANKLE,
  POSE_LANDMARKS.RIGHT_ANKLE
];

export class PoseTracker {
  constructor() {
    this.pose = null;
    this.tf = null;
    this.tfBackend = 'initializing';
    this.initialized = false;
    this.isProcessing = false;

    this.smoothedLandmarks = null;
    this.lastPoseTime = 0;
    this.avgInferenceMs = 16;
    this.frameCounter = 0;
    this.adaptiveSkip = 1;
    this.slowDeviceDetected = false;

    this.confidence = 0;
    this.fullBodyVisible = false;
    this.trackingLost = true;

    this.baseline = null;
    this.onLandmarksCallbacks = new Set();

    // Runtime options
    this.mirrorCamera = true;
    this.smoothingAlpha = SMOOTHING_ALPHA.medium;
    this.baseFrameSkip = 1;
    this.modelComplexity = 1;
  }

  /**
   * Lazy-loads MediaPipe Pose & TensorFlow.js and configures the pose estimator.
   */
  async init(settings) {
    this.applySettings(settings);
    if (this.initialized) return;

    const { Pose, tf } = await ensureVisionLibraries();
    this.tf = tf;

    try {
      await tf.ready();
      this.tfBackend = tf.getBackend() || 'cpu';
    } catch {
      this.tfBackend = 'cpu';
    }

    this.pose = new Pose({
      locateFile: (file) => `${CDN_URLS.mediapipeBase}${file}`
    });

    this.pose.setOptions({
      modelComplexity: this.modelComplexity,
      smoothLandmarks: true,
      enableSegmentation: false,
      smoothSegmentation: false,
      minDetectionConfidence: 0.52,
      minTrackingConfidence: 0.52
    });

    this.pose.onResults((results) => this._handleResults(results));
    this.initialized = true;
  }

  applySettings(settings) {
    const gfx = GRAPHICS_PRESETS[settings.graphics] || GRAPHICS_PRESETS.medium;
    this.mirrorCamera = settings.mirrorCamera !== 'off';
    this.smoothingAlpha = SMOOTHING_ALPHA[settings.poseSmoothing] || SMOOTHING_ALPHA.medium;
    this.baseFrameSkip = gfx.baseFrameSkip;

    if (this.pose && this.modelComplexity !== gfx.poseComplexity) {
      this.modelComplexity = gfx.poseComplexity;
      this.pose.setOptions({ modelComplexity: this.modelComplexity });
    } else {
      this.modelComplexity = gfx.poseComplexity;
    }
  }

  subscribe(callback) {
    this.onLandmarksCallbacks.add(callback);
    return () => this.onLandmarksCallbacks.delete(callback);
  }

  /**
   * Sends a video frame to MediaPipe Pose with adaptive frame skipping for low-end CPUs.
   * @param {HTMLVideoElement} video
   */
  async processFrame(video) {
    if (!this.initialized || !this.pose || this.isProcessing) return;
    if (!video || video.readyState < 2) return;

    this.frameCounter++;
    const effectiveSkip = Math.max(this.baseFrameSkip, this.adaptiveSkip);
    if (this.frameCounter % effectiveSkip !== 0) {
      return;
    }

    this.isProcessing = true;
    const t0 = performance.now();
    try {
      await this.pose.send({ image: video });
      const elapsed = performance.now() - t0;
      this.avgInferenceMs = this.avgInferenceMs * 0.85 + elapsed * 0.15;

      // Adaptive throttling for 4GB / older CPU devices
      if (this.avgInferenceMs > 42) {
        this.adaptiveSkip = 3;
        this.slowDeviceDetected = true;
      } else if (this.avgInferenceMs > 28) {
        this.adaptiveSkip = 2;
        this.slowDeviceDetected = true;
      } else {
        this.adaptiveSkip = 1;
        this.slowDeviceDetected = false;
      }
    } catch {
      // Swallow transient frame drops safely
    } finally {
      this.isProcessing = false;
    }

    // Detect stale tracking if > 900ms since last good landmarks
    if (performance.now() - this.lastPoseTime > 900) {
      this.trackingLost = true;
    }
  }

  _handleResults(results) {
    const raw = results?.poseLandmarks;
    if (!raw || raw.length < 29) {
      this.confidence = 0;
      this.fullBodyVisible = false;
      this.trackingLost = true;
      return;
    }

    const alpha = this.smoothingAlpha;
    if (!this.smoothedLandmarks) {
      this.smoothedLandmarks = raw.map((lm) => ({
        x: this.mirrorCamera ? 1 - lm.x : lm.x,
        y: lm.y,
        z: lm.z || 0,
        visibility: lm.visibility ?? 0.5
      }));
    } else {
      for (let i = 0; i < raw.length; i++) {
        const lm = raw[i];
        const prev = this.smoothedLandmarks[i];
        const targetX = this.mirrorCamera ? 1 - lm.x : lm.x;
        prev.x = prev.x + alpha * (targetX - prev.x);
        prev.y = prev.y + alpha * (lm.y - prev.y);
        prev.z = prev.z + alpha * ((lm.z || 0) - prev.z);
        prev.visibility = prev.visibility * 0.6 + (lm.visibility ?? 0.5) * 0.4;
      }
    }

    this.lastPoseTime = performance.now();
    this._evaluateBodyVisibility(this.smoothedLandmarks);

    const payload = {
      landmarks: this.smoothedLandmarks,
      confidence: this.confidence,
      fullBodyVisible: this.fullBodyVisible,
      trackingLost: this.trackingLost,
      timestamp: this.lastPoseTime
    };

    for (const cb of this.onLandmarksCallbacks) {
      cb(payload);
    }
  }

  _evaluateBodyVisibility(lms) {
    let visSum = 0;
    let allInBounds = true;
    let visibleCount = 0;

    for (const id of CALIBRATION_LANDMARK_IDS) {
      const p = lms[id];
      const v = p?.visibility ?? 0;
      visSum += v;

      const insideFrame = p.x >= 0.02 && p.x <= 0.98 && p.y >= 0.02 && p.y <= 0.98;
      if (v >= 0.45 && insideFrame) {
        visibleCount++;
      } else if (id === POSE_LANDMARKS.LEFT_ANKLE || id === POSE_LANDMARKS.RIGHT_ANKLE || id === POSE_LANDMARKS.NOSE) {
        allInBounds = false;
      }
    }

    this.confidence = visSum / CALIBRATION_LANDMARK_IDS.length;
    this.fullBodyVisible = allInBounds && visibleCount >= CALIBRATION_LANDMARK_IDS.length - 1;
    this.trackingLost = this.confidence < 0.35;
  }

  /**
   * Captures the player's neutral standing proportions once calibration completes.
   */
  captureBaseline() {
    if (!this.smoothedLandmarks) return null;
    const lms = this.smoothedLandmarks;
    const shoulderY = (lms[POSE_LANDMARKS.LEFT_SHOULDER].y + lms[POSE_LANDMARKS.RIGHT_SHOULDER].y) * 0.5;
    const hipY = (lms[POSE_LANDMARKS.LEFT_HIP].y + lms[POSE_LANDMARKS.RIGHT_HIP].y) * 0.5;
    const centerX = (lms[POSE_LANDMARKS.LEFT_HIP].x + lms[POSE_LANDMARKS.RIGHT_HIP].x) * 0.5;
    const torsoHeight = Math.max(0.08, Math.abs(hipY - shoulderY));

    this.baseline = { shoulderY, hipY, centerX, torsoHeight };
    return this.baseline;
  }

  /**
   * Renders mirrored webcam video + glowing neon pose skeleton onto a target canvas.
   * @param {CanvasRenderingContext2D} ctx
   * @param {HTMLVideoElement} video
   * @param {number} width
   * @param {number} height
   * @param {boolean} drawVideo
   */
  renderPreview(ctx, video, width, height, drawVideo = true) {
    ctx.clearRect(0, 0, width, height);

    if (drawVideo && video && video.readyState >= 2) {
      ctx.save();
      if (this.mirrorCamera) {
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, width, height);
      ctx.restore();

      // Subtle dark cyberpunk tint for readability
      ctx.fillStyle = 'rgba(5, 8, 18, 0.32)';
      ctx.fillRect(0, 0, width, height);
    } else {
      ctx.fillStyle = '#050812';
      ctx.fillRect(0, 0, width, height);
    }

    const lms = this.smoothedLandmarks;
    if (!lms || this.trackingLost) return;

    ctx.save();
    ctx.lineWidth = Math.max(2, width * 0.006);
    ctx.strokeStyle = this.fullBodyVisible ? '#00f0ff' : '#ffbe0b';

    for (const [a, b] of SKELETON_CONNECTIONS) {
      const pa = lms[a];
      const pb = lms[b];
      if (!pa || !pb || (pa.visibility < 0.35 && pb.visibility < 0.35)) continue;
      ctx.beginPath();
      ctx.moveTo(pa.x * width, pa.y * height);
      ctx.lineTo(pb.x * width, pb.y * height);
      ctx.stroke();
    }

    // Joints
    for (const id of CALIBRATION_LANDMARK_IDS) {
      const p = lms[id];
      if (!p || p.visibility < 0.35) continue;
      ctx.fillStyle = id === POSE_LANDMARKS.LEFT_WRIST || id === POSE_LANDMARKS.RIGHT_WRIST ? '#b429ff' : '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x * width, p.y * height, Math.max(3, width * 0.008), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
