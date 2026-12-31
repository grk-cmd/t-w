import { useMemo } from 'react';
import { pickBackend, useApi } from '@/shared/api';
import { createFirebaseStatusBoardPort } from './firebase';
import type { StatusBoardPort } from './port';
import { createServerStatusBoardPort } from './server';

/** 이 빌드의 판이 만든 «버그 현황판» 포트. */
export function useStatusBoardPort(): StatusBoardPort {
  const api = useApi();
  return useMemo(
    () =>
      pickBackend<StatusBoardPort>({
        firebase: createFirebaseStatusBoardPort,
        api: () => createServerStatusBoardPort(api),
      }),
    [api],
  );
}

export type { StatusBoardPort } from './port';
