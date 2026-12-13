// API 판 — 고른 줄 전부(초안 · 진열 · 단종)를 `DELETE`(행째 지운다 · 되돌릴 수 없다). 가챠로 뽑은 사람이 있는 파츠는
// 서버가 그 줄만 CATALOG_ITEM_OWNED 로 거절한다(단종을 쓴다). 바뀐 줄은 받아 둔 종류를 다시 받는다.
import { runListingBulk } from '@/entities/catalog';
import { perApi, type Api } from '@/shared/api';
import type { DeleteEntriesPort } from './port';

function build(api: Api | null): DeleteEntriesPort {
  return {
    async remove(entries) {
      if (!entries.length) return { deleted: 0, filesLeft: 0, failed: [], edits: [] };
      const r = await runListingBulk(api, [{ action: 'DELETE', entries }], '삭제하지 못했어요');
      return {
        deleted: r.done.DELETE,
        filesLeft: 0,
        failed: r.failed,
        edits: [{ op: 'refetch', kind: entries[0].kind }],
      };
    },
  };
}

/** `api` 마다 하나 — 상태가 없다. */
export const createServerDeleteEntriesPort = perApi(build);
