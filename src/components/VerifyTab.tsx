import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, Image as ImageIcon, Keyboard } from 'lucide-react';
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

export function VerifyTab({ onStatsUpdated, onToast }: VerifyTabProps) {
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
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

  const startCamera = async () => {
    setCameraError(null);
    setResult(null);

    if (
      typeof window !== 'undefined' &&
      !window.isSecureContext &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ) {
      setCameraError(
        '当前页面不是 HTTPS 安全环境，手机浏览器会禁止调用摄像头。请使用 HTTPS 链接打开，或点击下方「相册选图识码 / 手动输码」完成验券。'
      );
      return;
    }

    try {
      await stopCamera();
      const html5QrCode = new Html5Qrcode(READER_ID, { verbose: false });
      scannerRef.current = html5QrCode;
      setScanning(true);

      await html5QrCode.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 225, height: 225 },
          aspectRatio: 1.0,
        },
        async (decodedText) => {
          if (busyRef.current) return;
          await stopCamera();
          await submitVerification(decodedText);
        },
        () => {
          // ignore per-frame miss
        }
      );
    } catch (err) {
      setScanning(false);
      scannerRef.current = null;
      const msg = (err as Error)?.message || '';
      if (msg.includes('Permission') || msg.includes('NotAllowed')) {
        setCameraError('未获得摄像头权限，请在浏览器设置中允许相机权限后重试。');
      } else {
        setCameraError('无法打开摄像头（可能无可用相机或未授权），可使用相册选图识码或手动输入。');
      }
    }
  };

  const handleImageScan = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    await stopCamera();
    setCameraError(null);
    setVerifying(true);
    try {
      const fileScanner = new Html5Qrcode(FILE_READER_ID, { verbose: false });
      const decoded = await fileScanner.scanFile(file, false);
      fileScanner.clear();
      setVerifying(false);
      await submitVerification(decoded);
    } catch {
      setVerifying(false);
      playFeedback('error');
      onToast('未在图片中识别到有效二维码，请确保二维码清晰');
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
            <button type="button" className="link-btn" onClick={stopCamera}>
              <CameraOff size={14} /> 关闭相机
            </button>
          )}
        </div>

        <div className="scanner-box">
          <div id={READER_ID} style={{ display: scanning ? 'block' : 'none' }} />
          {scanning && <div className="scanner-laser" />}
          {!scanning && (
            <div className="scanner-placeholder">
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
                onClick={startCamera}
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
            <button type="button" className="secondary-btn" onClick={startCamera} disabled={verifying}>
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
