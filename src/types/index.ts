export interface StoreConfig {
  storeName: string;
  storeSubtitle: string;
  defaultServiceName: string;
  defaultDuration: string;
  defaultValidityDays: number;
  totalQuota: number;
}

export interface Technician {
  id: string;
  name: string;
  title: string;
  avatar: string;
  active: boolean;
}

export type VoucherStatus = 'available' | 'issued' | 'redeemed';

export interface VoucherRecord {
  index: number;
  code: string;
  status: VoucherStatus;
  technicianId?: string;
  technicianName?: string;
  technicianTitle?: string;
  technicianAvatar?: string;
  serviceName?: string;
  duration?: string;
  issuedAt?: string;
  expiresAt?: string;
  redeemedAt?: string;
}

export interface VoucherStats {
  total: number;
  available: number;
  issued: number;
  activeIssued: number;
  expired: number;
  redeemed: number;
  exhausted: boolean;
}

export interface BootstrapResponse {
  config: StoreConfig;
  technicians: Technician[];
  stats: VoucherStats;
}

export type VerifyStatus =
  | 'SUCCESS'
  | 'NOT_FOUND'
  | 'NOT_ISSUED'
  | 'ALREADY_REDEEMED'
  | 'EXPIRED';

export interface VerifyResponse {
  ok: boolean;
  status: VerifyStatus;
  message: string;
  voucher?: VoucherRecord;
  stats?: VoucherStats;
}

export interface IssueResponse {
  ok: boolean;
  errorCode?: string;
  message?: string;
  voucher?: VoucherRecord;
  stats?: VoucherStats;
}
