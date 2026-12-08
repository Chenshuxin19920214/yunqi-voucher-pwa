import { localEngine } from '../store/localEngine';
import type {
  BootstrapResponse,
  IssueResponse,
  StoreConfig,
  Technician,
  VerifyResponse,
  VoucherRecord,
  VoucherStats,
} from '../types';

export const api = {
  getBootstrap: async (): Promise<BootstrapResponse> => localEngine.getBootstrap(),

  updateConfig: async (payload: {
    storeName: string;
    storeSubtitle?: string;
  }): Promise<{ ok: boolean; config: StoreConfig; message?: string }> =>
    localEngine.updateConfig(payload),

  addTechnician: async (payload: {
    name: string;
    title?: string;
    avatarDataUrl?: string;
  }): Promise<{ ok: boolean; technician: Technician; technicians: Technician[]; message?: string }> =>
    localEngine.addTechnician(payload),

  updateTechnician: async (
    id: string,
    payload: { name?: string; title?: string; avatarDataUrl?: string }
  ): Promise<{ ok: boolean; technician?: Technician; technicians: Technician[]; message?: string }> =>
    localEngine.updateTechnician(id, payload),

  deleteTechnician: async (
    id: string
  ): Promise<{ ok: boolean; technicians: Technician[]; message?: string }> =>
    localEngine.deleteTechnician(id),

  issueVoucher: async (technicianId: string): Promise<IssueResponse> =>
    localEngine.issueVoucher(technicianId),

  verifyVoucher: async (code: string): Promise<VerifyResponse> =>
    localEngine.verifyVoucher(code),

  listVouchers: async (
    filter: string,
    q?: string
  ): Promise<{ vouchers: VoucherRecord[]; stats: VoucherStats }> =>
    localEngine.listVouchers(filter, q),

  exportBackupJson: (): string => localEngine.exportBackupJson(),

  importBackupJson: async (rawJson: string): Promise<BootstrapResponse> =>
    localEngine.importBackupJson(rawJson),
};
