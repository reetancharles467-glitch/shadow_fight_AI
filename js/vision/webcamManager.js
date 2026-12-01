/**
 * @fileoverview Webcam stream lifecycle, device enumeration, resolution presets,
 * friendly error classification, and ultra-low-cost luminance estimation.
 */

import { CAMERA_PRESETS } from '../core/config.js';

export class WebcamManager {
  /**
   * @param {HTMLVideoElement} videoElement
   */
  constructor(videoElement) {
    this.video = videoElement;
    this.stream = null;
    this.activeDeviceId = '';
    this.currentQuality = '480p';

    // Tiny reusable offscreen canvas for fast scene brightness sampling
    this._lumaCanvas = document.createElement('canvas');
    this._lumaCanvas.width = 32;
    this._lumaCanvas.height = 24;
    this._lumaCtx = this._lumaCanvas.getContext('2d', { willReadFrequently: true });
    this._lastLuma = 128;
    this._frameCounter = 0;
  }

  isActive() {
    return Boolean(this.stream && this.video && this.video.readyState >= 2);
  }

  getResolutionLabel() {
    if (!this.video || !this.video.videoWidth) return '--';
    return `${this.video.videoWidth}x${this.video.videoHeight}`;
  }

  /**
   * Lists connected video input devices.
   * @returns {Promise<MediaDeviceInfo[]>}
   */
  async listCameras() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      return [];
    }
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === 'videoinput');
  }

  /**
   * Starts or restarts the webcam with requested quality and optional deviceId.
   * @param {'360p'|'480p'|'720p'|'1080p'} quality
   * @param {string} [deviceId]
   */
  async start(quality = '480p', deviceId = '') {
    this.stop();
    this.currentQuality = quality;
    if (deviceId) this.activeDeviceId = deviceId;

    if (!window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
      throw this._makeError(
        'INSECURE_CONTEXT',
        'HTTPS Required for Webcam',
        'Browser security blocks webcam access on insecure origins. Deploy on GitHub Pages (HTTPS) or run via localhost.'
      );
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw this._makeError(
        'UNSUPPORTED_BROWSER',
        'Webcam API Unavailable',
        'Your browser does not support getUserMedia. Please use the latest Chrome, Edge, Firefox, or Safari.'
      );
    }

    const preset = CAMERA_PRESETS[quality] || CAMERA_PRESETS['480p'];
    const videoConstraints = {
      width: { ideal: preset.width },
      height: { ideal: preset.height },
      frameRate: { ideal: 30, max: 60 }
    };

    if (this.activeDeviceId) {
      videoConstraints.deviceId = { exact: this.activeDeviceId };
    } else {
      videoConstraints.facingMode = 'user';
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: videoConstraints
      });
    } catch (err) {
      // Fallback if camera cannot satisfy specific resolution/device constraint
      if (err && (err.name === 'OverconstrainedError' || err.name === 'ConstraintNotSatisfiedError')) {
        try {
          this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
        } catch (fallbackErr) {
          throw this._classifyMediaError(fallbackErr);
        }
      } else {
        throw this._classifyMediaError(err);
      }
    }

    this.video.srcObject = this.stream;
    await new Promise((resolve, reject) => {
      const onLoaded = () => {
        cleanup();
        this.video.play().then(resolve).catch(resolve);
      };
      const onError = () => {
        cleanup();
        reject(this._makeError('STREAM_ERROR', 'Video Stream Error', 'Unable to decode frames from the webcam.'));
      };
      const cleanup = () => {
        this.video.removeEventListener('loadedmetadata', onLoaded);
        this.video.removeEventListener('error', onError);
      };
      this.video.addEventListener('loadedmetadata', onLoaded);
      this.video.addEventListener('error', onError);
    });

    const track = this.stream.getVideoTracks()[0];
    if (track && track.getSettings) {
      const settings = track.getSettings();
      if (settings.deviceId) {
        this.activeDeviceId = settings.deviceId;
      }
    }
  }

  /**
   * Stops active webcam tracks cleanly to release hardware LED & memory.
   */
  stop() {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
  }

  /**
   * Estimates average perceived brightness [0..255] every 12 calls.
   * @returns {{ luma: number, status: 'good'|'dim'|'dark' }}
   */
  sampleLuminance() {
    if (!this.isActive()) {
      return { luma: 0, status: 'dark' };
    }

    this._frameCounter++;
    if (this._frameCounter % 12 === 1) {
      this._lumaCtx.drawImage(this.video, 0, 0, 32, 24);
      const { data } = this._lumaCtx.getImageData(0, 0, 32, 24);
      let sum = 0;
      const pixels = data.length / 4;
      for (let i = 0; i < data.length; i += 4) {
        // Rec. 709 perceived luminance
        sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      }
      this._lastLuma = Math.round(sum / pixels);
    }

    let status = 'good';
    if (this._lastLuma < 32) status = 'dark';
    else if (this._lastLuma < 56) status = 'dim';

    return { luma: this._lastLuma, status };
  }

  _classifyMediaError(err) {
    const name = err?.name || '';
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return this._makeError(
        'NO_WEBCAM',
        'No Webcam Detected',
        'No camera hardware was found. Connect a webcam or enable your laptop camera and click Retry.'
      );
    }
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return this._makeError(
        'WEBCAM_DENIED',
        'Webcam Permission Denied',
        'Camera access is blocked. Click the camera icon in your browser address bar, allow access, and click Retry.'
      );
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return this._makeError(
        'CAMERA_BUSY',
        'Webcam Busy or Unavailable',
        'Another app (such as Zoom, Teams, or OBS) may be using your camera. Close it and click Retry.'
      );
    }
    return this._makeError(
      'CAMERA_FAILED',
      'Unable to Start Camera',
      err?.message || 'An unexpected camera error occurred. Try switching camera quality to 360p or 480p.'
    );
  }

  _makeError(code, title, message) {
    const error = new Error(message);
    error.code = code;
    error.title = title;
    return error;
  }
}
