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

function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  arm: number,
  color: string
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  // Top-left
  ctx.beginPath();
  ctx.moveTo(x, y + arm);
  ctx.lineTo(x, y);
  ctx.lineTo(x + arm, y);
  // Top-right
  ctx.moveTo(x + size - arm, y);
  ctx.lineTo(x + size, y);
  ctx.lineTo(x + size, y + arm);
  // Bottom-right
  ctx.moveTo(x + size, y + size - arm);
  ctx.lineTo(x + size, y + size);
  ctx.lineTo(x + size - arm, y + size);
  // Bottom-left
  ctx.moveTo(x + arm, y + size);
  ctx.lineTo(x, y + size);
  ctx.lineTo(x, y + size - arm);
  ctx.stroke();
  ctx.restore();
}

export async function renderVoucherPoster(
  voucher: VoucherRecord,
  config: StoreConfig
): Promise<string> {
  const W = 1080;
  const H = 1780;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法初始化画布');

  const SERIF = '"Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", Georgia, serif';
  const SANS = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", sans-serif';

  // 1. Sunlit Xuan-paper outer backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#F4EBDC');
  bgGrad.addColorStop(0.5, '#EDE0CD');
  bgGrad.addColorStop(1, '#E4D3BC');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Soft warm afternoon sunlight shafts across paper
  ctx.save();
  const sunGrad = ctx.createLinearGradient(0, 0, W * 0.78, H * 0.45);
  sunGrad.addColorStop(0, 'rgba(255, 250, 240, 0.55)');
  sunGrad.addColorStop(1, 'rgba(255, 250, 240, 0)');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W * 0.72, 0);
  ctx.lineTo(W * 0.25, H * 0.55);
  ctx.lineTo(0, H * 0.38);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const cardX = 64;
  const cardY = 64;
  const cardW = W - 128; // 952
  const cardH = H - 128; // 1652
  const cardR = 36;
  const heroH = 382;
  const dividerY = 1106;

  // 2. Luxury card drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(54, 34, 15, 0.18)';
  ctx.shadowBlur = 52;
  ctx.shadowOffsetY = 20;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardR);
  ctx.fillStyle = '#FCF8F1';
  ctx.fill();
  ctx.restore();

  // Clip inside card
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardR);
  ctx.clip();

  // Subtle vertical paper gradient inside card
  const cardGrad = ctx.createLinearGradient(cardX, cardY + heroH, cardX, cardY + cardH);
  cardGrad.addColorStop(0, '#FFFDF9');
  cardGrad.addColorStop(1, '#F9F2E7');
  ctx.fillStyle = cardGrad;
  ctx.fillRect(cardX, cardY + heroH, cardW, cardH - heroH);

  // 3. Atmospheric Photography Header (Crop right 62% of Image 2: pure bottles & embroidered towels, zero baked text)
  ctx.save();
  ctx.beginPath();
  ctx.rect(cardX, cardY, cardW, heroH);
  ctx.clip();

  const baseHeaderGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + heroH);
  baseHeaderGrad.addColorStop(0, '#3C2511');
  baseHeaderGrad.addColorStop(1, '#2B190B');
  ctx.fillStyle = baseHeaderGrad;
  ctx.fillRect(cardX, cardY, cardW, heroH);

  try {
    const heroImg = await loadImage('./brand/hero-spa.jpg');
    // Crop right 62% (amber oil bottles + rolled Qingqiu towels + bamboo leaves) into right 64% of header
    const srcX = Math.floor(heroImg.width * 0.37);
    const srcW = heroImg.width - srcX;
    const dstW = Math.floor(cardW * 0.66);
    const dstX = cardX + cardW - dstW;
    ctx.drawImage(heroImg, srcX, 0, srcW, heroImg.height, dstX, cardY, dstW, heroH);
  } catch {
    // keep walnut gradient fallback
  }

  // Seamless warm walnut gradient mask blending left solid ink into right sunlit bottles
  const veilGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
  veilGrad.addColorStop(0, 'rgba(46, 28, 12, 1)');
  veilGrad.addColorStop(0.36, 'rgba(48, 29, 13, 0.98)');
  veilGrad.addColorStop(0.58, 'rgba(54, 34, 16, 0.56)');
  veilGrad.addColorStop(1, 'rgba(58, 37, 18, 0.16)');
  ctx.fillStyle = veilGrad;
  ctx.fillRect(cardX, cardY, cardW, heroH);

  // Subtle bottom fade inside hero
  const bottomFade = ctx.createLinearGradient(0, cardY + heroH - 80, 0, cardY + heroH);
  bottomFade.addColorStop(0, 'rgba(38, 22, 9, 0)');
  bottomFade.addColorStop(1, 'rgba(38, 22, 9, 0.35)');
  ctx.fillStyle = bottomFade;
  ctx.fillRect(cardX, cardY + heroH - 80, cardW, 80);
  ctx.restore();

  // Inner antique-gold hairline border inside header
  ctx.strokeStyle = 'rgba(236, 210, 173, 0.42)';
  ctx.lineWidth = 1.6;
  drawRoundedRect(ctx, cardX + 26, cardY + 26, cardW - 52, heroH - 52, 22);
  ctx.stroke();

  // Brand Seal inside header
  const sealX = cardX + 60;
  const sealY = cardY + 62;
  const sealSize = 96;
  drawRoundedRect(ctx, sealX, sealY, sealSize, sealSize, 22);
  ctx.fillStyle = 'rgba(252, 244, 232, 0.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(236, 210, 173, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  let sealDarkImg: HTMLImageElement | null = null;
  try {
    const sealLight = await loadImage('./brand/qingqiu-seal-light.svg');
    ctx.drawImage(sealLight, sealX + 10, sealY + 10, sealSize - 20, sealSize - 20);
  } catch {
    // ignore if seal missing
  }
  try {
    sealDarkImg = await loadImage('./brand/qingqiu-seal.svg');
  } catch {
    sealDarkImg = null;
  }

  // Serial badge pill (top right)
  const serialText = formatSerial(voucher.index, config.totalQuota || 300);
  ctx.font = `500 24px ${SANS}`;
  const serialW = ctx.measureText(serialText).width + 46;
  const serialX = cardX + cardW - serialW - 54;
  const serialY = cardY + 56;
  drawRoundedRect(ctx, serialX, serialY, serialW, 46, 23);
  ctx.fillStyle = 'rgba(35, 21, 9, 0.46)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(236, 210, 173, 0.52)';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.fillStyle = '#F5DFBD';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(serialText, serialX + serialW / 2, serialY + 24);

  // Brand Typography in header
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#FDF6EB';
  ctx.font = `700 66px ${SERIF}`;
  ctx.fillText(config.storeName || '青丘', sealX + sealSize + 28, sealY + 62);

  ctx.fillStyle = 'rgba(238, 212, 175, 0.90)';
  ctx.font = `500 21px ${SANS}`;
  ctx.fillText('Q I N G   Q I U', sealX + sealSize + 30, sealY + 94);

  ctx.fillStyle = 'rgba(250, 240, 224, 0.90)';
  ctx.font = `500 27px ${SERIF}`;
  ctx.fillText(config.storeSubtitle || '东方养生 · SPA · 采耳', sealX, cardY + 246);

  // Hairline gold accent bar
  ctx.strokeStyle = 'rgba(232, 200, 155, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sealX, cardY + 276);
  ctx.lineTo(sealX + 72, cardY + 276);
  ctx.stroke();

  ctx.fillStyle = 'rgba(246, 232, 210, 0.82)';
  ctx.font = `400 25px ${SERIF}`;
  ctx.fillText('让紧绷，慢慢松开。', sealX, cardY + 324);

  // 4. Subtle inner editorial double border for paper body
  ctx.strokeStyle = 'rgba(168, 123, 75, 0.16)';
  ctx.lineWidth = 1.4;
  drawRoundedRect(ctx, cardX + 24, cardY + heroH + 24, cardW - 48, cardH - heroH - 48, 22);
  ctx.stroke();

  // 5. Service Hero Section
  const secTop = cardY + heroH + 86;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Ornamental header label with hairlines
  const labelText = '专 享 体 验 礼 券';
  ctx.font = `500 25px ${SERIF}`;
  const labelW = ctx.measureText(labelText).width;
  ctx.fillStyle = '#A0784C';
  ctx.fillText(labelText, W / 2, secTop);

  ctx.strokeStyle = 'rgba(168, 123, 75, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(W / 2 - labelW / 2 - 74, secTop);
  ctx.lineTo(W / 2 - labelW / 2 - 22, secTop);
  ctx.moveTo(W / 2 + labelW / 2 + 22, secTop);
  ctx.lineTo(W / 2 + labelW / 2 + 74, secTop);
  ctx.stroke();

  // Service Name in Editorial Songti
  ctx.fillStyle = '#36210E';
  ctx.font = `700 84px ${SERIF}`;
  const serviceName = voucher.serviceName || config.defaultServiceName || '舒缓头疗';
  ctx.fillText(serviceName, W / 2, secTop + 98);

  // Duration gold-bordered pill
  const durationBadge = `时长 ${voucher.duration || config.defaultDuration || '15分钟'}  ·  专享礼遇`;
  ctx.font = `600 28px ${SANS}`;
  const pillW = ctx.measureText(durationBadge).width + 72;
  const pillY = secTop + 164;
  drawRoundedRect(ctx, W / 2 - pillW / 2, pillY, pillW, 56, 28);
  ctx.fillStyle = '#F5EADB';
  ctx.fill();
  ctx.strokeStyle = 'rgba(176, 133, 86, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#7E5428';
  ctx.fillText(durationBadge, W / 2, pillY + 29);

  // 6. Technician Portrait Medallion Card
  const techX = cardX + 64;
  const techY = pillY + 96;
  const techW = cardW - 128;
  const techH = 186;

  drawRoundedRect(ctx, techX, techY, techW, techH, 26);
  const techGrad = ctx.createLinearGradient(techX, techY, techX + techW, techY + techH);
  techGrad.addColorStop(0, '#F7EFE2');
  techGrad.addColorStop(1, '#F1E5D3');
  ctx.fillStyle = techGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(168, 123, 75, 0.24)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Faint watermark seal on the right inside technician card
  if (sealDarkImg) {
    ctx.save();
    ctx.globalAlpha = 0.065;
    ctx.drawImage(sealDarkImg, techX + techW - 156, techY + 20, 146, 146);
    ctx.restore();
  }

  // Real studio portrait circle (framed upward around face)
  const avatarCX = techX + 104;
  const avatarCY = techY + techH / 2;
  const avatarR = 66;

  ctx.save();
  ctx.beginPath();
  ctx.arc(avatarCX, avatarCY, avatarR, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  let avatarLoaded = false;
  if (voucher.technicianAvatar) {
    try {
      const avatarImg = await loadImage(voucher.technicianAvatar);
      // Frame portrait around upper-center (face) nicely
      drawCoverImage(
        ctx,
        avatarImg,
        avatarCX - avatarR,
        avatarCY - avatarR,
        avatarR * 2,
        avatarR * 2,
        0.5,
        0.2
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
    ctx.font = `700 48px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((voucher.technicianName || '技')[0], avatarCX, avatarCY + 2);
  }
  ctx.restore();

  // Double gold + walnut ring around portrait
  ctx.strokeStyle = '#C9A172';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(avatarCX, avatarCY, avatarR + 3, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(70, 46, 22, 0.18)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(avatarCX, avatarCY, avatarR + 9, 0, Math.PI * 2);
  ctx.stroke();

  // Technician text
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#977B5D';
  ctx.font = `500 24px ${SANS}`;
  ctx.fillText('专属服务技师', techX + 204, techY + 60);

  ctx.fillStyle = '#36210E';
  ctx.font = `700 44px ${SERIF}`;
  const tName = voucher.technicianName || '青丘技师';
  ctx.fillText(tName, techX + 204, techY + 122);

  if (voucher.technicianTitle) {
    const nameWidth = ctx.measureText(tName).width;
    ctx.fillStyle = '#8B653B';
    ctx.font = `500 26px ${SERIF}`;
    ctx.fillText(`·  ${voucher.technicianTitle}`, techX + 220 + nameWidth, techY + 124);
  }

  // 7. Validity Period Strip
  const valY = techY + techH + 54;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#6D533B';
  ctx.font = `500 27px ${SANS}`;
  const validityLine = `有效期  ${formatDateDots(voucher.issuedAt)}  至  ${formatDateDots(
    voucher.expiresAt
  )}（${config.defaultValidityDays || 10}日内有效）`;
  ctx.fillText(validityLine, W / 2, valY);

  // 8. Perforated Ticket Divider
  ctx.save();
  ctx.setLineDash([11, 11]);
  ctx.strokeStyle = 'rgba(168, 123, 75, 0.36)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cardX + 42, dividerY);
  ctx.lineTo(cardX + cardW - 42, dividerY);
  ctx.stroke();
  ctx.restore();

  // 9. Luxury QR Code Frame with Level-H Error Correction + Center Qingqiu Emblem
  const qrDataUrl = await QRCode.toDataURL(voucher.code, {
    width: 420,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#3A2310',
      light: '#FFFFFF',
    },
  });
  const qrImg = await loadImage(qrDataUrl);

  const qrDrawSize = 356;
  const framePad = 24;
  const frameSize = qrDrawSize + framePad * 2; // 404
  const frameX = W / 2 - frameSize / 2;
  const frameY = dividerY + 56;

  // Soft elevation shadow behind QR card
  ctx.save();
  ctx.shadowColor = 'rgba(60, 38, 18, 0.10)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  drawRoundedRect(ctx, frameX, frameY, frameSize, frameSize, 26);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(176, 133, 86, 0.32)';
  ctx.lineWidth = 1.6;
  drawRoundedRect(ctx, frameX, frameY, frameSize, frameSize, 26);
  ctx.stroke();

  // Delicate oriental corner brackets outside QR frame
  drawCornerBrackets(ctx, frameX - 12, frameY - 12, frameSize + 24, 30, '#B88D5C');

  // Draw crisp espresso QR code
  ctx.drawImage(qrImg, frameX + framePad, frameY + framePad, qrDrawSize, qrDrawSize);

  // Center miniature Qingqiu seal medallion (safe <=19% of QR area under H-level 30% ECC)
  if (sealDarkImg) {
    const badgeSize = 68;
    const badgeX = W / 2 - badgeSize / 2;
    const badgeY = frameY + frameSize / 2 - badgeSize / 2;
    drawRoundedRect(ctx, badgeX, badgeY, badgeSize, badgeSize, 15);
    ctx.fillStyle = '#FFFDF9';
    ctx.fill();
    ctx.strokeStyle = '#C69D6B';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.drawImage(sealDarkImg, badgeX + 7, badgeY + 7, badgeSize - 14, badgeSize - 14);
  }

  // 10. Subtle, small, low-key identification code (not prominent)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(138, 118, 97, 0.44)';
  ctx.font = '500 18px "SF Mono", Menlo, Monaco, Consolas, monospace';
  ctx.fillText(voucher.code, W / 2, frameY + frameSize + 36);

  // 11. Editorial Footer Notes
  ctx.fillStyle = '#8F7963';
  ctx.font = `400 23px ${SERIF}`;
  ctx.fillText('到店出示此券扫码核销  ·  一券一码核销即失效', W / 2, frameY + frameSize + 84);
  ctx.fillStyle = '#AA9681';
  ctx.font = `400 21px ${SANS}`;
  ctx.fillText('请在有效期内预约体验  ·  逾期自动作废', W / 2, frameY + frameSize + 120);

  ctx.restore(); // end card clip

  // Ticket semicircular side notches matching outer paper
  ctx.fillStyle = '#E8D9C5';
  ctx.beginPath();
  ctx.arc(cardX, dividerY, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cardX + cardW, dividerY, 26, 0, Math.PI * 2);
  ctx.fill();

  return canvas.toDataURL('image/png', 1.0);
}

export async function savePosterImage(
  dataUrl: string,
  filename: string
): Promise<'shared' | 'downloaded'> {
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
      title: '青丘 · 舒缓头疗体验礼券',
    });
    return true;
  } catch {
    return false;
  }
}
