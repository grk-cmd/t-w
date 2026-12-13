import { useMutation } from '@tanstack/react-query';
import { useApplyEdits, type CatalogEntry } from '@/entities/catalog';
import { useBringBackPort, type BringBackAction } from '../api';

export function useBringBack() {
  const port = useBringBackPort();
  const apply = useApplyEdits();
  return useMutation({
    mutationFn: ({ action, entries }: { action: BringBackAction; entries: CatalogEntry[] }) => {
      if (!port) throw new Error('이 판에는 되돌리기가 없어요');
      return port.run(action, entries);
    },
    onSuccess: (r) => apply(r.edits),
  });
}

/** 되돌리기가 있는 판인지 — 없으면 단추를 그리지 않는다. */
export const useCanBringBack = (): boolean => useBringBackPort() !== null;
