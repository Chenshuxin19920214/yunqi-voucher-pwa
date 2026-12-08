import { Capacitor, registerPlugin } from '@capacitor/core';

export interface QingqiuNativePlugin {
  scanQrCode(): Promise<{ ok: boolean; code?: string; cancelled?: boolean }>;
  saveImageToGallery(options: {
    dataUrl: string;
    filename: string;
  }): Promise<{ ok: boolean; message?: string }>;
  shareImage(options: {
    dataUrl: string;
    filename: string;
  }): Promise<{ ok: boolean; message?: string }>;
  saveBackupJson(options: {
    jsonText: string;
    filename: string;
  }): Promise<{ ok: boolean; message?: string }>;
}

export const QingqiuNative = registerPlugin<QingqiuNativePlugin>('QingqiuNative');

export function isNativeAndroidApp(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}
