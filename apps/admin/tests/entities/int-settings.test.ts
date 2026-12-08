import { describe, expect, it } from 'vitest';
import {
  differsFromDefault,
  INT_KEY_LABELS,
  intSettingOf,
  type IntSetting,
} from '@/entities/server/ops-config';
import { createServerOpsConfigPort } from '@/entities/server/ops-config/api/server';
import { ApiError, isPortError, type OpsSetting } from '@/shared/api';
import { fakeApiOf } from '../shared/fakeApi';

const row = (key: string, value: unknown, def: unknown, extra: Partial<OpsSetting> = {}): OpsSetting => ({
  key,
  effective: value,
  default: def,
  saved: true,
  version: 3,
  appliesOn: 'now',
  ...extra,
});

describe('정수 설정 읽기 · intSettingOf', () => {
  it('정수 하나짜리 키는 value field 하나 · 이름표 · 단위', () => {
    expect(intSettingOf(row('social.friendMax', 120, 100))).toEqual({
      key: 'social.friendMax',
      label: '친구 최대 수',
      single: true,
      fields: [{ name: 'value', label: '친구 최대 수', unit: '명', value: 120, def: 100 }],
      restart: false,
      version: 3,
    });
  });

  it('정수 객체는 서버 field 순서 그대로 · field 이름표 · 단위', () => {
    const s = intSettingOf(
      row('guestbook.limits', { keep: 40, clapImageMaxKb: 512 }, { keep: 30, clapImageMaxKb: 512 }),
    )!;
    expect(s.single).toBe(false);
    expect(s.label).toBe('방명록 한도');
    expect(s.fields).toEqual([
      { name: 'keep', label: '홈마다 남기는 글', unit: '개', value: 40, def: 30 },
      { name: 'clapImageMaxKb', label: '박수 그림 최대 크기', unit: 'KB', value: 512, def: 512 },
    ]);
  });

  it('이름표가 없는 키 · field 는 서버 이름 그대로(새 키도 바로 보인다)', () => {
    const one = intSettingOf(row('new.key', 5, 5))!;
    expect(one).toMatchObject({ label: 'new.key', fields: [{ name: 'value', label: 'new.key', unit: '' }] });
    const many = intSettingOf(
      row('gift.limits', { recipientCap: 30, extra: 1 }, { recipientCap: 30, extra: 1 }),
    )!;
    expect(many.fields.map((f) => [f.label, f.unit])).toEqual([
      ['받는 사람 집에 나와 있는 선물 상한', '개'],
      ['extra', ''],
    ]);
  });

  it('기본값과 다른 field 가 있을 때만 «기본값과 다름»(서버 value 는 늘 지금 먹는 값이라 저장 여부는 모른다)', () => {
    expect(differsFromDefault(intSettingOf(row('a', 5, 5))!)).toBe(false);
    expect(differsFromDefault(intSettingOf(row('a', 6, 5))!)).toBe(true);
    expect(differsFromDefault(intSettingOf(row('a', { x: 1, y: 2 }, { x: 1, y: 2 }))!)).toBe(false);
    expect(differsFromDefault(intSettingOf(row('a', { x: 1, y: 3 }, { x: 1, y: 2 }))!)).toBe(true);
  });

  it('appliesOn restart 면 restart', () => {
    expect(intSettingOf(row('x', 1, 1, { appliesOn: 'restart' }))!.restart).toBe(true);
  });

  it('정수가 아닌 키는 null · 글 · 참거짓 · 목록 · 소수 · 섞인 객체 · 빈 객체 · field 가 다른 기본값', () => {
    expect(intSettingOf(row('a', 'x', 'x'))).toBeNull();
    expect(intSettingOf(row('a', true, true))).toBeNull();
    expect(intSettingOf(row('a', [1], [1]))).toBeNull();
    expect(intSettingOf(row('a', 1.5, 1))).toBeNull();
    expect(intSettingOf(row('a', null, null))).toBeNull();
    expect(intSettingOf(row('a', { on: false, n: 1 }, { on: false, n: 1 }))).toBeNull();
    expect(intSettingOf(row('a', {}, {}))).toBeNull();
    expect(intSettingOf(row('a', { a: 1 }, { a: 1, b: 2 }))).toBeNull();
  });

  it('이름표 표의 키는 모두 이름이 있고, field 이름표에는 단위가 있다', () => {
    for (const [key, l] of Object.entries(INT_KEY_LABELS)) {
      expect(l.label, key).not.toBe('');
      for (const [name, [label, unit]] of Object.entries(l.fields ?? {})) {
        expect(label, `${key}.${name}`).not.toBe('');
        expect(unit, `${key}.${name}`).not.toBe('');
      }
      if (!l.fields) expect(l.unit, key).toBeTruthy();
    }
  });
});

const wire = (key: string, value: unknown, def: unknown, version = 0, appliesOn = 'now') => ({
  key,
  value,
  default: def,
  version,
  updatedBy: null,
  updatedAt: null,
  appliesOn,
});

