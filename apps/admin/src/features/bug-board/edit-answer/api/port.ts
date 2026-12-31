import type { AnswerEditInput, BugAnswer, BugItem } from '@/entities/bug-board';
import type { EditAnswerResult } from '../model/editAnswer';

/** 🐞 운영자 답변 고치기 — 내용 · 오픈카톡 링크만. */
export interface EditAnswerPort {
  /** 서버에 보내기 전에 막을 입력 오류 — 없으면 null. API 판은 서버 제한을 미리 판정하지 않는다. */
  check(input: AnswerEditInput): string | null;
  /** `post` 는 화면이 읽은 글 그대로 — API 판은 그 글의 `version` 을 싣고, 그 사이 다른 곳이 고쳤으면 `conflict`. */
  edit(
    post: Pick<BugItem, 'id' | 'version'>,
    answer: Pick<BugAnswer, 'id' | 'vis' | 'byAuthor'>,
    input: AnswerEditInput,
    label: string,
  ): Promise<EditAnswerResult>;
}
