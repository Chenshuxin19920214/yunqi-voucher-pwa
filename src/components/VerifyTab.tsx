import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats, type CameraDevice } from 'html5-qrcode';
import { Camera, CameraOff, Image as ImageIcon, Keyboard, SwitchCamera } from 'lucide-react';
import { api } from '../api/client';
import type { VerifyResponse, VoucherStats } from '../types';
import { playFeedback } from '../utils/feedback';
import { VerifyResultOverlay } from './VerifyResultOverlay';

interface VerifyTabProps {
  onStatsUpdated: (stats: VoucherStats) => void;
  onToast: (msg: string) => void;
}

const READER_ID = 'qr-reader';
const FILE_READER_ID = 'qr-file-reader-hidden';

function pickBestBackCameraIndex(cameras: CameraDevice[]): number {
  if (cameras.length <= 1) return 0;
  // Prefer main rear/back camera (avoid front, macro, ultra-wide if labeled)
  const backMainIdx = cameras.findIndex((c) => {
    const label = (c.label || '').toLowerCase();
    const isBack = label.includes('back') || label.includes('rear') || label.includes('后置') || label.includes('environment');
    const isWeird = label.includes('wide') || label.includes('macro') || label.includes('tele') || label.includes('depth');
    return isBack && !isWeird;
  });
  if (backMainIdx !== -1) return backMainIdx;

  const anyBackIdx = cameras.findIndex((c) => {
    const label = (c.label || '').toLowerCase();
    return label.includes('back') || label.includes('rear') || label.includes('后置') || label.includes('environment');
  });
  if (anyBackIdx !== -1) return anyBackIdx;

  // On many Android devices, the last camera in the list is the main rear camera
  return cameras.length - 1;
}

async function resizeImageForQrScan(file: File, maxDim = 1200): Promise<File> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      // Composite on white so transparent PNG posters have crisp contrast!
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          resolve(new File([blob], 'scan.jpg', { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.92
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('无法读取所选图片'));
    };
    img.src = url;
  });
}

