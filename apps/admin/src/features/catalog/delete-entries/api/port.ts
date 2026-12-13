import type { CatalogEntry, ListEdit } from '@/entities/catalog';

export interface RemoveEntriesResult {
  /** 지운 수 — Firebase 판은 통에서 지운 것, API 판은 초안을 삭제(삭제됨 목록으로)한 것. */
  deleted: number;
  /** 단종한 수(API 판만 — 진열된 적 있는 줄). */
  archived: number;
  /** 지우지 못하고 남은 Storage 파일 수 — 항목은 이미 지워졌다(Firebase 판만). */
  filesLeft: number;
  /** 안 된 줄과 까닭(서버가 줄마다 답하는 판 — 나머지는 이미 처리됐다). */
  failed: { id: string; reason: string }[];
  edits: ListEdit[];
}

/**
 * 🗑 항목 지우기. Firebase 판은 지운다(되돌릴 수 없다). API 판은 초안만 삭제(삭제됨 목록에 남아 되살릴 수 있다)하고,
 * 진열된 적 있는 줄(진열 중 · 단종)은 가진 · 입은 사람이 있을 수 있어 단종한다.
 */
export interface DeleteEntriesPort {
  /** 초안은 삭제 · 진열된 줄은 단종하는 판(API) — 화면의 확인 문구가 이에 맞춘다. */
  splits: boolean;
  /** `entries` 를 지운다. `rest` 는 같은 목록 전체 — 남는 항목이 쓰는 파일은 지우지 않는다. */
  remove(entries: readonly CatalogEntry[], rest: readonly CatalogEntry[]): Promise<RemoveEntriesResult>;
}
