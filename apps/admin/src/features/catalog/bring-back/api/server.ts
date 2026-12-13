// API 판 — `POST /v2/admin/catalog/listings/bulk { action: 'RESTORE' | 'UNARCHIVE' }`.
// RESTORE: 삭제된 줄만 초안으로(아니면 그 줄만 CATALOG_NOT_DELETED) · UNARCHIVE: 단종된 줄만 진열로(아니면 CATALOG_NOT_ARCHIVED).
// 바뀐 줄은 번호 · 상태가 바뀌어 받아 둔 종류(목록 · 삭제됨 목록)를 다시 받는다.
import { runListingBulk } from '@/entities/catalog';
import { perApi, type Api } from '@/shared/api';
import type { BringBackPort } from './port';

const FAIL_TEXT = { RESTORE: '되살리지 못했어요', UNARCHIVE: '단종 해제하지 못했어요' } as const;

function build(api: Api | null): BringBackPort {
  return {
    async run(action, entries) {
      if (!entries.length) return { done: 0, failed: [], edits: [] };
      const r = await runListingBulk(api, [{ action, entries }], FAIL_TEXT[action]);
      return { done: r.done[action], failed: r.failed, edits: [{ op: 'refetch', kind: entries[0].kind }] };
    },
  };
}

/** `api` 마다 하나 — 상태가 없다. */
export const createServerBringBackPort = perApi(build);
