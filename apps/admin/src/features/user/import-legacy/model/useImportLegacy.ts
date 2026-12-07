import { useMemo } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useApi } from '@/shared/api';
import { createServerImportLegacyPort } from '../api/server';

/**
 * 미리 보기는 누를 때만 묻는다(mutation) — 받아 둔 답으로 옮기기를 열지 않게 캐시에 두지 않는다.
 * `onImported` 는 요청에 건다 — 부른 화면이 사라져도 옮긴 뒤 할 일(목록 다시 읽기 · 상세 열기)이 돈다.
 */
export function useImportLegacy(onImported: (userCode: string) => void) {
  const api = useApi();
  const port = useMemo(() => createServerImportLegacyPort(api), [api]);
  const preview = useMutation({ mutationFn: (code: string) => port.preview(code) });
  const run = useMutation({
    mutationFn: ({ code, memo }: { code: string; memo: string }) => port.run(code, memo),
    onSuccess: (r) => onImported(r.userCode),
  });
  return { preview, run };
}

export type ImportLegacyCalls = ReturnType<typeof useImportLegacy>;
