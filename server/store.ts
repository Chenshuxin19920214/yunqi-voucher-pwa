import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  StoreConfig,
  Technician,
  VoucherRecord,
  VoucherStats,
} from '../src/types/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DATA_DIR = path.join(__dirname, 'data');
export const AVATARS_DIR = path.join(__dirname, 'public', 'avatars');
export const CODES_FILE = path.join(DATA_DIR, 'codes.json');
export const TECHS_FILE = path.join(DATA_DIR, 'technicians.json');
export const CONFIG_FILE = path.join(DATA_DIR, 'config.json');

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const DEFAULT_CONFIG: StoreConfig = {
  storeName: '云栖 · 东方头疗馆',
  storeSubtitle: '专属体验礼券',
  defaultServiceName: '舒缓头疗',
  defaultDuration: '15分钟',
  defaultValidityDays: 10,
  totalQuota: 300,
};

export const DEFAULT_TECHNICIANS: Technician[] = [
  {
    id: 'tech-1',
    name: '林晚晴',
    title: '首席头疗师',
    avatar: '/avatars/tech-1.svg',
    active: true,
  },
  {
    id: 'tech-2',
    name: '苏明月',
    title: '资深芳疗师',
    avatar: '/avatars/tech-2.svg',
    active: true,
  },
  {
    id: 'tech-3',
    name: '陈知微',
    title: '高级经络师',
    avatar: '/avatars/tech-3.svg',
    active: true,
  },
  {
    id: 'tech-4',
    name: '周予安',
    title: '舒缓理疗师',
    avatar: '/avatars/tech-4.svg',
    active: true,
  },
];

function randomSegment(length: number): string {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}

export function generateUniqueCodes(count = 300): VoucherRecord[] {
  const seen = new Set<string>();
  const records: VoucherRecord[] = [];
  while (records.length < count) {
    const code = `HT-${randomSegment(4)}-${randomSegment(4)}`;
    if (!seen.has(code)) {
      seen.add(code);
      records.push({
        index: records.length + 1,
        code,
        status: 'available',
      });
    }
  }
  return records;
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

function readJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
}

export function ensureDataInitialized(forceReset = false): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(AVATARS_DIR, { recursive: true });

  if (forceReset || !fs.existsSync(CONFIG_FILE)) {
    writeJsonAtomic(CONFIG_FILE, DEFAULT_CONFIG);
  }
  if (forceReset || !fs.existsSync(TECHS_FILE)) {
    writeJsonAtomic(TECHS_FILE, DEFAULT_TECHNICIANS);
  }
  if (forceReset || !fs.existsSync(CODES_FILE)) {
    const config = readJson<StoreConfig>(CONFIG_FILE);
    const codes = generateUniqueCodes(config.totalQuota || 300);
    writeJsonAtomic(CODES_FILE, codes);
  }
}

export function isVoucherExpired(voucher: VoucherRecord, now = Date.now()): boolean {
  if (voucher.status !== 'issued' || !voucher.expiresAt) return false;
  return now > new Date(voucher.expiresAt).getTime();
}

export function computeStats(codes: VoucherRecord[]): VoucherStats {
  const now = Date.now();
  let available = 0;
  let issued = 0;
  let activeIssued = 0;
  let expired = 0;
  let redeemed = 0;

  for (const c of codes) {
    if (c.status === 'available') {
      available++;
    } else if (c.status === 'redeemed') {
      redeemed++;
    } else if (c.status === 'issued') {
      issued++;
      if (isVoucherExpired(c, now)) {
        expired++;
      } else {
        activeIssued++;
      }
    }
  }

  return {
    total: codes.length,
    available,
    issued,
    activeIssued,
    expired,
    redeemed,
    exhausted: available === 0,
  };
}

export function normalizeCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.startsWith('HT') && cleaned.length === 10) {
    return `HT-${cleaned.slice(2, 6)}-${cleaned.slice(6, 10)}`;
  }
  return raw.trim().toUpperCase();
}

