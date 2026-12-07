import { describe, expect, it } from 'vitest';
import {
  createServerImportLegacyPort,
  importErrorText,
  importState,
  loginText,
  STATE_TEXT,
  toLegacyImported,
  toLegacyPreview,
} from '@/features/user/import-legacy';
import { ApiError, isPortError, PortError, WIRE_SHAPE_CODE } from '@/shared/api';
import { fakeApiOf } from '../shared/fakeApi';

const legacy = (over: Record<string, unknown> = {}) => ({
  name: '민트',
  friendCode: 'MATE-AB12',
  joinedAt: '2026-03-01T00:00:00.000Z',
  lastSeenAt: null,
  hasPassword: true,
  hasGoogle: false,
  ...over,
});
const preview = (over: Record<string, unknown> = {}) => ({ inServer: false, legacy: legacy(), ...over });
const shapeCode = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return isPortError(e) && e.code;
  }
  return 'no throw';
};

describe('옛 계정 미리 보기 — 응답 읽기', () => {
  it('시각은 ms 로 · 모르는 시각(null)은 null 그대로', () => {
    const p = toLegacyPreview(preview());
    expect(p.inServer).toBe(false);
    expect(p.legacy).toEqual({
      name: '민트',
      friendCode: 'MATE-AB12',
      joinedAt: Date.parse('2026-03-01T00:00:00.000Z'),
      lastSeenAt: null,
      hasPassword: true,
      hasGoogle: false,
    });
  });

  it('마지막 접속도 ISO 글자면 ms 로 읽는다', () => {
    const at = '2026-10-17T03:04:05.000Z';
    expect(toLegacyPreview(preview({ legacy: legacy({ lastSeenAt: at }) })).legacy?.lastSeenAt).toBe(
      Date.parse(at),
    );
    expect(shapeCode(() => toLegacyPreview(preview({ legacy: legacy({ lastSeenAt: 'x' }) })))).toBe(
      WIRE_SHAPE_CODE,
    );
  });

  it('옛 DB 에 없으면 legacy 는 null', () => {
    expect(toLegacyPreview({ inServer: false, legacy: null })).toEqual({ inServer: false, legacy: null });
    expect(toLegacyPreview({ inServer: true, legacy: null })).toEqual({ inServer: true, legacy: null });
  });

  it('약속과 다른 칸은 던진다 — 없는 칸을 «없음 · 거짓» 으로 채우지 않는다', () => {
    expect(shapeCode(() => toLegacyPreview({ legacy: null }))).toBe(WIRE_SHAPE_CODE); // inServer 없음
    expect(shapeCode(() => toLegacyPreview({ inServer: false }))).toBe(WIRE_SHAPE_CODE); // legacy 없음(undefined)
    expect(shapeCode(() => toLegacyPreview(preview({ inServer: 'no' })))).toBe(WIRE_SHAPE_CODE);
    expect(shapeCode(() => toLegacyPreview(preview({ legacy: legacy({ hasPassword: 1 }) })))).toBe(
      WIRE_SHAPE_CODE,
    );
    expect(shapeCode(() => toLegacyPreview(preview({ legacy: legacy({ hasGoogle: undefined }) })))).toBe(
      WIRE_SHAPE_CODE,
    );
    expect(shapeCode(() => toLegacyPreview(preview({ legacy: legacy({ joinedAt: '어제' }) })))).toBe(
      WIRE_SHAPE_CODE,
    );
    expect(shapeCode(() => toLegacyPreview(null))).toBe(WIRE_SHAPE_CODE);
  });

  it('옮긴 답 — 사용자 코드가 없거나 비면 던진다', () => {
    expect(toLegacyImported({ userCode: 'u1' })).toEqual({ userCode: 'u1' });
    expect(shapeCode(() => toLegacyImported({ userCode: '' }))).toBe(WIRE_SHAPE_CODE);
    expect(shapeCode(() => toLegacyImported({}))).toBe(WIRE_SHAPE_CODE);
  });
});

