// API 판 — `GET /v2/admin/bugs/{number}/logs/{logId}` (`text/plain`). 해결되거나 동의를 거둬 지운 기록은 404 `BUG_LOG_NOT_FOUND`.
import { adminPath, perApi, portCall, type Api } from '@/shared/api';
import type { DownloadLogPort } from './port';

function build(api: Api | null): DownloadLogPort {
  return {
    download: (postId, log) =>
      portCall(
        api,
        (a) =>
          a.download(adminPath(`/bugs/${encodeURIComponent(postId)}/logs/${encodeURIComponent(log.id)}`)),
        '기록을 받지 못했어요',
      ),
  };
}

/** `api` 마다 하나 — 상태가 없다. */
export const createServerDownloadLogPort = perApi(build);
