import { PRESET_CODES_300 } from '../data/codes300';
import type {
  BootstrapResponse,
  IssueResponse,
  StoreConfig,
  Technician,
  VerifyResponse,
  VoucherRecord,
  VoucherStats,
} from '../types';

const STORAGE_KEY = 'qingqiu_spa_voucher_pwa_v2';

interface PersistedState {
  version: number;
  config: StoreConfig;
  technicians: Technician[];
  codes: VoucherRecord[];
}

export const DEFAULT_CONFIG: StoreConfig = {
  storeName: '青丘',
  storeSubtitle: '东方养生 · SPA · 采耳',
  defaultServiceName: '舒缓头疗',
  defaultDuration: '15分钟',
  defaultValidityDays: 10,
  totalQuota: PRESET_CODES_300.length,
};

export const DEFAULT_TECHNICIANS: Technician[] = [
  {
    id: 'tech-01',
    name: '01号技师',
    title: '首席头疗师',
    avatar: './avatars/tech-01.jpg',
    active: true,
  },
  {
    id: 'tech-02',
    name: '02号技师',
    title: '资深SPA师',
    avatar: './avatars/tech-02.jpg',
    active: true,
  },
  {
    id: 'tech-03',
    name: '03号技师',
    title: '高级舒缓师',
    avatar: './avatars/tech-03.jpg',
    active: true,
  },
];

function createFreshState(): PersistedState {
  return {
    version: 2,
    config: { ...DEFAULT_CONFIG },
    technicians: DEFAULT_TECHNICIANS.map((t) => ({ ...t })),
    codes: PRESET_CODES_300.map((code, idx) => ({
      index: idx + 1,
      code,
      status: 'available',
    })),
  };
}

function loadState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = createFreshState();
      saveState(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw) as PersistedState;
    if (
      !parsed ||
      !Array.isArray(parsed.codes) ||
      parsed.codes.length === 0 ||
      !Array.isArray(parsed.technicians) ||
      !parsed.config
    ) {
      const fresh = createFreshState();
      saveState(fresh);
      return fresh;
    }
    return parsed;
  } catch {
    const fresh = createFreshState();
    saveState(fresh);
    return fresh;
  }
}

function saveState(state: PersistedState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    throw new Error('手机本地存储空间不足，请清理旧缓存或压缩技师头像后重试');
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

function normalizeCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.startsWith('HT') && cleaned.length === 10) {
    return `HT-${cleaned.slice(2, 6)}-${cleaned.slice(6, 10)}`;
  }
  return raw.trim().toUpperCase();
}

export function compressAvatarImage(dataUrl: string, size = 360): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      const scale = Math.max(size / img.width, size / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      // Bias slightly upward so portrait faces stay centered
      const offsetY = (size - drawH) * 0.25;
      ctx.drawImage(img, (size - drawW) / 2, offsetY, drawW, drawH);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => reject(new Error('无法读取所选图片，请换一张重试'));
    img.src = dataUrl;
  });
}

