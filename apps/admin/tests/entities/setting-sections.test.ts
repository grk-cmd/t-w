import { describe, expect, it } from 'vitest';
import {
  INT_KEY_LABELS,
  SETTING_KEY_SECTIONS,
  SETTING_SECTIONS,
  sectionOfKey,
} from '@/entities/server/ops-config';

describe('설정 키 → 구역 · sectionOfKey', () => {
  it('점 앞 이름으로 구역을 고른다', () => {
    expect(sectionOfKey('chat.limits')).toBe('room');
    expect(sectionOfKey('room.play')).toBe('room');
    expect(sectionOfKey('realtime.rules')).toBe('room');
    expect(sectionOfKey('user.signupDailyMax')).toBe('signup');
    expect(sectionOfKey('invite.personalSignupMax')).toBe('signup');
    expect(sectionOfKey('social.friendMax')).toBe('social');
    expect(sectionOfKey('gift.limits')).toBe('social');
    expect(sectionOfKey('gift.dailySendMax')).toBe('social');
    expect(sectionOfKey('guestbook.clapDailyMax')).toBe('social');
    expect(sectionOfKey('focus.graceSec')).toBe('focus');
    expect(sectionOfKey('schedule.spanMaxDays')).toBe('focus');
    expect(sectionOfKey('bug.limits')).toBe('bug');
    expect(sectionOfKey('catalog.limits')).toBe('app');
    expect(sectionOfKey('api.rateLimits')).toBe('ops');
  });

  it('키 전체가 표에 있으면 점 앞 이름보다 먼저 본다', () => {
    expect(sectionOfKey('api.clientBackoffSec')).toBe('app');
    expect(sectionOfKey('api.pollSec')).toBe('ops');
  });

  it('표에 없는 키는 «기타»(other) — 서버에 새 키가 생겨도 사라지지 않는다', () => {
    expect(sectionOfKey('newfeature.limits')).toBe('other');
    expect(sectionOfKey('nodot')).toBe('other');
    expect(sectionOfKey('.leadingDot')).toBe('other');
    expect(sectionOfKey('')).toBe('other');
    // 점 앞 이름만 같고 다른 글자가 붙으면 다른 키다.
    expect(sectionOfKey('rooms.limits')).toBe('other');
  });

  it('표를 넘겨 받으면 그 표만 본다(빈 표면 모두 기타)', () => {
    expect(sectionOfKey('chat.limits', {})).toBe('other');
    expect(sectionOfKey('chat.limits', { chat: 'ops' })).toBe('ops');
  });

  it('표의 구역은 모두 화면에 있는 구역이다', () => {
    for (const section of Object.values(SETTING_KEY_SECTIONS)) expect(SETTING_SECTIONS).toContain(section);
  });

  it('이름표가 있는 키 가운데 기타로 가는 것은 정해 둔 것뿐이다', () => {
    const other = Object.keys(INT_KEY_LABELS).filter((k) => sectionOfKey(k) === 'other');
    expect(other).toEqual(['xmas.limits']);
  });
});
