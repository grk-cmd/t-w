import type { BugAnswer } from '@/entities/bug-board';

/**
 * 고치는 사이 다른 곳이 이 답변의 내용 · 오픈카톡 링크를 바꿨는가 — 그대로 저장하면 그 수정을 덮는다.
 * 글 `version` 은 상태 바꾸기 · 다른 답변에도 올라 이 판단에 쓰지 않는다.
 */
export const answerEditedElsewhere = (
  base: Pick<BugAnswer, 'text' | 'kakao'>,
  now: Pick<BugAnswer, 'text' | 'kakao'>,
) => base.text !== now.text || (base.kakao ?? '') !== (now.kakao ?? '');

export type EditAnswerResult = { ok: true } | { ok: false; reason: string };
