import { useEffect, useState } from 'react';
import { Download, Share2, X, Loader2, Check } from 'lucide-react';
import type { StoreConfig, VoucherRecord } from '../types';
import {
  getAndroidNative,
  renderVoucherPoster,
  savePosterImage,
  sharePosterImage,
} from '../utils/voucherCanvas';

interface VoucherModalProps {
  voucher: VoucherRecord | null;
  config: StoreConfig;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function VoucherModal({ voucher, config, onClose, onToast }: VoucherModalProps) {
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => {
    const hasNativeShare = !!getAndroidNative()?.shareImage;
    setCanNativeShare(
      hasNativeShare || (typeof navigator !== 'undefined' && typeof navigator.share === 'function')
    );
  }, []);

  useEffect(() => {
    if (!voucher) {
      setPosterUrl(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setSaved(false);
    renderVoucherPoster(voucher, config)
      .then((url) => {
        if (!cancelled) setPosterUrl(url);
      })
      .catch(() => {
        if (!cancelled) onToast('券图生成失败，请重试');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [voucher, config, onToast]);

  if (!voucher) return null;

  const serial = String(voucher.index).padStart(3, '0');
  const filename = `青丘_舒缓头疗礼券_No${serial}_${voucher.technicianName || '技师'}.png`;

  const handleSave = async () => {
    if (!posterUrl) return;
    try {
      const res = await savePosterImage(posterUrl, filename);
      setSaved(true);
      onToast(res.message);
    } catch (err) {
      onToast((err as Error).message || '保存失败，请重试');
    }
  };

  const handleShare = async () => {
    if (!posterUrl) return;
    const shared = await sharePosterImage(posterUrl, filename);
    if (!shared) {
      await handleSave();
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>青丘体验礼券 · No.{serial}</h3>
          <button className="close-btn" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <div className="poster-preview-wrap">
          {loading || !posterUrl ? (
            <div style={{ padding: '72px 0', color: '#627068' }}>
              <Loader2 size={28} className="spin" />
              <div style={{ marginTop: 10, fontSize: 13 }}>正在生成高清电子券图片...</div>
            </div>
          ) : (
            <>
              <img src={posterUrl} alt="舒缓头疗体验券" className="poster-img" />
              <p className="poster-tip">手机端可直接长按上方图片保存相册，或点击下方按钮下载</p>
            </>
          )}
        </div>

        <div className={canNativeShare ? 'modal-actions' : ''}>
          <button
            className="primary-btn"
            style={{ minHeight: 48, fontSize: 15 }}
            disabled={!posterUrl}
            onClick={handleSave}
          >
            {saved ? <Check size={18} /> : <Download size={18} />}
            {saved ? '已保存图片' : '保存图片'}
          </button>

          {canNativeShare && (
            <button
              className="secondary-btn"
              style={{ minHeight: 48 }}
              disabled={!posterUrl}
              onClick={handleShare}
            >
              <Share2 size={17} />
              转发 / 分享
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