export function VerifyTab({ onStatsUpdated, onToast }: VerifyTabProps) {
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [cameraIdx, setCameraIdx] = useState<number>(0);
  const [manualCode, setManualCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<VerifyResponse | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const busyRef = useRef(false);

  const stopCamera = async () => {
    const inst = scannerRef.current;
    if (!inst) {
      setScanning(false);
      return;
    }
    try {
      if (inst.isScanning) {
        await inst.stop();
      }
      inst.clear();
    } catch {
      // ignore stop errors
    } finally {
      scannerRef.current = null;
      setScanning(false);
    }
  };

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        stopCamera();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      stopCamera();
    };
  }, []);

  const submitVerification = async (rawCode: string) => {
    const code = rawCode.trim();
    if (!code || busyRef.current) return;
    busyRef.current = true;
    setVerifying(true);
    try {
      const res = await api.verifyVoucher(code);
      if (res.stats) {
        onStatsUpdated(res.stats);
      }
      playFeedback(res.ok ? 'success' : 'error');
      setResult(res);
      if (res.ok) {
        setManualCode('');
      }
    } catch (err) {
      playFeedback('error');
      onToast((err as Error).message);
    } finally {
      setVerifying(false);
      setTimeout(() => {
        busyRef.current = false;
      }, 650);
    }
  };

  const startCamera = async (overrideDeviceIdx?: number) => {
    setCameraError(null);
    setResult(null);

    if (
      typeof window !== 'undefined' &&
      !window.isSecureContext &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ) {
      setCameraError(
        '当前页面不是 HTTPS 安全环境，手机浏览器会禁止调用摄像头。请使用 HTTPS 链接或 APK 打开，或点击下方「相册选图识码 / 手动输码」完成验券。'
      );
      return;
    }

    try {
      await stopCamera();

      // Wait one animation frame so #qr-reader has real layout dimensions
      setScanning(true);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

      const html5QrCode = new Html5Qrcode(READER_ID, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        useBarCodeDetectorIfSupported: true,
        verbose: false,
      });
      scannerRef.current = html5QrCode;

      // Enumerate cameras if possible so user can switch lens on multi-camera Android phones
      let availableCameras = cameras;
      let targetIdx = overrideDeviceIdx ?? cameraIdx;
      let cameraSource: string | MediaTrackConstraints = {
        facingMode: { ideal: 'environment' },
      };

      if (overrideDeviceIdx !== undefined && availableCameras[overrideDeviceIdx]) {
        cameraSource = availableCameras[overrideDeviceIdx].id;
        setCameraIdx(overrideDeviceIdx);
      } else {
        try {
          const list = await Html5Qrcode.getCameras();
          if (list && list.length > 0) {
            availableCameras = list;
            setCameras(list);
            targetIdx = pickBestBackCameraIndex(list);
            setCameraIdx(targetIdx);
            cameraSource = list[targetIdx].id;
          }
        } catch {
          // Fall back to facingMode: environment constraint
        }
      }

      // Full-frame QR scanning (no restrictive qrbox crop or forced 1:1 aspect ratio!)
      await html5QrCode.start(
        cameraSource,
        {
          fps: 15,
          disableFlip: false,
        },
        async (decodedText) => {
          if (busyRef.current) return;
          await stopCamera();
          await submitVerification(decodedText);
        },
        () => {
          // per-frame miss is normal
        }
      );
    } catch (err) {
      setScanning(false);
      scannerRef.current = null;
      const msg = (err as Error)?.message || '';
      if (msg.includes('Permission') || msg.includes('NotAllowed')) {
        setCameraError('未获得摄像头权限，请在手机「应用权限设置」中允许相机权限后重试。');
      } else {
        setCameraError('无法打开摄像头，请检查权限或使用下方「相册选图识码 / 手动输入」。');
      }
    }
  };

  const handleSwitchCamera = async () => {
    if (cameras.length < 2) {
      onToast('未检测到其他可用摄像头');
      return;
    }
    const nextIdx = (cameraIdx + 1) % cameras.length;
    await startCamera(nextIdx);
    onToast(`已切换镜头 (${nextIdx + 1}/${cameras.length})`);
  };

  const handleImageScan = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    await stopCamera();
    setCameraError(null);
    setVerifying(true);
    try {
      const fileScanner = new Html5Qrcode(FILE_READER_ID, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        useBarCodeDetectorIfSupported: true,
        verbose: false,
      });

      let decoded = '';
      try {
        // First composite onto crisp white & normalize resolution (fixes transparent PNG & huge 50MP photos!)
        const prepared = await resizeImageForQrScan(file, 1200);
        decoded = await fileScanner.scanFile(prepared, false);
      } catch {
        // Fallback to raw original file
        decoded = await fileScanner.scanFile(file, false);
      }

      fileScanner.clear();
      setVerifying(false);
      await submitVerification(decoded);
    } catch {
      setVerifying(false);
      playFeedback('error');
      onToast('未在图片中识别到二维码，请确保二维码清晰完整');
    }
  };

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) {
      onToast('请输入券码');
      return;
    }
    await stopCamera();
    await submitVerification(manualCode);
  };

  return (
    <div>
      {/* Hidden container for file QR decoding */}
      <div id={FILE_READER_ID} style={{ display: 'none' }} />

      {/* Celebratory Full-Screen Verification Overlay */}
      <VerifyResultOverlay
        result={result}
        onClose={() => setResult(null)}
        onScanNext={() => {
          setResult(null);
          startCamera();
        }}
      />

      {/* Camera Scanner Card */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Camera size={16} color="#462e16" />
            摄像头扫码验券
          </h2>
          {scanning && (
            <div style={{ display: 'flex', gap: 6 }}>
              {cameras.length > 1 && (
                <button type="button" className="link-btn" onClick={handleSwitchCamera}>
                  <SwitchCamera size={14} /> 切镜头
                </button>
              )}
              <button type="button" className="link-btn" onClick={stopCamera}>
                <CameraOff size={14} /> 关闭
              </button>
            </div>
          )}
        </div>

        <div className="scanner-box">
          {/* Keep #qr-reader always mounted with real width so Html5Qrcode never measures 0px */}
          <div
            id={READER_ID}
            style={{
              width: '100%',
              minHeight: 280,
              visibility: scanning ? 'visible' : 'hidden',
            }}
          />
          {scanning && (
            <>
              <div className="scanner-reticle" />
              <div className="scanner-laser" />
              <div className="scanner-status-pill">正在全画面自动识别二维码…</div>
            </>
          )}
          {!scanning && (
            <div className="scanner-placeholder scanner-overlay-placeholder">
              <Camera size={38} color="#e5c185" />
              <p>
                {cameraError
                  ? cameraError
                  : '开启手机后置摄像头，对准顾客青丘礼券上的二维码即可自动核销并弹出成功提示。'}
              </p>
              <button
                type="button"
                className="primary-btn"
                style={{ minHeight: 46, fontSize: 14, maxWidth: 224, margin: '0 auto' }}
                onClick={() => startCamera()}
                disabled={verifying}
              >
                <Camera size={16} /> 开启摄像头扫码
              </button>
            </div>
          )}
        </div>

        <div className="scanner-actions">
          {scanning ? (
            <button type="button" className="secondary-btn" onClick={stopCamera}>
              <CameraOff size={16} /> 停止扫描
            </button>
          ) : (
            <button
              type="button"
              className="secondary-btn"
              onClick={() => startCamera()}
              disabled={verifying}
            >
              <Camera size={16} /> 启动扫码
            </button>
          )}

          <label className="secondary-btn" style={{ cursor: 'pointer' }}>
            <ImageIcon size={16} /> 相册选图识码
            <input
              type="file"
              accept="image/*"
              onChange={handleImageScan}
              style={{ display: 'none' }}
            />
          </label>
        </div>
      </div>

      {/* Manual Code Fallback */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Keyboard size={16} color="#462e16" />
            手动输入密码核销（备用）
          </h2>
        </div>
        <form className="manual-form" onSubmit={handleManualSubmit}>
          <input
            type="text"
            className="text-input code-input"
            placeholder="输入礼券底部小字密码"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            autoComplete="off"
          />
          <button
            type="submit"
            className="compact-submit"
            disabled={verifying || !manualCode.trim()}
          >
            {verifying ? '核销中...' : '核销'}
          </button>
        </form>
        <p style={{ margin: '8px 0 0', fontSize: 11, color: '#9e8770' }}>
          提示：支持不区分大小写，可省略横杠直接输入 10 位字母数字。
        </p>
      </div>
    </div>
  );
}
