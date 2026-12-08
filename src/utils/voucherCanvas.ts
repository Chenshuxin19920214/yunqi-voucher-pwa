import QRCode from 'qrcode';
import type { StoreConfig, VoucherRecord } from '../types';
import { formatDateDots, formatSerial } from './format';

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

export async function renderVoucherPoster(
  voucher: VoucherRecord,
  config: StoreConfig
): Promise<string> {
  const W = 900;
  const H = 1480;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法初始化画布');

  // Outer backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#EFE9DD');
  bgGrad.addColorStop(1, '#E2D8C7');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative circles in backdrop
  ctx.fillStyle = 'rgba(43, 74, 62, 0.05)';
  ctx.beginPath();
  ctx.arc(820, 120, 180, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(80, 1380, 210, 0, Math.PI * 2);
  ctx.fill();

  const cardX = 54;
  const cardY = 54;
  const cardW = W - 108;
  const cardH = H - 108;
  const cardR = 36;
  const headerH = 264;
  const dividerY = 856;

  // Card drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(34, 46, 39, 0.16)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 18;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardR);
  ctx.fillStyle = '#FFFDF8';
  ctx.fill();
  ctx.restore();

  // Clip inside card
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardR);
  ctx.clip();

  // Top hero header
  const headGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + headerH);
  headGrad.addColorStop(0, '#2B4A3E');
  headGrad.addColorStop(1, '#1E362C');
  ctx.fillStyle = headGrad;
  ctx.fillRect(cardX, cardY, cardW, headerH);

  // Decorative rings in header
  ctx.strokeStyle = 'rgba(223, 196, 150, 0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cardX + cardW - 60, cardY + 46, 130, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cardX + 40, cardY + headerH, 90, 0, Math.PI * 2);
  ctx.stroke();

  // Gold hairline inner frame in header
  ctx.strokeStyle = 'rgba(223, 196, 150, 0.45)';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, cardX + 24, cardY + 24, cardW - 48, headerH - 48, 22);
  ctx.stroke();

  // Serial badge pill
  const serialText = formatSerial(voucher.index, config.totalQuota || 300);
  ctx.font = '600 24px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  const serialW = ctx.measureText(serialText).width + 44;
  drawRoundedRect(ctx, cardX + cardW - serialW - 48, cardY + 46, serialW, 44, 22);
  ctx.fillStyle = 'rgba(223, 196, 150, 0.18)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(223, 196, 150, 0.5)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#F0DEC0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(serialText, cardX + cardW - serialW / 2 - 48, cardY + 69);

  // Store name & subtitle
  ctx.textAlign = 'left';
  ctx.fillStyle = '#DFC496';
  ctx.font = '500 26px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(config.storeSubtitle || '专属体验礼券', cardX + 54, cardY + 70);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 50px -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.fillText(config.storeName || '云栖 · 东方头疗馆', cardX + 54, cardY + 148);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = '400 24px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('东方草本 · 静心舒压体验凭证', cardX + 54, cardY + 204);

  // Service Hero Section
  const serviceTop = cardY + headerH + 46;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8C7A63';
  ctx.font = '500 24px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('—  专享体验项目  —', W / 2, serviceTop);

  ctx.fillStyle = '#1F2F28';
  ctx.font = '700 66px -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.fillText(voucher.serviceName || config.defaultServiceName || '舒缓头疗', W / 2, serviceTop + 76);

  // Duration pill
  const durationText = `时长 ${voucher.duration || config.defaultDuration || '15分钟'}  ·  免费体验`;
  ctx.font = '600 27px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  const durW = ctx.measureText(durationText).width + 64;
  drawRoundedRect(ctx, W / 2 - durW / 2, serviceTop + 122, durW, 54, 27);
  ctx.fillStyle = '#F5ECE0';
  ctx.fill();
  ctx.strokeStyle = '#DFC496';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#8B6532';
  ctx.fillText(durationText, W / 2, serviceTop + 150);

  // Technician Card inside poster
  const techCardX = cardX + 48;
  const techCardY = serviceTop + 210;
  const techCardW = cardW - 96;
  const techCardH = 152;

  drawRoundedRect(ctx, techCardX, techCardY, techCardW, techCardH, 24);
  ctx.fillStyle = '#F7F4ED';
  ctx.fill();
  ctx.strokeStyle = 'rgba(43, 74, 62, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Avatar circle
  const avatarCX = techCardX + 86;
  const avatarCY = techCardY + techCardH / 2;
  const avatarR = 52;

  ctx.save();
  ctx.beginPath();
  ctx.arc(avatarCX, avatarCY, avatarR, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  let avatarLoaded = false;
  if (voucher.technicianAvatar) {
    try {
      const avatarImg = await loadImage(voucher.technicianAvatar);
      const scale = Math.max((avatarR * 2) / avatarImg.width, (avatarR * 2) / avatarImg.height);
      const drawW = avatarImg.width * scale;
      const drawH = avatarImg.height * scale;
      ctx.drawImage(avatarImg, avatarCX - drawW / 2, avatarCY - drawH / 2, drawW, drawH);
      avatarLoaded = true;
    } catch {
      avatarLoaded = false;
    }
  }
  if (!avatarLoaded) {
    ctx.fillStyle = '#2B4A3E';
    ctx.fillRect(avatarCX - avatarR, avatarCY - avatarR, avatarR * 2, avatarR * 2);
    ctx.fillStyle = '#F5EDE2';
    ctx.font = '700 42px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((voucher.technicianName || '技')[0], avatarCX, avatarCY + 2);
  }
  ctx.restore();

  // Avatar gold ring
  ctx.strokeStyle = '#D1B17B';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(avatarCX, avatarCY, avatarR + 2, 0, Math.PI * 2);
  ctx.stroke();

  // Technician text details
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#7C857F';
  ctx.font = '500 23px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('发券 / 指定技师', techCardX + 162, techCardY + 48);

  ctx.fillStyle = '#1E2E27';
  ctx.font = '700 36px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(voucher.technicianName || '店内技师', techCardX + 162, techCardY + 100);

  if (voucher.technicianTitle) {
    const nameW = ctx.measureText(voucher.technicianName || '店内技师').width;
    ctx.fillStyle = '#2B4A3E';
    ctx.font = '500 24px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(`·  ${voucher.technicianTitle}`, techCardX + 178 + nameW, techCardY + 102);
  }

  // Validity bar
  const valY = techCardY + techCardH + 46;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#53625A';
  ctx.font = '500 26px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  const dateRange = `有效期：${formatDateDots(voucher.issuedAt)} 至 ${formatDateDots(voucher.expiresAt)}（${config.defaultValidityDays || 10}天内有效）`;
  ctx.fillText(dateRange, W / 2, valY);

  // Dashed ticket divider
  ctx.save();
  ctx.setLineDash([12, 10]);
  ctx.strokeStyle = '#D7CFC2';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cardX + 34, dividerY);
  ctx.lineTo(cardX + cardW - 34, dividerY);
  ctx.stroke();
  ctx.restore();

  // QR Code block
  const qrDataUrl = await QRCode.toDataURL(voucher.code, {
    width: 360,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#1D332A',
      light: '#FFFFFF',
    },
  });
  const qrImg = await loadImage(qrDataUrl);
  const qrBoxSize = 336;
  const qrX = W / 2 - qrBoxSize / 2;
  const qrY = dividerY + 52;

  drawRoundedRect(ctx, qrX - 18, qrY - 18, qrBoxSize + 36, qrBoxSize + 36, 26);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#E3D9C8';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.drawImage(qrImg, qrX, qrY, qrBoxSize, qrBoxSize);

  // Readable code beneath QR
  ctx.textAlign = 'center';
  ctx.fillStyle = '#1E332A';
  ctx.font = '700 38px "SF Mono", Menlo, Monaco, Consolas, monospace';
  ctx.fillText(voucher.code, W / 2, qrY + qrBoxSize + 62);

  // Usage rules footer
  ctx.fillStyle = '#878E89';
  ctx.font = '400 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('到店出示此券扫码核销  ·  一券一码核销即失效', W / 2, qrY + qrBoxSize + 114);
  ctx.fillText('请在有效期内预约体验  ·  逾期自动作废', W / 2, qrY + qrBoxSize + 148);

  ctx.restore(); // End card clip

  // Ticket side notches (drawn over card edge matching outer backdrop)
  ctx.fillStyle = '#E8DFD0';
  ctx.beginPath();
  ctx.arc(cardX, dividerY, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cardX + cardW, dividerY, 24, 0, Math.PI * 2);
  ctx.fill();

  return canvas.toDataURL('image/png', 1.0);
}

export async function savePosterImage(
  dataUrl: string,
  filename: string
): Promise<'shared' | 'downloaded'> {
  // Try native download first (works cleanly on desktop & most mobile browsers)
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return 'downloaded';
}

export async function sharePosterImage(dataUrl: string, filename: string): Promise<boolean> {
  try {
    if (!navigator.share || !navigator.canShare) return false;
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const file = new File([blob], filename, { type: 'image/png' });
    if (!navigator.canShare({ files: [file] })) return false;
    await navigator.share({
      files: [file],
      title: '舒缓头疗体验券',
    });
    return true;
  } catch {
    return false;
  }
}
