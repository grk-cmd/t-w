import { useMutation } from '@tanstack/react-query';
import { useRefreshBugBoard, type AnswerEditInput, type BugAnswer, type BugItem } from '@/entities/bug-board';
import { refreshOnConflict } from '@/shared/api';
import { useEditAnswerPort } from '../api';

/** `post` 는 화면이 지금 가진 글 — API 판은 그 글의 `version` 을 싣는다. */
export function useEditAnswer(post: Pick<BugItem, 'id' | 'version'>, answer: BugAnswer, label: string) {
  const port = useEditAnswerPort();
  const refresh = useRefreshBugBoard();
  const mutation = useMutation({
    mutationFn: (input: AnswerEditInput) => port.edit(post, answer, input, label),
    onSuccess: (r) => {
      if (r.ok) refresh();
    },
    // 그 사이 다른 곳이 고쳤다 — 덮지 않고 글을 다시 받는다.
    onError: refreshOnConflict(refresh),
  });
  return { ...mutation, check: port.check };
}
