import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, CameraOff, Image as ImageIcon, Keyboard, SwitchCamera, Zap } from 'lucide-react';
import { api } from '../api/client';
import type { VerifyResponse, VoucherStats } from '../types';
import { playFeedback } from '../utils/feedback';
import { isNativeAndroidApp, QingqiuNative } from '../utils/nativeBridge';
import {
  decodeQrFromImageFile,
  startWebCameraScan,
  type WebCameraScannerHandle,
} from '../utils/qrScanner';
import { VerifyResultOverlay } from './VerifyResultOverlay';

interface VerifyTabProps {
  onStatsUpdated: (stats: VoucherStats) => void;
  onToast: (msg: string) => void;
}

export function VerifyTab({ onStatsUpdated, onToast }: VerifyTabProps) {
  const isNativeApk = isNativeAndroidApp();
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceIdx, setDeviceIdx] = useState(0);
  const [manualCode, setManualCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<VerifyResponse | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const handleRef = useRef<WebCameraScannerHandle | null>(null);
  const busyRef = useRef(false);

  const stopWebCamera = () => {
    if (handleRef.current) {
      handleRef.current.stop();
      handleRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        stopWebCamera();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      stopWebCamera();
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

  const startNativeScan = async () => {
    setCameraError(null);
    setResult(null);
    try {
      const res = await QingqiuNative.scanQrCode();
      if (res?.ok && res.code) {
        await submitVerification(res.code);
      }
    } catch (err) {
      setCameraError((err as Error).message || '无法拉起原生扫码器，请检查相机权限');
    }
  };

  const startCamera = async (overrideDeviceIdx?: number) => {
    if (isNativeApk) {
      await startNativeScan();
      return;
    }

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

    stopWebCamera();
    setScanning(true);

    // Wait a frame so <video> is mounted cleanly
    await new Promise((r) => requestAnimationFrame(r));
    const videoEl = videoRef.current;
    if (!videoEl) {
      setScanning(false);
      return;
    }

    try {
      const targetDeviceId =
        overrideDeviceIdx !== undefined ? devices[overrideDeviceIdx]?.deviceId : undefined;

      const handle = await startWebCameraScan({
        videoEl,
        deviceId: targetDeviceId,
        onDecoded: async (decodedText) => {
          handleRef.current = null;
          setScanning(false);
          await submitVerification(decodedText);
        },
      });

      handleRef.current = handle;
      if (handle.devices.length > 0) {
        setDevices(handle.devices);
        const idx = handle.devices.findIndex((d) => d.deviceId === handle.activeDeviceId);
        if (idx >= 0) setDeviceIdx(idx);
      }
    } catch (err) {
      stopWebCamera();
      const msg = (err as Error)?.message || '';
      if (msg.includes('Permission') || msg.includes('NotAllowed')) {
        setCameraError('未获得摄像头权限，请在浏览器或系统设置中允许相机权限后重试。');
      } else {
        setCameraError('无法打开摄像头，请检查权限或使用下方「相册选图识码 / 手动输入」。');
      }
    }
  };

  const handleSwitchCamera = async () => {
    if (devices.length < 2) {
      onToast('未检测到其他可用摄像头');
      return;
    }
    const nextIdx = (deviceIdx + 1) % devices.length;
    setDeviceIdx(nextIdx);
    await startCamera(nextIdx);
    onToast(`已切换镜头 (${nextIdx + 1}/${devices.length})`);
  };

  const handleImageScan = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    stopWebCamera();
    setCameraError(null);
    setVerifying(true);
    try {
      const decoded = await decodeQrFromImageFile(file);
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
    stopWebCamera();
    await submitVerification(manualCode);
  };

  return (
    <div>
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
          {isNativeApk ? (
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: '#2f7d53',
                background: '#eaf5ee',
                padding: '3px 9px',
                borderRadius: 999,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 3,
              }}
            >
              <Zap size={11} /> 原生硬件极速扫码
            </span>
          ) : (
            scanning && (
              <div style={{ display: 'flex', gap: 6 }}>
                {devices.length > 1 && (
                  <button type="button" className="link-btn" onClick={handleSwitchCamera}>
                    <SwitchCamera size={14} /> 切镜头
                  </button>
                )}
                <button type="button" className="link-btn" onClick={stopWebCamera}>
                  <CameraOff size={14} /> 关闭
                </button>
              </div>
            )
          )}
        </div>

        <div className="scanner-box">
          {!isNativeApk && (
            <video
              ref={videoRef}
              playsInline
              muted
              style={{
                width: '100%',
                height: 300,
                objectFit: 'cover',
                display: scanning ? 'block' : 'none',
              }}
            />
          )}

          {!isNativeApk && scanning && (
            <>
              <div className="scanner-reticle" />
              <div className="scanner-laser" />
              <div className="scanner-status-pill">正在自动对焦极速识别…</div>
            </>
          )}

          {(!scanning || isNativeApk) && (
            <div className="scanner-placeholder">
              <Camera size={40} color="#e5c185" />
              <p>
                {cameraError
                  ? cameraError
                  : isNativeApk
                  ? '点击下方按钮拉起原生硬件扫一扫（连续自动对焦 + 开灯补光），秒速核销青丘礼券。'
                  : '开启手机后置摄像头，对准顾客青丘礼券上的二维码即可极速自动核销。'}
              </p>
              <button
                type="button"
                className="primary-btn"
                style={{ minHeight: 48, fontSize: 14.5, maxWidth: 230, margin: '0 auto' }}
                onClick={() => startCamera()}
                disabled={verifying}
              >
                <Camera size={17} /> {isNativeApk ? '原生扫一扫核销' : '开启摄像头扫码'}
              </button>
            </div>
          )}
        </div>

        <div className="scanner-actions">
          {!isNativeApk && scanning ? (
            <button type="button" className="secondary-btn" onClick={stopWebCamera}>
              <CameraOff size={16} /> 停止扫描
            </button>
          ) : (
            <button
              type="button"
              className="secondary-btn"
              onClick={() => startCamera()}
              disabled={verifying}
            >
              <Camera size={16} /> {isNativeApk ? '启动原生扫码' : '启动扫码'}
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
