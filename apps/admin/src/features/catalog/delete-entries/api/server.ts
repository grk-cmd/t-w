// API 판 — 초안(DRAFT)은 `DELETE`(삭제됨 · 행은 남아 되살릴 수 있다), 진열된 적 있는 줄(진열 중 · 단종)은 `ARCHIVE`(단종).
// 진열된 줄은 가진 · 입은 사람이 있을 수 있어 지우지 않는다. 초안을 먼저 보낸다 — 서버가 `DELETE` 를 모르면(400) 첫 요청에서
// 그대로 던져 아무것도 안 바뀐다(단종으로 바꿔 보내지 않는다). 바뀐 줄은 번호 · 상태가 바뀌어 받아 둔 종류를 다시 받는다.
import { runListingBulk } from '@/entities/catalog';
import { perApi, type Api } from '@/shared/api';
import type { DeleteEntriesPort } from './port';

function build(api: Api | null): DeleteEntriesPort {
  return {
    splits: true,
    async remove(entries) {
      if (!entries.length) return { deleted: 0, archived: 0, filesLeft: 0, failed: [], edits: [] };
      const r = await runListingBulk(
        api,
        [
          { action: 'DELETE', entries: entries.filter((e) => e.state === 'DRAFT') },
          { action: 'ARCHIVE', entries: entries.filter((e) => e.state !== 'DRAFT') },
        ],
        '삭제하지 못했어요',
      );
      return {
        deleted: r.done.DELETE,
        archived: r.done.ARCHIVE,
        filesLeft: 0,
        failed: r.failed,
        edits: [{ op: 'refetch', kind: entries[0].kind }],
      };
    },
  };
}

/** `api` 마다 하나 — 상태가 없다. */
export const createServerDeleteEntriesPort = perApi(build);
