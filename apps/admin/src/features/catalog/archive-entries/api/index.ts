import { useMemo } from 'react';
import { pickBackend, useApi } from '@/shared/api';
import type { ArchivePort } from './port';
import { createServerArchivePort } from './server';

/** API 판에만 있다 — Firebase 판은 진열 상태가 없어 null(단추를 그리지 않는다). */
export function useArchivePort(): ArchivePort | null {
  const api = useApi();
  return useMemo(
    () =>
      pickBackend<ArchivePort | null>({
        firebase: () => null,
        api: () => createServerArchivePort(api),
      }),
    [api],
  );
}

export type { ArchiveAction, ArchivePort, ArchiveResult } from './port';