export const localEngine = {
  getBootstrap(): BootstrapResponse {
    const state = loadState();
    return {
      config: state.config,
      technicians: state.technicians,
      stats: computeStats(state.codes),
    };
  },

  updateConfig(payload: { storeName: string; storeSubtitle?: string }): {
    ok: boolean;
    config: StoreConfig;
  } {
    const state = loadState();
    state.config = {
      ...state.config,
      storeName: payload.storeName.trim() || state.config.storeName,
      storeSubtitle: payload.storeSubtitle?.trim() || state.config.storeSubtitle,
    };
    saveState(state);
    return { ok: true, config: state.config };
  },

  async addTechnician(payload: {
    name: string;
    title?: string;
    avatarDataUrl?: string;
  }): Promise<{ ok: boolean; technician: Technician; technicians: Technician[]; message?: string }> {
    const name = payload.name.trim();
    if (!name) {
      return {
        ok: false,
        technician: DEFAULT_TECHNICIANS[0],
        technicians: [],
        message: '请输入技师姓名',
      };
    }
    const state = loadState();
    const fallbackIdx = (state.technicians.length % 3) + 1;
    const avatar = payload.avatarDataUrl
      ? await compressAvatarImage(payload.avatarDataUrl)
      : `./avatars/tech-0${fallbackIdx}.jpg`;
    const technician: Technician = {
      id: `tech-${Date.now()}`,
      name,
      title: payload.title?.trim() || '养生技师',
      avatar,
      active: true,
    };
    state.technicians.push(technician);
    saveState(state);
    return { ok: true, technician, technicians: state.technicians };
  },

  async updateTechnician(
    id: string,
    payload: { name?: string; title?: string; avatarDataUrl?: string }
  ): Promise<{ ok: boolean; technician?: Technician; technicians: Technician[]; message?: string }> {
    const state = loadState();
    const idx = state.technicians.findIndex((t) => t.id === id);
    if (idx === -1) {
      return { ok: false, technicians: state.technicians, message: '未找到该技师' };
    }
    const existing = state.technicians[idx];
    const nextAvatar = payload.avatarDataUrl
      ? await compressAvatarImage(payload.avatarDataUrl)
      : existing.avatar;
    const updated: Technician = {
      ...existing,
      name: payload.name?.trim() || existing.name,
      title: payload.title !== undefined ? payload.title.trim() || '养生技师' : existing.title,
      avatar: nextAvatar,
    };
    state.technicians[idx] = updated;
    saveState(state);
    return { ok: true, technician: updated, technicians: state.technicians };
  },

  deleteTechnician(id: string): { ok: boolean; technicians: Technician[]; message?: string } {
    const state = loadState();
    if (state.technicians.length <= 1) {
      return { ok: false, technicians: state.technicians, message: '至少保留一位技师' };
    }
    state.technicians = state.technicians.filter((t) => t.id !== id);
    saveState(state);
    return { ok: true, technicians: state.technicians };
  },

  issueVoucher(technicianId: string): IssueResponse {
    const state = loadState();
    const tech = state.technicians.find((t) => t.id === technicianId);
    if (!tech) {
      return {
        ok: false,
        errorCode: 'TECH_NOT_FOUND',
        message: '请先选择有效的技师',
        stats: computeStats(state.codes),
      };
    }

    const nextIdx = state.codes.findIndex((c) => c.status === 'available');
    if (nextIdx === -1) {
      return {
        ok: false,
        errorCode: 'QUOTA_EXHAUSTED',
        message: `全部 ${state.codes.length} 个密码已发放完毕，发券功能已失效`,
        stats: computeStats(state.codes),
      };
    }

    const now = new Date();
    const expires = new Date(now);
    expires.setDate(expires.getDate() + (state.config.defaultValidityDays || 10));
    expires.setHours(23, 59, 59, 999);

    const updated: VoucherRecord = {
      ...state.codes[nextIdx],
      status: 'issued',
      technicianId: tech.id,
      technicianName: tech.name,
      technicianTitle: tech.title,
      technicianAvatar: tech.avatar,
      serviceName: state.config.defaultServiceName || '舒缓头疗',
      duration: state.config.defaultDuration || '15分钟',
      issuedAt: now.toISOString(),
      expiresAt: expires.toISOString(),
    };

    state.codes[nextIdx] = updated;
    saveState(state);

    return {
      ok: true,
      voucher: updated,
      stats: computeStats(state.codes),
    };
  },

  verifyVoucher(rawCode: string): VerifyResponse {
    const trimmed = rawCode.trim();
    const state = loadState();
    if (!trimmed) {
      return {
        ok: false,
        status: 'NOT_FOUND',
        message: '请输入或扫描券码',
        stats: computeStats(state.codes),
      };
    }

    const normalized = normalizeCode(trimmed);
    const compact = normalized.replace(/[^A-Z0-9]/g, '');

    const idx = state.codes.findIndex(
      (c) =>
        c.code.toUpperCase() === normalized ||
        c.code.toUpperCase().replace(/[^A-Z0-9]/g, '') === compact
    );

    if (idx === -1) {
      return {
        ok: false,
        status: 'NOT_FOUND',
        message: '该券码不在本地密码表中',
        stats: computeStats(state.codes),
      };
    }

    const target = state.codes[idx];

    if (target.status === 'redeemed') {
      return {
        ok: false,
        status: 'ALREADY_REDEEMED',
        message: '该券已核销，不可重复使用',
        voucher: target,
        stats: computeStats(state.codes),
      };
    }

    if (target.status === 'issued' && isVoucherExpired(target)) {
      return {
        ok: false,
        status: 'EXPIRED',
        message: '该券已超过 10 天有效期',
        voucher: target,
        stats: computeStats(state.codes),
      };
    }

    const nowIso = new Date().toISOString();
    const updated: VoucherRecord = {
      ...target,
      serviceName: target.serviceName || state.config.defaultServiceName || '舒缓头疗',
      duration: target.duration || state.config.defaultDuration || '15分钟',
      technicianName: target.technicianName || '青丘门店',
      status: 'redeemed',
      redeemedAt: nowIso,
    };
    state.codes[idx] = updated;
    saveState(state);

    return {
      ok: true,
      status: 'SUCCESS',
      message: '验券成功',
      voucher: updated,
      stats: computeStats(state.codes),
    };
  },

  listVouchers(filter: string, q?: string): { vouchers: VoucherRecord[]; stats: VoucherStats } {
    const state = loadState();
    const allCodes = state.codes;
    const now = Date.now();
    const query = (q || '').trim().toUpperCase();

    let list = allCodes;
    if (filter === 'used') {
      list = allCodes
        .filter((c) => c.status !== 'available')
        .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''));
    } else if (filter === 'active') {
      list = allCodes
        .filter((c) => c.status === 'issued' && !isVoucherExpired(c, now))
        .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''));
    } else if (filter === 'redeemed') {
      list = allCodes
        .filter((c) => c.status === 'redeemed')
        .sort((a, b) => (b.redeemedAt || '').localeCompare(a.redeemedAt || ''));
    } else if (filter === 'expired') {
      list = allCodes
        .filter((c) => c.status === 'issued' && isVoucherExpired(c, now))
        .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''));
    } else if (filter === 'available') {
      list = allCodes.filter((c) => c.status === 'available');
    }

    if (query) {
      const compactQ = query.replace(/[^A-Z0-9]/g, '');
      list = list.filter(
        (c) =>
          c.code.toUpperCase().includes(query) ||
          c.code.toUpperCase().replace(/[^A-Z0-9]/g, '').includes(compactQ) ||
          (c.technicianName && c.technicianName.toUpperCase().includes(query)) ||
          String(c.index).padStart(3, '0').includes(query)
      );
    }

    return {
      vouchers: list,
      stats: computeStats(allCodes),
    };
  },

  exportBackupJson(): string {
    const state = loadState();
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        version: state.version,
        config: state.config,
        technicians: state.technicians,
        stats: computeStats(state.codes),
        codes: state.codes,
      },
      null,
      2
    );
  },

  importBackupJson(rawJson: string): BootstrapResponse {
    let parsed: {
      config?: StoreConfig;
      technicians?: Technician[];
      codes?: VoucherRecord[];
    };
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      throw new Error('备份文件格式错误，请选择正确的 JSON 备份文件');
    }

    if (
      !parsed.config ||
      !Array.isArray(parsed.technicians) ||
      parsed.technicians.length === 0 ||
      !Array.isArray(parsed.codes) ||
      parsed.codes.length === 0
    ) {
      throw new Error('备份文件内容不完整，无法恢复');
    }

    const nextState: PersistedState = {
      version: 2,
      config: { ...DEFAULT_CONFIG, ...parsed.config },
      technicians: parsed.technicians,
      codes: parsed.codes,
    };
    saveState(nextState);
    return {
      config: nextState.config,
      technicians: nextState.technicians,
      stats: computeStats(nextState.codes),
    };
  },
};
