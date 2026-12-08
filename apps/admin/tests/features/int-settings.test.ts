import { describe, expect, it } from 'vitest';
import type { IntSetting } from '@/entities/server/ops-config';
import {
  checkIntSetting,
  intSettingConfirmText,
  intSettingResetText,
} from '@/features/settings/edit-ops-config';

const single: IntSetting = {
  key: 'social.friendMax',
  label: '친구 최대 수',
  single: true,
  fields: [{ name: 'value', label: '친구 최대 수', unit: '명', value: 120, def: 100 }],
  saved: true,
  restart: false,
  version: 4,
};

const many: IntSetting = {
  key: 'gift.limits',
  label: '선물 한도',
  single: false,
  fields: [
    { name: 'recipientCap', label: '받는 사람 상한', unit: '개', value: 30, def: 30 },
    { name: 'boxKeep', label: '선물함', unit: '개', value: 40, def: 30 },
  ],
  saved: true,
  restart: true,
  version: 2,
};

describe('정수 설정 저장 값 만들기 · checkIntSetting', () => {
  it('정수 하나짜리 키는 숫자 하나를 보낸다', () => {
    expect(checkIntSetting(single, { value: ' 150 ' })).toEqual({
      ok: true,
      next: { value: 150, changes: [{ label: '친구 최대 수', from: 120, to: 150 }] },
    });
  });

  it('field 가 여럿인 키는 손대지 않은 field 도 지금 값으로 담아 통째로', () => {
    const r = checkIntSetting(many, { recipientCap: '25' });
    expect(r).toEqual({
      ok: true,
      next: {
        value: { recipientCap: 25, boxKeep: 40 },
        changes: [{ label: '받는 사람 상한', from: 30, to: 25 }],
      },
    });
  });

  it('빈 칸은 그 field 의 기본값', () => {
    expect(checkIntSetting(many, { boxKeep: '' })).toMatchObject({
      ok: true,
      next: { value: { recipientCap: 30, boxKeep: 30 } },
    });
  });

  it('범위는 보지 않는다(서버가 본다) · 음수 · 큰 수도 정수면 보낸다', () => {
    expect(checkIntSetting(single, { value: '-1' })).toMatchObject({ ok: true, next: { value: -1 } });
    expect(checkIntSetting(single, { value: '99999999' })).toMatchObject({
      ok: true,
      next: { value: 99_999_999 },
    });
  });

  it('정수가 아니면 거절 · 같은 값이면 거절', () => {
    for (const bad of ['1.5', 'abc', '1e3', '+-', '99999999999999999999']) {
      const r = checkIntSetting(single, { value: bad });
      expect(r.ok, bad).toBe(false);
    }
    expect(checkIntSetting(single, { value: '12x' })).toEqual({
      ok: false,
      error: '친구 최대 수: 정수로 적어 주세요 (빈 칸 = 기본값 100)',
    });
    expect(checkIntSetting(single, { value: '120' })).toEqual({ ok: false, error: '지금 값과 같음' });
    expect(checkIntSetting(many, {})).toEqual({ ok: false, error: '지금 값과 같음' });
  });
});

describe('확인 창 글', () => {
  it('바뀐 field · 적용 때(재시작 키는 «다음 재시작부터»)', () => {
    expect(intSettingConfirmText(single, [{ label: '친구 최대 수', from: 120, to: 150 }])).toBe(
      '«친구 최대 수» 값을 바꿔요.\n친구 최대 수 120 → 150\n서버가 다음에 설정을 읽은 뒤부터 적용돼요.',
    );
    expect(intSettingResetText(many)).toBe(
      '«선물 한도» 값을 기본값으로 되돌려요.\n받는 사람 상한 30 → 30\n선물함 40 → 30\n다음 재시작부터 적용돼요.',
    );
  });

  it('화면 글에 긴 대시가 없다', () => {
    const texts = [intSettingConfirmText(many, []), intSettingResetText(single)];
    for (const t of texts) expect(t).not.toMatch(/[—–]/);
  });
});
