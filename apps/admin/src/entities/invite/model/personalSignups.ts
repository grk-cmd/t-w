/** 개인 초대 코드(앱에서 사람이 만든 초대장)로 가입한 수와 그 상한(운영 설정 `invite.personalSignupMax`). */
export interface PersonalSignups {
  count: number;
  max: number;
}

/** 다 찼나 — 서버는 이때부터 개인 초대장 만들기와 그 초대장으로 가입을 막는다. */
export const isPersonalSignupsFull = (s: PersonalSignups) => s.count >= s.max;

export const personalSignupsText = (s: PersonalSignups) =>
  `개인 초대 가입 ${s.count.toLocaleString('ko-KR')} / ${s.max.toLocaleString('ko-KR')}`;

export const PERSONAL_SIGNUPS_FULL_TEXT = '다 찼어요 — 개인 초대장 만들기와 그 초대장으로 가입이 막혀요';
