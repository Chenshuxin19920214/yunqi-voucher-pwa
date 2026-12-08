import jsQR from 'jsqr';

interface NativeBarcodeDetector {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue?: string }>>;
}

async function createHardwareDetector(): Promise<NativeBarcodeDetector | null> {
  try {
    const DetectorCtor = (
      window as unknown as {
        BarcodeDetector?: {
          new (opts?: { formats?: string[] }): NativeBarcodeDetector;
          getSupportedFormats?: () => Promise<string[]>;
        };
      }
    ).BarcodeDetector;
    if (!DetectorCtor) return null;
    if (typeof DetectorCtor.getSupportedFormats === 'function') {
      const supported = await DetectorCtor.getSupportedFormats();
      if (!supported.includes('qr_code')) return null;
    }
    return new DetectorCtor({ formats: ['qr_code'] });
  } catch {
    return null;
  }
}

function tryJsQrOnCanvas(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  inversionAttempts: 'dontInvert' | 'attemptBoth' = 'dontInvert'
): string | null {
  if (w < 40 || h < 40) return null;
  const imgData = ctx.getImageData(x, y, w, h);
  const found = jsQR(imgData.data, w, h, { inversionAttempts });
  return found?.data?.trim() || null;
}

export async function decodeQrFromImageFile(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('无法读取所选图片'));
      el.src = url;
    });

    const detector = await createHardwareDetector();

    // Pass 1: Composite onto white at high-res (1280px max) -> fixes transparent PNGs & 50MP photos
    const scales = [1280, 760];
    for (const maxDim of scales) {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) continue;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      // Hardware BarcodeDetector first (instant)
      if (detector && maxDim === scales[0]) {
        try {
          const hits = await detector.detect(canvas);
          const val = hits.find((item) => item.rawValue?.trim())?.rawValue?.trim();
          if (val) return val;
        } catch {
          // continue to jsQR
        }
      }

      // Full-frame jsQR
      const fullHit = tryJsQrOnCanvas(ctx, 0, 0, w, h, 'attemptBoth');
      if (fullHit) return fullHit;

      // Lower-half center crop (specifically boosts tall Qingqiu voucher posters!)
      if (h > w * 1.15) {
        const cropY = Math.floor(h * 0.48);
        const cropH = h - cropY;
        const lowerHit = tryJsQrOnCanvas(ctx, 0, cropY, w, cropH, 'attemptBoth');
        if (lowerHit) return lowerHit;
      }
    }

    throw new Error('未识别到有效二维码');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface WebCameraScannerHandle {
  stop: () => void;
  devices: MediaDeviceInfo[];
  activeDeviceId?: string;
}

export async function startWebCameraScan(options: {
  videoEl: HTMLVideoElement;
  deviceId?: string;
  onDecoded: (code: string) => void;
}): Promise<WebCameraScannerHandle> {
  const { videoEl, deviceId, onDecoded } = options;

  const videoConstraints: MediaTrackConstraints = deviceId
    ? {
        deviceId: { exact: deviceId },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      }
    : {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      };

  const stream = await navigator.mediaDevices.getUserMedia({
    video: videoConstraints,
    audio: false,
  });

  // Enable continuous autofocus when supported by the browser/camera track
  const track = stream.getVideoTracks()[0];
  try {
    const caps = (track.getCapabilities?.() || {}) as { focusMode?: string[] };
    if (caps.focusMode && caps.focusMode.includes('continuous')) {
      await track.applyConstraints({
        advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
      });
    }
  } catch {
    // ignore unsupported focus constraint
  }

  videoEl.srcObject = stream;
  videoEl.setAttribute('playsinline', 'true');
  videoEl.muted = true;
  await videoEl.play();

  let devices: MediaDeviceInfo[] = [];
  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    devices = all.filter((d) => d.kind === 'videoinput');
  } catch {
    devices = [];
  }

  const activeDeviceId = track.getSettings?.().deviceId || deviceId;
  const detector = await createHardwareDetector();

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  let stopped = false;
  let rafId = 0;
  let frameTick = 0;
  let lastScanAt = 0;
  let inFlight = false;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(rafId);
    stream.getTracks().forEach((t) => t.stop());
    videoEl.srcObject = null;
  };

  const loop = async (ts: number) => {
    if (stopped) return;
    rafId = requestAnimationFrame(loop);

    // ~14 fps scan cadence (fast & cool)
    if (inFlight || ts - lastScanAt < 70) return;
    if (videoEl.readyState < 2 || !videoEl.videoWidth || !videoEl.videoHeight) return;

    lastScanAt = ts;
    inFlight = true;
    frameTick++;

    try {
      // Path A: Hardware BarcodeDetector directly on video frame (fastest!)
      if (detector) {
        try {
          const hits = await detector.detect(videoEl);
          const code = hits.find((h) => h.rawValue?.trim())?.rawValue?.trim();
          if (code && !stopped) {
            stop();
            onDecoded(code);
            return;
          }
        } catch {
          // fall through to jsQR
        }
      }

      // Path B: Fast jsQR alternating center crop (sharpest) & full frame
      if (ctx) {
        const vw = videoEl.videoWidth;
        const vh = videoEl.videoHeight;
        const targetW = Math.min(640, vw);
        const scale = targetW / vw;
        const targetH = Math.round(vh * scale);

        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        ctx.drawImage(videoEl, 0, 0, targetW, targetH);

        let hit: string | null = null;
        if (frameTick % 2 === 1) {
          // Center 72% square crop where users hold QR codes
          const side = Math.round(Math.min(targetW, targetH) * 0.78);
          const cx = Math.floor((targetW - side) / 2);
          const cy = Math.floor((targetH - side) / 2);
          hit = tryJsQrOnCanvas(ctx, cx, cy, side, side, 'dontInvert');
        } else {
          hit = tryJsQrOnCanvas(ctx, 0, 0, targetW, targetH, 'dontInvert');
        }

        if (hit && !stopped) {
          stop();
          onDecoded(hit);
          return;
        }
      }
    } finally {
      inFlight = false;
    }
  };

  rafId = requestAnimationFrame(loop);

  return { stop, devices, activeDeviceId };
}
