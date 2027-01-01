import type { AnswerInput } from '@/entities/bug-board';

/** busy — 화면을 연 뒤 다른 관리자 답변이 먼저 달려 등록을 멈춤(쓰던 글은 화면에 그대로). */
export type AnswerResult = { ok: true } | { ok: false; reason: string; busy?: true };

export const ASK_IMAGES_API_ONLY = 'Firebase 판에서는 사진 첨부를 요청할 수 없어요';
export const ASK_LOGS_API_ONLY = 'Firebase 판에서는 진단 기록을 요청할 수 없어요';

/** Firebase 판에 없는 요청(사진 · 기록)을 켰는가 — 없으면 null. */
export const askApiOnly = (input: Pick<AnswerInput, 'askImages' | 'askLogs'>): string | null =>
  input.askImages ? ASK_IMAGES_API_ONLY : input.askLogs ? ASK_LOGS_API_ONLY : null;

/** 진단 기록 요청 칸 옆 설명. 해결된 글에는 서버가 요청을 받지 않는다(기록을 지우는 상태라). */
export function askLogsHint(resolved: boolean, consent: boolean | undefined): string {
  if (resolved) return '해결된 글에는 요청할 수 없어요';
  if (consent === undefined) return '글쓴이가 다음 답글에 기록을 붙일 수 있어요';
  return consent
    ? '동의한 글이라 글쓴이 앱이 켜지면 자동으로 와요'
    : '동의하지 않은 글이라 글쓴이가 직접 붙여야 와요';
}

export const ANSWER_BUSY =
  '방금 다른 관리자 답변이 달렸어요 — 위에서 확인하고, 그래도 올릴 거면 다시 눌러 주세요';
