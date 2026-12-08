// ⚙️ 설정 화면의 구역(기능별). 서버 설정 키가 어느 구역에 보일지는 아래 표 한 곳에서 정한다.
// 표에 없는 키는 «서버 운영» 구역의 «기타» 에 보인다 — 서버에 키가 생겨도 화면에서 사라지지 않는다.

/** 설정 화면 구역 — 화면 위에서 아래 순서. */
export const SETTING_SECTIONS = ['room', 'signup', 'social', 'focus', 'bug', 'app', 'ops'] as const;
export type SettingSection = (typeof SETTING_SECTIONS)[number];

/** 키가 놓일 자리 — 구역 하나, 또는 표에 없는 키가 가는 «기타»(서버 운영 구역 안). */
export type IntKeySection = SettingSection | 'other';

/**
 * 설정 키 → 구역. 키 전체(`api.clientBackoffSec`)를 먼저 보고, 없으면 첫 점 앞 이름(`chat`)을 본다.
 * 정수 설정 목록(운영 값)과 하루 한도 · 개인 초대 상한 같은 전용 칸이 모두 이 표를 따른다.
 */
export const SETTING_KEY_SECTIONS: Readonly<Record<string, SettingSection>> = {
  room: 'room',
  chat: 'room',
  notice: 'room',
  realtime: 'room',
  user: 'signup',
  invite: 'signup',
  social: 'social',
  gift: 'social',
  guestbook: 'social',
  myhome: 'social',
  focus: 'focus',
  schedule: 'focus',
  bug: 'bug',
  report: 'bug',
  gacha: 'app',
  catalog: 'app',
  license: 'app',
  'api.clientBackoffSec': 'app',
  api: 'ops',
  audit: 'ops',
  metrics: 'ops',
  outbox: 'ops',
};

/** 키가 보일 구역. 표에 없으면 'other'(서버 운영의 «기타»). */
export function sectionOfKey(
  key: string,
  map: Readonly<Record<string, SettingSection>> = SETTING_KEY_SECTIONS,
): IntKeySection {
  const dot = key.indexOf('.');
  return map[key] ?? (dot > 0 ? map[key.slice(0, dot)] : undefined) ?? 'other';
}
