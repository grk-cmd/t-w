import type { CatalogEntry, ListEdit } from '@/entities/catalog';

/** 되돌리기 두 가지 — 삭제된 초안 되살리기(→ 초안) · 단종 해제(→ 진열). */
export type BringBackAction = 'RESTORE' | 'UNARCHIVE';

export interface BringBackResult {
  /** 되돌린 수. */
  done: number;
  /** 안 된 줄과 까닭(나머지는 이미 되돌렸다). */
  failed: { id: string; reason: string }[];
  edits: ListEdit[];
}

/** ↩ 삭제 되살리기 · 단종 해제 — 진열 상태가 있는 판(API)만 있다. */
export interface BringBackPort {
  run(action: BringBackAction, entries: readonly CatalogEntry[]): Promise<BringBackResult>;
}
