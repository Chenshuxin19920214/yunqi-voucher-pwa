import { useEffect, useRef } from 'react';
import { RefreshCw, ShieldAlert, XCircle } from 'lucide-react';
import type { VerifyResponse } from '../types';
import { formatDateDots, formatDateTime, formatSerial } from '../utils/format';

interface VerifyResultOverlayProps {
  result: VerifyResponse | null;
  onClose: () => void;
  onScanNext: () => void;
}

interface PetalParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  color: string;
  alpha: number;
  shape: 'petal' | 'spark';
}

const PALETTE = ['#E5C185', '#D6A461', '#F4DFC0', '#4A9C6F', '#E7B49A', '#C88D55'];

export function VerifyResultOverlay({
  result,
  onClose,
  onScanNext,
}: VerifyResultOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!result || !result.ok) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.36;
    const particles: PetalParticle[] = [];

    for (let i = 0; i < 68; i++) {
      const angle = (Math.PI * 2 * i) / 68 + (Math.random() - 0.5) * 0.4;
      const speed = 3.2 + Math.random() * 7.2;
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.6,
        size: 5 + Math.random() * 7,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.16,
        color: PALETTE[i % PALETTE.length],
        alpha: 1,
        shape: i % 3 === 0 ? 'spark' : 'petal',
      });
    }

    let frame = 0;
    let rafId = 0;

    const tick = () => {
      frame++;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.14; // soft gravity
        p.vx *= 0.985;
        p.rot += p.vRot;
        if (frame > 52) {
          p.alpha = Math.max(0, p.alpha - 0.016);
        }
        if (p.alpha > 0.01 && p.y < window.innerHeight + 40) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          if (p.shape === 'petal') {
            ctx.beginPath();
            ctx.ellipse(0, 0, p.size, p.size * 0.52, 0, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      if (alive && frame < 200) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [result]);

  if (!result) return null;

  const tone: 'success' | 'warning' | 'error' = result.ok
    ? 'success'
    : result.status === 'ALREADY_REDEEMED' || result.status === 'EXPIRED'
    ? 'warning'
    : 'error';

  const bigHeadline = result.ok
    ? '验券成功'
    : result.status === 'ALREADY_REDEEMED'
    ? '该券已核销'
    : result.status === 'EXPIRED'
    ? '该券已过期'
    : result.status === 'NOT_ISSUED'
    ? '尚未发放'
    : '无效券码';

  const subText = result.ok
    ? '已标记核销 · 恭迎贵宾舒享体验'
    : result.message;

  return (
    <div className="verify-overlay" role="dialog" aria-modal="true">
      {result.ok && <canvas ref={canvasRef} className="confetti-canvas" />}

      <div className={`verify-dialog ${!result.ok ? 'shake' : ''}`}>
        <div className="verify-badge-stage">
          {result.ok ? (
            <>
              <span className="ripple-ring" />
              <span className="ripple-ring ring-2" />
              <div className="success-seal">
                <svg width="42" height="42" viewBox="0 0 42 42" fill="none">
                  <path
                    className="check-path"
                    d="M 10 22 L 18 30 L 33 13"
                    stroke="#FFFDF9"
                    strokeWidth="4.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </>
          ) : tone === 'warning' ? (
            <div className="alert-seal warning">
              <ShieldAlert size={42} color="#FFFDF9" />
            </div>
          ) : (
            <div className="alert-seal error">
              <XCircle size={42} color="#FFFDF9" />
            </div>
          )}
        </div>

        <h2 className={`verify-big-title ${tone}`}>{bigHeadline}</h2>
        <p className="verify-big-sub">{subText}</p>

        {result.voucher && result.voucher.status !== 'available' && (
          <div className="verify-summary-box">
            <div className="detail-row">
              <span className="detail-label">体验项目</span>
              <span className="detail-val">
                {result.voucher.serviceName || '舒缓头疗'} · {result.voucher.duration || '15分钟'}
              </span>
            </div>
            <div className="detail-row">
              <span className="detail-label">专属技师</span>
              <span
                className="detail-val"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}
              >
                {result.voucher.technicianAvatar && (
                  <img
                    src={result.voucher.technicianAvatar}
                    alt={result.voucher.technicianName}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: '50%',
                      objectFit: 'cover',
                      objectPosition: '50% 18%',
                      border: '1px solid #d7b285',
                    }}
                  />
                )}
                {result.voucher.technicianName || '-'}
              </span>
            </div>
            <div className="detail-row">
              <span className="detail-label">礼券编号</span>
              <span className="detail-val">{formatSerial(result.voucher.index)}</span>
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

        <div style={{ display: 'grid', gap: 10 }}>
          <button
            type="button"
            className="primary-btn"
            style={{ minHeight: 50 }}
            onClick={onClose}
          >
            {result.ok ? '确认完成' : '我知道了'}
          </button>

          <button
            type="button"
            className="secondary-btn"
            style={{ minHeight: 44 }}
            onClick={onScanNext}
          >
            <RefreshCw size={15} /> 继续扫码验下一张
          </button>
        </div>
      </div>
    </div>
  );
}
