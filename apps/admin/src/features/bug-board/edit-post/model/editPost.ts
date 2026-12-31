import type { BugContent, BugItem } from '@/entities/bug-board';

/** 고치기 시작할 때 본 글. */
export interface EditBase {
  item: Pick<BugItem, 'cat' | 'vis'>;
  content: BugContent | null;
}

/**
 * 고치는 사이 다른 곳이 제목 · 본문 · 분류 · 공개 범위를 바꿨는가 — 그대로 저장하면 그 수정을 덮는다.
 * `version` 은 상태 바꾸기 · 답변에도 올라 이 판단에 쓰지 않는다.
 */
export const editedElsewhere = (base: EditBase, now: EditBase): boolean =>
  base.item.cat !== now.item.cat ||
  base.item.vis !== now.item.vis ||
  base.content?.title !== now.content?.title ||
  base.content?.body !== now.content?.body;

export type EditResult = { ok: true } | { ok: false; reason: string };

/** 확인 문구 — 공개 → 비공개면 이미 보낸 우편함 알림 속 제목은 남는다는 것까지. */
export function editAsk(label: string, changes: string[], toPrivate: boolean): string {
  const tail = toPrivate
    ? '\n공개 답변도 비공개로 옮겨요. 이미 보낸 우편함 알림 속 제목은 그대로 남아요.'
    : '';
  return `${label} 제보를 고칠까요? (${changes.join(' · ')})${tail}`;
}