describe('옛 계정 — 화면이 할 일', () => {
  const at = { name: null, friendCode: null, joinedAt: null, lastSeenAt: null };
  const acct = { ...at, hasPassword: false, hasGoogle: false };

  it('옮길 수 있는 것은 «옛 DB 에 있고 서버엔 없음» 하나뿐', () => {
    expect(importState({ inServer: false, legacy: acct })).toBe('ready');
    expect(importState({ inServer: false, legacy: null })).toBe('notInLegacy');
    expect(importState({ inServer: true, legacy: acct })).toBe('alreadyInServer');
    expect(importState({ inServer: true, legacy: null })).toBe('alreadyInServer');
  });

  it('로그인 수단 글', () => {
    expect(loginText({ hasPassword: false, hasGoogle: false })).toBe('없음');
    expect(loginText({ hasPassword: true, hasGoogle: false })).toBe('친구 코드 + 비밀번호');
    expect(loginText({ hasPassword: false, hasGoogle: true })).toBe('구글');
    expect(loginText({ hasPassword: true, hasGoogle: true })).toBe('구글 · 친구 코드 + 비밀번호');
  });

  it('실패 글 — 그새 옮겨짐(409) · 옛 DB 에 없음(404)은 까닭을, 그 밖은 서버 글 · 대신 글', () => {
    expect(importErrorText(new PortError('conflict', '서버 글'), '대신')).toBe(
      '그새 서버에 생긴 계정이에요 — 덮어쓰지 않았어요.',
    );
    expect(importErrorText(new PortError('notFound', '서버 글'), '대신')).toBe(STATE_TEXT.notInLegacy);
    expect(importErrorText(new PortError('invalid', '메모가 너무 길어요'), '대신')).toBe(
      '메모가 너무 길어요',
    );
    expect(importErrorText(new Error('boom'), '대신')).toBe('대신');
  });
});

describe('옛 계정 — API 판 포트', () => {
  it('미리 보기는 코드 앞뒤 공백을 떼고 GET 한다(쓰지 않는다)', async () => {
    const s = fakeApiOf({ 'GET /v2/admin/users/u1/legacy': () => preview() });
    const p = await createServerImportLegacyPort(s.api).preview('  u1 ');
    expect(p.legacy?.friendCode).toBe('MATE-AB12');
    expect(s.calls).toHaveLength(1);
    expect(s.calls[0].method).toBe('GET');
  });

  it('옮기기는 메모만 보낸다 — 계정 데이터를 싣지 않는다', async () => {
    const s = fakeApiOf({ 'POST /v2/admin/users/u1/legacy-import': () => ({ userCode: 'u1' }) });
    const r = await createServerImportLegacyPort(s.api).run(' u1 ', '비밀번호 문의');
    expect(r).toEqual({ userCode: 'u1' });
    expect(s.calls[0].body).toEqual({ memo: '비밀번호 문의' });
  });

  it('코드의 특수 글자는 주소에 그대로 끼지 않는다', async () => {
    const s = fakeApiOf({ 'GET /v2/admin/users/a%2F..%2Fb/legacy': () => preview({ legacy: null }) });
    await createServerImportLegacyPort(s.api).preview('a/../b');
    expect(s.calls).toHaveLength(1);
  });

  it('이미 서버에 있으면(409) conflict · 옛 DB 에 없으면(404) notFound 로 던진다', async () => {
    const s = fakeApiOf({
      'POST /v2/admin/users/u1/legacy-import': () => {
        throw new ApiError('request', 409, 'CONFLICT', '이미 있어요');
      },
      'POST /v2/admin/users/u2/legacy-import': () => {
        throw new ApiError('notFound', 404, 'LEGACY_USER_NOT_FOUND', '없어요');
      },
    });
    const port = createServerImportLegacyPort(s.api);
    const e1 = await port.run('u1', 'm').catch((x: unknown) => x);
    const e2 = await port.run('u2', 'm').catch((x: unknown) => x);
    expect(isPortError(e1, 'conflict')).toBe(true);
    expect(isPortError(e2, 'notFound')).toBe(true);
  });

  it('API 주소가 없는 환경이면 부르지 않고 던진다', async () => {
    const e = await createServerImportLegacyPort(null)
      .preview('u1')
      .catch((x: unknown) => x);
    expect(isPortError(e)).toBe(true);
  });
});