class LocalStore {
  private writeQueue: Promise<unknown> = Promise.resolve();

  constructor() {
    ensureDataInitialized(false);
  }

  private enqueue<T>(fn: () => T): Promise<T> {
    const next = this.writeQueue.then(() => fn());
    this.writeQueue = next.catch(() => undefined);
    return next;
  }

  getConfig(): StoreConfig {
    return readJson<StoreConfig>(CONFIG_FILE);
  }

  updateConfig(partial: Partial<StoreConfig>): Promise<StoreConfig> {
    return this.enqueue(() => {
      const current = this.getConfig();
      const updated: StoreConfig = {
        ...current,
        storeName: partial.storeName?.trim() || current.storeName,
        storeSubtitle: partial.storeSubtitle?.trim() || current.storeSubtitle,
      };
      writeJsonAtomic(CONFIG_FILE, updated);
      return updated;
    });
  }

  getTechnicians(): Technician[] {
    return readJson<Technician[]>(TECHS_FILE);
  }

  saveAvatarDataUrl(dataUrl: string): string {
    const match = /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,(.+)$/i.exec(dataUrl);
    if (!match) {
      throw new Error('不支持的图片格式，请上传 PNG / JPG / WebP 图片');
    }
    const extRaw = match[1].toLowerCase();
    const ext = extRaw === 'jpeg' ? 'jpg' : extRaw === 'svg+xml' ? 'svg' : extRaw;
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 5 * 1024 * 1024) {
      throw new Error('头像图片过大，请控制在 5MB 以内');
    }
    const filename = `tech-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.${ext}`;
    fs.mkdirSync(AVATARS_DIR, { recursive: true });
    fs.writeFileSync(path.join(AVATARS_DIR, filename), buffer);
    return `/avatars/${filename}`;
  }

  addTechnician(input: { name: string; title?: string; avatarDataUrl?: string }): Promise<Technician> {
    return this.enqueue(() => {
      const techs = this.getTechnicians();
      const id = `tech-${Date.now()}`;
      const avatar = input.avatarDataUrl
        ? this.saveAvatarDataUrl(input.avatarDataUrl)
        : `/avatars/tech-${(techs.length % 4) + 1}.svg`;
      const tech: Technician = {
        id,
        name: input.name.trim(),
        title: input.title?.trim() || '头疗技师',
        avatar,
        active: true,
      };
      techs.push(tech);
      writeJsonAtomic(TECHS_FILE, techs);
      return tech;
    });
  }

  updateTechnician(
    id: string,
    input: { name?: string; title?: string; avatarDataUrl?: string }
  ): Promise<Technician | null> {
    return this.enqueue(() => {
      const techs = this.getTechnicians();
      const idx = techs.findIndex((t) => t.id === id);
      if (idx === -1) return null;
      const existing = techs[idx];
      const updated: Technician = {
        ...existing,
        name: input.name?.trim() || existing.name,
        title: input.title !== undefined ? input.title.trim() || '头疗技师' : existing.title,
        avatar: input.avatarDataUrl
          ? this.saveAvatarDataUrl(input.avatarDataUrl)
          : existing.avatar,
      };
      techs[idx] = updated;
      writeJsonAtomic(TECHS_FILE, techs);
      return updated;
    });
  }

  deleteTechnician(id: string): Promise<boolean> {
    return this.enqueue(() => {
      const techs = this.getTechnicians();
      if (techs.length <= 1) {
        throw new Error('至少保留一位技师');
      }
      const filtered = techs.filter((t) => t.id !== id);
      if (filtered.length === techs.length) return false;
      writeJsonAtomic(TECHS_FILE, filtered);
      return true;
    });
  }

  getCodes(): VoucherRecord[] {
    return readJson<VoucherRecord[]>(CODES_FILE);
  }

  getStats(): VoucherStats {
    return computeStats(this.getCodes());
  }

  issueVoucher(technicianId: string): Promise<{
    ok: boolean;
    errorCode?: string;
    message?: string;
    voucher?: VoucherRecord;
    stats: VoucherStats;
  }> {
    return this.enqueue(() => {
      const config = this.getConfig();
      const techs = this.getTechnicians();
      const tech = techs.find((t) => t.id === technicianId);
      const codes = this.getCodes();

      if (!tech) {
        return {
          ok: false,
          errorCode: 'TECH_NOT_FOUND',
          message: '请先选择有效的技师',
          stats: computeStats(codes),
        };
      }

      const nextIndex = codes.findIndex((c) => c.status === 'available');
      if (nextIndex === -1) {
        return {
          ok: false,
          errorCode: 'QUOTA_EXHAUSTED',
          message: `全部 ${codes.length} 个密码已发放完毕，发券功能已失效`,
          stats: computeStats(codes),
        };
      }

      const now = new Date();
      const expires = new Date(now);
      expires.setDate(expires.getDate() + (config.defaultValidityDays || 10));
      expires.setHours(23, 59, 59, 999);

      const updated: VoucherRecord = {
        ...codes[nextIndex],
        status: 'issued',
        technicianId: tech.id,
        technicianName: tech.name,
        technicianTitle: tech.title,
        technicianAvatar: tech.avatar,
        serviceName: config.defaultServiceName || '舒缓头疗',
        duration: config.defaultDuration || '15分钟',
        issuedAt: now.toISOString(),
        expiresAt: expires.toISOString(),
      };

      codes[nextIndex] = updated;
      writeJsonAtomic(CODES_FILE, codes);

      return {
        ok: true,
        voucher: updated,
        stats: computeStats(codes),
      };
    });
  }

  verifyAndRedeem(rawCode: string): Promise<{
    ok: boolean;
    status: 'SUCCESS' | 'NOT_FOUND' | 'NOT_ISSUED' | 'ALREADY_REDEEMED' | 'EXPIRED';
    message: string;
    voucher?: VoucherRecord;
    stats: VoucherStats;
  }> {
    return this.enqueue(() => {
      const normalized = normalizeCode(rawCode);
      const compactInput = normalized.replace(/[^A-Z0-9]/g, '');
      const codes = this.getCodes();
      const idx = codes.findIndex(
        (c) =>
          c.code.toUpperCase() === normalized ||
          c.code.toUpperCase().replace(/[^A-Z0-9]/g, '') === compactInput
      );

      if (idx === -1) {
        return {
          ok: false,
          status: 'NOT_FOUND',
          message: '验券失败：该券码不在本地密码表中',
          stats: computeStats(codes),
        };
      }

      const target = codes[idx];

      if (target.status === 'available') {
        return {
          ok: false,
          status: 'NOT_ISSUED',
          message: '验券失败：该券码尚未发放，无法核销',
          voucher: target,
          stats: computeStats(codes),
        };
      }

      if (target.status === 'redeemed') {
        return {
          ok: false,
          status: 'ALREADY_REDEEMED',
          message: '验券失败：该券已核销，不可重复使用',
          voucher: target,
          stats: computeStats(codes),
        };
      }

      if (isVoucherExpired(target)) {
        return {
          ok: false,
          status: 'EXPIRED',
          message: '验券失败：该券已超过 10 天有效期',
          voucher: target,
          stats: computeStats(codes),
        };
      }

      const updated: VoucherRecord = {
        ...target,
        status: 'redeemed',
        redeemedAt: new Date().toISOString(),
      };
      codes[idx] = updated;
      writeJsonAtomic(CODES_FILE, codes);

      return {
        ok: true,
        status: 'SUCCESS',
        message: '验券成功！已标记核销',
        voucher: updated,
        stats: computeStats(codes),
      };
    });
  }
}

export const store = new LocalStore();
