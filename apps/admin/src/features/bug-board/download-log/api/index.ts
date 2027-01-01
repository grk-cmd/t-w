import { useMemo } from 'react';
import { pickBackend, useApi } from '@/shared/api';
import { createFirebaseDownloadLogPort } from './firebase';
import type { DownloadLogPort } from './port';
import { createServerDownloadLogPort } from './server';

/** 이 빌드의 판이 만든 «기록 받기» 포트. */
export function useDownloadLogPort(): DownloadLogPort {
  const api = useApi();
  return useMemo(
    () =>
      pickBackend<DownloadLogPort>({
        firebase: createFirebaseDownloadLogPort,
        api: () => createServerDownloadLogPort(api),
      }),
    [api],
  );
}
