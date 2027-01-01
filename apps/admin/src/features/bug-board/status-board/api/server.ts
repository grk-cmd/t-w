// API 판 — `PUT /v2/admin/bugs/{number}/board { title, body, signal, version }`(처음 올릴 때 version 0) · `DELETE …/board?version=`(서버 작업 요청 grk-cmd/t-w#1498).
// 그 사이 다른 곳이 고쳤으면 409 → `conflict`. 글자 수 · 올릴 수 있는 제보인지는 서버가 판정한다 — 값은 그대로 보내고 400 은 서버 문구로 띄운다.
import { serverSignal } from '@/entities/bug-board';
import { adminPath, perApi, portCall, type Api } from '@/shared/api';
import type { StatusBoardPort } from './port';

const NEW_VERSION = 0;
const boardPath = (id: string) => adminPath(`/bugs/${encodeURIComponent(id)}/board`);

function build(api: Api | null): StatusBoardPort {
  return {
    async put(item, current, input, label) {
      const body = {
        title: input.title.trim(),
        body: input.body.trim(),
        signal: serverSignal(input.signal),
        version: current?.version ?? NEW_VERSION,
      };
      await portCall(
        api,
        (a) => a.send('PUT', boardPath(item.id), { body }),
        `${label} 현황판에 저장하지 못했어요`,
      );
    },

    async remove(item, current, label) {
      await portCall(
        api,
        (a) => a.send('DELETE', boardPath(item.id), { query: { version: current.version } }),
        `${label} 현황판에서 내리지 못했어요`,
      );
    },
  };
}

/** `api` 마다 하나 — 상태가 없다. */
export const createServerStatusBoardPort = perApi(build);
