import { useMutation } from '@tanstack/react-query';
import { useApplyEdits, type CatalogEntry } from '@/entities/catalog';
import { useArchivePort, type ArchiveAction } from '../api';

export function useArchive() {
  const port = useArchivePort();
  const apply = useApplyEdits();
  return useMutation({
    mutationFn: ({ action, entries }: { action: ArchiveAction; entries: CatalogEntry[] }) => {
      if (!port) throw new Error('이 판에는 단종이 없어요');
      return port.run(action, entries);
    },
    onSuccess: (r) => apply(r.edits),
  });
}

/** 단종이 있는 판인지 — 없으면 단추를 그리지 않는다. */
export const useCanArchive = (): boolean => useArchivePort() !== null;
