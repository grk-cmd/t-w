import { useMutation } from '@tanstack/react-query';
import { useRefreshBugBoard, type BoardEntry, type BoardInput, type BugItem } from '@/entities/bug-board';
import { refreshOnConflict } from '@/shared/api';
import { useStatusBoardPort } from '../api';

/** 저장할 때 `base` 는 고치기 시작할 때 본 글 — 그 사이 다시 받은 글의 version 을 실으면 남의 수정을 덮는다. */
export function useStatusBoard(item: BugItem, label: string) {
  const port = useStatusBoardPort();
  const refresh = useRefreshBugBoard();
  // 그 사이 다른 곳이 고쳤다 — 덮지 않고 글을 다시 받는다.
  const onError = refreshOnConflict(refresh);
  const put = useMutation({
    mutationFn: ({ base, input }: { base: BoardEntry | null; input: BoardInput }) =>
      port.put(item, base, input, label),
    onSuccess: refresh,
    onError,
  });
  const remove = useMutation({
    mutationFn: (base: BoardEntry) => port.remove(item, base, label),
    onSuccess: refresh,
    onError,
  });
  return { put, remove };
}
