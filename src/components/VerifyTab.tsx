import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Image as ImageIcon,
  Keyboard,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import type { VerifyResponse, VoucherStats } from '../types';
import { playFeedback } from '../utils/feedback';
import { formatDateDots, formatDateTime, formatSerial } from '../utils/format';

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
    return () => {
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
      setResult(res);
      if (res.stats) {
        onStatsUpdated(res.stats);
      }
      playFeedback(res.ok ? 'success' : 'error');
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
      }, 600);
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
        '当前页面不是 HTTPS 安全环境，手机浏览器会禁止调用摄像头。请通过 HTTPS 网址访问，或使用下方「相册识图 / 手动输码」完成验券。'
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
          qrbox: { width: 220, height: 220 },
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
        setCameraError('无法打开摄像头（可能无可用相机或非 HTTPS 环境），可使用相册识图或手动输入券码。');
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

  const resultTone = !result
    ? null
    : result.ok
    ? 'success'
    : result.status === 'ALREADY_REDEEMED' || result.status === 'EXPIRED'
    ? 'warning'
    : 'error';

  return (
    <div>
      {/* Hidden container for file QR decoding */}
      <div id={FILE_READER_ID} style={{ display: 'none' }} />

      {/* Verification Result Banner */}
      {result && resultTone && (
        <div className={`result-card ${resultTone}`}>
          <div className="result-head">
            {resultTone === 'success' ? (
              <CheckCircle2 size={28} color="#1f8a5b" />
            ) : resultTone === 'warning' ? (
              <ShieldAlert size={28} color="#c47a1c" />
            ) : (
              <XCircle size={28} color="#c63e3a" />
            )}
            <div>
              <h3 className="result-title">{result.message}</h3>
              {result.voucher && (
                <div style={{ fontSize: 12, color: '#627068', marginTop: 2 }}>
                  券码：{result.voucher.code}（{formatSerial(result.voucher.index)}）
                </div>
              )}
            </div>
          </div>

          {result.voucher && result.voucher.status !== 'available' && (
            <div className="result-details">
              <div className="detail-row">
                <span className="detail-label">体验项目</span>
                <span className="detail-val">
                  {result.voucher.serviceName || '舒缓头疗'} · {result.voucher.duration || '15分钟'}
                </span>
              </div>
              <div className="detail-row">
                <span className="detail-label">发券技师</span>
                <span className="detail-val" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {result.voucher.technicianAvatar && (
                    <img
                      src={result.voucher.technicianAvatar}
                      alt={result.voucher.technicianName}
                      style={{ width: 20, height: 20, borderRadius: '50%', objectFit: 'cover' }}
                    />
                  )}
                  {result.voucher.technicianName || '-'}
                </span>
              </div>
              <div className="detail-row">
                <span className="detail-label">有效期</span>
                <span className="detail-val">
                  {formatDateDots(result.voucher.issuedAt)} 至 {formatDateDots(result.voucher.expiresAt)}
                </span>
              </div>
              {result.voucher.redeemedAt && (
                <div className="detail-row">
                  <span className="detail-label">核销时间</span>
                  <span className="detail-val">{formatDateTime(result.voucher.redeemedAt)}</span>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            className="secondary-btn"
            style={{ marginTop: 14, minHeight: 42, background: '#ffffff' }}
            onClick={() => {
              setResult(null);
              startCamera();
            }}
          >
            <RefreshCw size={15} /> 继续扫码验下一张
          </button>
        </div>
      )}

      {/* Camera Scanner Card */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Camera size={16} color="#2b4a3e" />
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
          {!scanning && (
            <div className="scanner-placeholder">
              <Camera size={38} color="#dfc496" />
              <p>
                {cameraError
                  ? cameraError
                  : '点击下方按钮开启手机后置摄像头，对准顾客电子券上的二维码即可自动核销。'}
              </p>
              <button
                type="button"
                className="primary-btn"
                style={{ minHeight: 44, fontSize: 14, maxWidth: 220, margin: '0 auto' }}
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
            <Keyboard size={16} color="#2b4a3e" />
            手动输入密码核销（备用）
          </h2>
        </div>
        <form className="manual-form" onSubmit={handleManualSubmit}>
          <input
            type="text"
            className="text-input code-input"
            placeholder="输入券码，如 HT-XXXX-XXXX"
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
        <p style={{ margin: '8px 0 0', fontSize: 11, color: '#8c9690' }}>
          提示：支持不区分大小写，可省略横杠直接输入 10 位字母数字。
        </p>
      </div>
    </div>
  );
}
