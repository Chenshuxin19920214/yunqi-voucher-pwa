import QRCode from 'qrcode';
import type { StoreConfig, VoucherRecord } from '../types';
import { formatDateDots, formatSerial } from './format';

/**
 * 1024 × 1536 (2:3) Transparent-Background Luxury Voucher Renderer
 * Pixel-aligned to `public/brand/voucher-template.webp` (GPT Song-dynasty Qingqiu template):
 * - Top brand & "舒缓头疗 / 15分钟 · 专享礼遇" ends at y = 569
 * - Dashed ticket notch divider sits at y = 836
 * - Prominent expiry date strip: y = 602..692 (centered)
 * - Compact technician pill: y = 718..796 (centered)
 * - Template 4 tea-gold QR corner brackets: x = 272..751, y = 894..1364, center = (512, 1129)
 * - Oversized QR frame (434×434): x = 295..729, y = 912..1346
 * - Subtle small password: y = 1391 (centered between brackets y=1364 and footer y=1419)
 */
const W = 1024;
const H = 1536;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  alignX = 0.5,
  alignY = 0.5
): void {
  const scale = Math.max(w / img.width, h / img.height);
  const drawW = img.width * scale;
  const drawH = img.height * scale;
  const dx = x + (w - drawW) * alignX;
  const dy = y + (h - drawH) * alignY;
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

export async function renderVoucherPoster(
  voucher: VoucherRecord,
  config: StoreConfig
): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法初始化画布');

  // True transparent outer PNG background
  ctx.clearRect(0, 0, W, H);

  const SERIF = '"Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", Georgia, serif';
  const SANS = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", sans-serif';

  let templateImg: HTMLImageElement | null = null;
  let sealDarkImg: HTMLImageElement | null = null;

  await Promise.all([
    loadImage('./brand/voucher-template.webp')
      .catch(() => loadImage('./brand/voucher-template.png'))
      .then((img) => {
        templateImg = img;
      })
      .catch(() => undefined),
    loadImage('./brand/qingqiu-seal.svg')
      .then((img) => {
        sealDarkImg = img;
      })
      .catch(() => undefined),
  ]);

  if (templateImg) {
    // Draw the GPT Song-dynasty transparent-edge Qingqiu template at 1:1 resolution (1024x1536)
    ctx.drawImage(templateImg, 0, 0, W, H);
  } else {
    // Minimal safety fallback if template fails to load
    drawRoundedRect(ctx, 56, 36, W - 112, H - 72, 40);
    ctx.fillStyle = '#FBF4E8';
    ctx.fill();
  }

  // 1. Subtle refined Serial Number inside upper-right paper margin (no clash with corner filigree)
  const serialText = formatSerial(voucher.index, config.totalQuota || 300);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(142, 110, 74, 0.72)';
  ctx.font = `500 20px ${SANS}`;
  ctx.fillText(serialText, 876, 118);

  // 2. PROMINENT Expiration Date Banner (y = 602..692, crystal clear & high contrast)
  const expW = 680;
  const expH = 90;
  const expX = (W - expW) / 2; // 172
  const expY = 602;

  ctx.save();
  ctx.shadowColor = 'rgba(58, 34, 14, 0.14)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  drawRoundedRect(ctx, expX, expY, expW, expH, 18);
  const expGrad = ctx.createLinearGradient(expX, expY, expX + expW, expY);
  expGrad.addColorStop(0, '#533317');
  expGrad.addColorStop(0.5, '#42260F');
  expGrad.addColorStop(1, '#533317');
  ctx.fillStyle = expGrad;
  ctx.fill();
  ctx.restore();

  // Outer + inner antique-gold hairline border on expiry pill
  ctx.strokeStyle = '#DAB684';
  ctx.lineWidth = 1.8;
  drawRoundedRect(ctx, expX, expY, expW, expH, 18);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(232, 202, 158, 0.35)';
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, expX + 5, expY + 5, expW - 10, expH - 10, 14);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FCE8C8';
  ctx.font = `700 35px ${SANS}`;
  ctx.fillText(`有效期至  ${formatDateDots(voucher.expiresAt)}`, W / 2, expY + 34);

  ctx.fillStyle = 'rgba(250, 231, 200, 0.80)';
  ctx.font = `400 19px ${SANS}`;
  ctx.fillText(
    `发券日 ${formatDateDots(voucher.issuedAt)}  ·  ${config.defaultValidityDays || 10} 日内有效，请提前预约`,
    W / 2,
    expY + 69
  );

  // 3. COMPACT & REFINED Technician Pill (y = 718..796, smaller & balanced)
  const tName = voucher.technicianName || '青丘技师';
  const tTitle = voucher.technicianTitle ? `· ${voucher.technicianTitle}` : '';

  ctx.font = `700 26px ${SERIF}`;
  const nameW = ctx.measureText(tName).width;
  ctx.font = `500 19px ${SERIF}`;
  const titleW = tTitle ? ctx.measureText(tTitle).width + 10 : 0;
  const contentTextW = Math.max(110, nameW + titleW);

  const techH = 78;
  const techW = Math.min(540, Math.max(360, 118 + contentTextW + 34));
  const techX = (W - techW) / 2;
  const techY = 718;

  drawRoundedRect(ctx, techX, techY, techW, techH, 39);
  ctx.fillStyle = 'rgba(244, 232, 213, 0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(176, 133, 86, 0.38)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  const avatarR = 28;
  const avatarCX = techX + 46;
  const avatarCY = techY + techH / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(avatarCX, avatarCY, avatarR, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  let avatarLoaded = false;
  if (voucher.technicianAvatar) {
    try {
      const avatarImg = await loadImage(voucher.technicianAvatar);
      drawCoverImage(
        ctx,
        avatarImg,
        avatarCX - avatarR,
        avatarCY - avatarR,
        avatarR * 2,
        avatarR * 2,
        0.5,
        0.18
      );
      avatarLoaded = true;
    } catch {
      avatarLoaded = false;
    }
  }
  if (!avatarLoaded) {
    ctx.fillStyle = '#5B3E22';
    ctx.fillRect(avatarCX - avatarR, avatarCY - avatarR, avatarR * 2, avatarR * 2);
    ctx.fillStyle = '#F7ECDC';
    ctx.font = `700 24px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tName[0], avatarCX, avatarCY + 1);
  }
  ctx.restore();

  ctx.strokeStyle = '#C49A6A';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(avatarCX, avatarCY, avatarR + 1.5, 0, Math.PI * 2);
  ctx.stroke();

  const textStartX = techX + 90;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#9B7E5E';
  ctx.font = `500 17px ${SANS}`;
  ctx.fillText('专属服务技师', textStartX, techY + 25);

  ctx.fillStyle = '#3B230E';
  ctx.font = `700 26px ${SERIF}`;
  ctx.fillText(tName, textStartX, techY + 54);

  if (tTitle) {
    ctx.fillStyle = '#8B653B';
    ctx.font = `500 19px ${SERIF}`;
    ctx.fillText(tTitle, textStartX + nameW + 10, techY + 55);
  }

  // 4. OVERSIZED Crisp QR Code nested perfectly inside template's 4 tea-gold L-brackets
  // Template brackets bbox: x=272..751 (center 512), y=894..1364 (center 1129)
  const qrDataUrl = await QRCode.toDataURL(voucher.code, {
    width: 480,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#3A220D',
      light: '#FFFFFF',
    },
  });
  const qrImg = await loadImage(qrDataUrl);

  const frameSize = 434;
  const framePad = 16;
  const qrDrawSize = frameSize - framePad * 2; // 402px huge crisp QR!
  const frameX = Math.round(512 - frameSize / 2); // 295
  const frameY = Math.round(1129 - frameSize / 2); // 912

  ctx.save();
  ctx.shadowColor = 'rgba(64, 41, 18, 0.10)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 6;
  drawRoundedRect(ctx, frameX, frameY, frameSize, frameSize, 20);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(182, 140, 92, 0.30)';
  ctx.lineWidth = 1.4;
  drawRoundedRect(ctx, frameX, frameY, frameSize, frameSize, 20);
  ctx.stroke();

  ctx.drawImage(qrImg, frameX + framePad, frameY + framePad, qrDrawSize, qrDrawSize);

  // Miniature Qingqiu seal badge in QR center (15% width, 100% H-ECC safe)
  if (sealDarkImg) {
    const badgeSize = 68;
    const badgeX = Math.round(512 - badgeSize / 2);
    const badgeY = Math.round(1129 - badgeSize / 2);
    drawRoundedRect(ctx, badgeX, badgeY, badgeSize, badgeSize, 14);
    ctx.fillStyle = '#FFFDF9';
    ctx.fill();
    ctx.strokeStyle = '#C69D6B';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.drawImage(sealDarkImg, badgeX + 6, badgeY + 6, badgeSize - 12, badgeSize - 12);
  }

  // 5. Very Subtle, Small, Low-Key Identification Code (midpoint between brackets y=1364 & footer y=1419)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(138, 118, 97, 0.42)';
  ctx.font = '500 16px "SF Mono", Menlo, Monaco, Consolas, monospace';
  ctx.fillText(voucher.code, W / 2, 1391);

  return canvas.toDataURL('image/png', 1.0);
}

interface AndroidNativeBridge {
  saveImageToGallery?: (dataUrl: string, filename: string) => string;
  shareImage?: (dataUrl: string, filename: string) => string;
  saveBackupJson?: (jsonText: string, filename: string) => string;
}

export function getAndroidNative(): AndroidNativeBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { AndroidNative?: AndroidNativeBridge }).AndroidNative;
  return bridge || null;
}

export async function savePosterImage(
  dataUrl: string,
  filename: string
): Promise<{ mode: 'gallery' | 'downloaded'; message: string }> {
  const native = getAndroidNative();
  if (native?.saveImageToGallery) {
    try {
      const raw = native.saveImageToGallery(dataUrl, filename);
      const res = JSON.parse(raw) as { ok: boolean; message?: string };
      if (res.ok) {
        return {
          mode: 'gallery',
          message: res.message || '已保存到手机相册（相册 / 青丘验券）',
        };
      }
      throw new Error(res.message || '保存相册失败');
    } catch (err) {
      throw new Error((err as Error).message || '保存相册失败');
    }
  }

  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return {
    mode: 'downloaded',
    message: '已触发图片保存（iOS 也可长按图片存入相册）',
  };
}

export async function sharePosterImage(dataUrl: string, filename: string): Promise<boolean> {
  const native = getAndroidNative();
  if (native?.shareImage) {
    try {
      const raw = native.shareImage(dataUrl, filename);
      const res = JSON.parse(raw) as { ok: boolean };
      return !!res.ok;
    } catch {
      return false;
    }
  }

  try {
    if (!navigator.share || !navigator.canShare) return false;
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const file = new File([blob], filename, { type: 'image/png' });
    if (!navigator.canShare({ files: [file] })) return false;
    await navigator.share({
      files: [file],
      title: '青丘 · 舒缓头疗体验礼券',
    });
    return true;
  } catch {
    return false;
  }
}
