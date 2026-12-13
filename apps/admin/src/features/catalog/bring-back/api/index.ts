import { useMemo } from 'react';
import { pickBackend, useApi } from '@/shared/api';
import type { BringBackPort } from './port';
import { createServerBringBackPort } from './server';

/** API 판에만 있다 — Firebase 판은 진열 상태가 없어 null(단추를 그리지 않는다). */
export function useBringBackPort(): BringBackPort | null {
  const api = useApi();
  return useMemo(
    () =>
      pickBackend<BringBackPort | null>({
        firebase: () => null,
        api: () => createServerBringBackPort(api),
      }),
    [api],
  );
}

export type { BringBackAction, BringBackPort, BringBackResult } from './port';
