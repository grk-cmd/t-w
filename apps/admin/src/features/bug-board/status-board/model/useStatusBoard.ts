import { useMutation } from '@tanstack/react-query';
import { useRefreshBugBoard, type BoardEntry, type BoardInput, type BugItem } from '@/entities/bug-board';
import { refreshOnConflict } from '@/shared/api';
import { useStatusBoardPort } from '../api';

export function useStatusBoard(item: BugItem, current: BoardEntry | null, label: string) {
  const port = useStatusBoardPort();
  const refresh = useRefreshBugBoard();
  // 그 사이 다른 곳이 고쳤다 — 덮지 않고 글을 다시 받는다.
  const onError = refreshOnConflict(refresh);
  const put = useMutation({
    mutationFn: (input: BoardInput) => port.put(item, current, input, label),
    onSuccess: refresh,
    onError,
  });
  const remove = useMutation({
    mutationFn: () => port.remove(item, label),
    onSuccess: refresh,
    onError,
  });
  return { put, remove };
}
