import type { CatalogEntry, ListEdit } from '@/entities/catalog';

/** 진열 상태 바꾸기 두 가지 — 단종(진열 → 단종 · 모두에게서 사라지고 행은 남음) · 단종 해제(→ 진열). */
export type ArchiveAction = 'ARCHIVE' | 'UNARCHIVE';

export interface ArchiveResult {
  /** 바꾼 수. */
  done: number;
  /** 안 된 줄과 까닭(나머지는 이미 바꿨다). */
  failed: { id: string; reason: string }[];
  edits: ListEdit[];
}

/** 🙈 단종 · 단종 해제 — 진열 상태가 있는 판(API)만 있다. */
export interface ArchivePort {
  run(action: ArchiveAction, entries: readonly CatalogEntry[]): Promise<ArchiveResult>;
}
