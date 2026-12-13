import { useMutation } from '@tanstack/react-query';
import { useApplyEdits, type CatalogEntry } from '@/entities/catalog';
import { useDeleteEntriesPort } from '../api';

export function useDeleteEntries() {
  const port = useDeleteEntriesPort();
  const apply = useApplyEdits();
  return useMutation({
    mutationFn: ({ entries, rest }: { entries: CatalogEntry[]; rest: CatalogEntry[] }) =>
      port.remove(entries, rest),
    onSuccess: (r) => apply(r.edits),
  });
}

/** 초안은 삭제 · 진열된 줄은 단종하는 판인지 — 확인 문구가 쓴다. */
export const useSplits = (): boolean => useDeleteEntriesPort().splits;
