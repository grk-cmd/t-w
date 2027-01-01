// Firebase 판 — 기록 칸이 없어 받을 것도 없다(화면에 줄이 그려지지 않는다).
import { PortError } from '@/shared/api';
import type { DownloadLogPort } from './port';

export function createFirebaseDownloadLogPort(): DownloadLogPort {
  return {
    download: async () => {
      throw new PortError('invalid', 'Firebase 판에는 진단 기록이 없어요');
    },
  };
}