const LIST = [
  wire('room.limits', { workingroom: 500, togetherroom: 500 }, { workingroom: 500, togetherroom: 500 }),
  wire('room.maxPeople', 10, 10),
  wire('room.timing', { joinWaitMs: 10_000 }, { joinWaitMs: 10_000 }, 0, 'restart'),
  wire('room.frame', { maxBytes: 1, maxSmallBytes: 1 }, { maxBytes: 1, maxSmallBytes: 1 }),
  wire('app.minVersion', null, null),
  wire('user.inviteGate', true, true),
  wire('user.signupDailyMax', 2000, 2000),
  wire('invite.personalSignupMax', 3000, 3000),
  wire('invite.newcomerInvites', 0, 0),
  wire('bug.dailyMax', 5, 5),
  wire('chat.keepDays', { default: 3 }, { default: 3 }),
  wire('api.cacheSec', { config: 30 }, { config: 30 }),
  wire('guestbook.clapDailyMax', 5, 5),
  wire('gift.dailySendMax', 10, 10),
  wire('schedule.spanMaxDays', 366, 366),
  wire('social.friendMax', 120, 100, 4),
  wire('gift.limits', { recipientCap: 30, boxKeep: 30 }, { recipientCap: 30, boxKeep: 30 }),
  wire('realtime.rules', { claimWindowMs: 20_000 }, { claimWindowMs: 20_000 }, 0, 'restart'),
  wire('log.level', { api: 'info', realtime: 'info' }, { api: 'info', realtime: 'info' }),
  wire('api.cors', [], []),
];

describe('정수 설정 포트 · API 판', () => {
  it('목록은 전용 카드가 없는 정수 키만 · 서버 순서 그대로', async () => {
    const s = fakeApiOf({ 'GET /v2/admin/config': () => LIST });
    const list = await createServerOpsConfigPort(s.api).intSettings!.list();
    expect(list.map((x) => x.key)).toEqual([
      'schedule.spanMaxDays',
      'social.friendMax',
      'gift.limits',
      'realtime.rules',
    ]);
    expect(list.find((x) => x.key === 'realtime.rules')!.restart).toBe(true);
  });

  it('저장은 읽은 version 과 값 통째로 PUT · 되돌리기는 DELETE ?version=', async () => {
    const s = fakeApiOf({
      'GET /v2/admin/config': () => LIST,
      'PUT /v2/admin/config/gift.limits': () => wire('gift.limits', { recipientCap: 25, boxKeep: 30 }, {}, 1),
      'DELETE /v2/admin/config/social.friendMax': () => wire('social.friendMax', null, 100, 5),
    });
    const port = createServerOpsConfigPort(s.api).intSettings!;
    const list = await port.list();
    const gift = list.find((x) => x.key === 'gift.limits') as IntSetting;
    await port.save(gift, { recipientCap: 25, boxKeep: 30 });
    expect(s.calls.at(-1)).toMatchObject({
      method: 'PUT',
      body: { version: 0, value: { recipientCap: 25, boxKeep: 30 } },
    });
    await port.reset(list.find((x) => x.key === 'social.friendMax')!);
    expect(s.calls.at(-1)).toMatchObject({ method: 'DELETE', query: { version: 4 } });
  });

  it('400 OPS_INVALID_VALUE 는 서버 message(범위)를 그대로 · 409 는 conflict', async () => {
    const msg = '설정 값이 올바르지 않습니다. (값 은 1~1000)';
    const s = fakeApiOf({
      'GET /v2/admin/config': () => LIST,
      'PUT /v2/admin/config/social.friendMax': () => {
        throw new ApiError('request', 400, 'OPS_INVALID_VALUE', msg);
      },
      'DELETE /v2/admin/config/social.friendMax': () => {
        throw new ApiError('request', 409, 'CONCURRENT_UPDATE', '겹침');
      },
    });
    const port = createServerOpsConfigPort(s.api).intSettings!;
    const friend = (await port.list()).find((x) => x.key === 'social.friendMax')!;
    const bad = await port.save(friend, 5000).catch((e: unknown) => e);
    expect(isPortError(bad, 'invalid') && bad.message).toBe(msg);
    const late = await port.reset(friend).catch((e: unknown) => e);
    expect(isPortError(late, 'conflict')).toBe(true);
  });

  it('서버가 appliesOn 을 안 주면 약속과 다르다고 실패한다(지어내지 않는다)', async () => {
    const { appliesOn: _drop, ...noApplies } = wire('social.friendMax', 1, 1);
    const s = fakeApiOf({ 'GET /v2/admin/config': () => [noApplies] });
    const e = await createServerOpsConfigPort(s.api)
      .intSettings!.list()
      .catch((err: unknown) => err);
    expect(isPortError(e, 'invalid')).toBe(true);
  });
});
