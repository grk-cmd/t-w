import { describe, expect, it } from 'vitest';
import { createServerInvitePort, toPersonalSignups } from '@/entities/invite/api/server';
import { createFirebaseInvitePort } from '@/entities/invite/api/firebase';
import { isPersonalSignupsFull, PERSONAL_SIGNUPS_FULL_TEXT, personalSignupsText } from '@/entities/invite';
import { ApiError, isPortError, WIRE_SHAPE_CODE, type Db } from '@/shared/api';
import { fakeApiOf } from '../shared/fakeApi';

const caught = (promise: Promise<unknown>) => promise.catch((e: unknown) => e);
const PATH = 'GET /v2/admin/invite-quotas/personal-signups';

describe('개인 초대 가입 수 — 응답 읽기', () => {
  it('count · max 를 그대로 읽는다', () => {
    expect(toPersonalSignups({ count: 120, max: 3000 })).toEqual({ count: 120, max: 3000 });
  });

  it.each([
    ['객체가 아님', null],
    ['count 없음', { max: 3000 }],
    ['max 없음', { count: 1 }],
    ['count 가 글자', { count: '1', max: 3000 }],
    ['max 가 null', { count: 1, max: null }],
  ])('%s → 0 으로 채우지 않고 약속과 다른 응답', (_, body) => {
    const e = (() => {
      try {
        toPersonalSignups(body);
      } catch (error) {
        return error;
      }
    })();
    expect(isPortError(e) && e.code).toBe(WIRE_SHAPE_CODE);
  });

  it('API 판은 그 주소로 읽는다', async () => {
    const s = fakeApiOf({ [PATH]: () => ({ count: 7, max: 3000 }) });
    const port = createServerInvitePort(s.api);
    expect(port.features.personalSignups).toBe(true);
    expect(await port.personalSignups()).toEqual({ count: 7, max: 3000 });
  });

  it('모양이 틀린 응답은 포트 실패', async () => {
    const s = fakeApiOf({ [PATH]: () => ({ count: 7 }) });
    const e = await caught(createServerInvitePort(s.api).personalSignups());
    expect(isPortError(e) && e.code).toBe(WIRE_SHAPE_CODE);
  });

  it('서버 판이 낮아 주소가 없으면(404 NOT_FOUND) «서버가 이 주소를 몰라요»', async () => {
    const s = fakeApiOf({
      [PATH]: () => {
        throw new ApiError('unavailable', 404, 'NOT_FOUND', '요청한 주소가 없습니다.');
      },
    });
    const e = await caught(createServerInvitePort(s.api).personalSignups());
    expect(isPortError(e, 'unreachable') && e.message).toBe(
      '서버가 이 주소를 몰라요 — 서버 판을 확인해 주세요',
    );
  });

  it('Firebase 판은 읽지 않는다', () => {
    expect(createFirebaseInvitePort({} as Db).features.personalSignups).toBe(false);
  });
});

describe('개인 초대 가입 수 — 글', () => {
  it('N / MAX', () => {
    expect(personalSignupsText({ count: 1234, max: 3000 })).toBe('개인 초대 가입 1,234 / 3,000');
  });

  it('상한보다 적으면 다 차지 않음', () => {
    expect(isPersonalSignupsFull({ count: 2999, max: 3000 })).toBe(false);
  });

  it('상한과 같거나 넘으면 다 참', () => {
    expect(isPersonalSignupsFull({ count: 3000, max: 3000 })).toBe(true);
    expect(isPersonalSignupsFull({ count: 3001, max: 3000 })).toBe(true);
    expect(PERSONAL_SIGNUPS_FULL_TEXT).toBe('다 찼어요 — 개인 초대장 만들기와 그 초대장으로 가입이 막혀요');
  });
});
