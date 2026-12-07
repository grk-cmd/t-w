// API 판 — `GET /v2/admin/users/{userCode}/legacy`(미리 보기 · 쓰지 않음) · `POST …/legacy-import { memo }` → `{ userCode }`.
// 옛 DB(RTDB)는 서버가 읽는다 — 웹은 계정 데이터를 보내지 않는다. 덮어쓰기 금지(409) · 메모 길이 판정은 서버가 한다.
import {
  adminPath,
  perApi,
  portCall,
  wireBool,
  wireError,
  wireNullableString,
  wireNullableTime,
  wireObject,
  wireString,
  type Api,
} from '@/shared/api';
import type { LegacyImported, LegacyPreview } from '../model/importLegacy';

const userPath = (code: string) => adminPath(`/users/${encodeURIComponent(code.trim())}`);

export interface ImportLegacyPort {
  preview(code: string): Promise<LegacyPreview>;
  run(code: string, memo: string): Promise<LegacyImported>;
}

export function toLegacyPreview(w: unknown): LegacyPreview {
  const o = wireObject(w, '옛 계정 미리 보기');
  const inServer = wireBool(o.inServer, '옛 계정 미리 보기의 inServer');
  if (o.legacy === null) return { inServer, legacy: null };
  const l = wireObject(o.legacy, '옛 계정 미리 보기의 legacy');
  return {
    inServer,
    legacy: {
      name: wireNullableString(l.name, '옛 계정의 name'),
      friendCode: wireNullableString(l.friendCode, '옛 계정의 friendCode'),
      joinedAt: wireNullableTime(l.joinedAt, '옛 계정의 joinedAt'),
      lastSeenAt: wireNullableTime(l.lastSeenAt, '옛 계정의 lastSeenAt'),
      hasPassword: wireBool(l.hasPassword, '옛 계정의 hasPassword'),
      hasGoogle: wireBool(l.hasGoogle, '옛 계정의 hasGoogle'),
    },
  };
}

export function toLegacyImported(w: unknown): LegacyImported {
  const o = wireObject(w, '옛 계정 옮기기');
  const userCode = wireString(o.userCode, '옛 계정 옮기기의 userCode');
  // 빈 코드로는 옮긴 사람의 상세를 열 수 없다
  if (!userCode) throw wireError('옛 계정 옮기기의 userCode', '빈 글이 아닌 사용자 코드');
  return { userCode };
}

function build(api: Api | null): ImportLegacyPort {
  return {
    preview: (code) =>
      portCall(
        api,
        async (a) => toLegacyPreview(await a.get<unknown>(`${userPath(code)}/legacy`)),
        '옛 계정을 확인하지 못했어요',
      ),
    run: (code, memo) =>
      portCall(
        api,
        async (a) =>
          toLegacyImported(
            await a.send<unknown>('POST', `${userPath(code)}/legacy-import`, { body: { memo } }),
          ),
        '옛 계정을 옮기지 못했어요',
      ),
  };
}

/** `api` 마다 하나 — 상태가 없다. */
export const createServerImportLegacyPort = perApi(build);
