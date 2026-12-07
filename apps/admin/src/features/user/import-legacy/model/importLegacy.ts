import { isPortError } from '@/shared/api';

/** 옛 DB(RTDB)에 남아 있는 계정의 요약 — «이 사람이 맞는지» 확인하는 데만 쓴다. */
export interface LegacyAccount {
  name: string | null;
  friendCode: string | null;
  /** ms — 서버가 모르면 null. */
  joinedAt: number | null;
  lastSeenAt: number | null;
  hasPassword: boolean;
  hasGoogle: boolean;
}

export interface LegacyPreview {
  /** 서버 DB 에 이미 있는 계정인가 — 있으면 옮기지 않는다(덮어쓰지 않음). */
  inServer: boolean;
  /** 옛 DB 에 없으면 null. */
  legacy: LegacyAccount | null;
}

export interface LegacyImported {
  userCode: string;
}

/** 미리 보기 → 화면이 할 일. 옮길 수 있는 것은 «옛 DB 에 있고 서버엔 없음» 하나뿐이다. */
export type ImportState = 'alreadyInServer' | 'notInLegacy' | 'ready';

export function importState(p: LegacyPreview): ImportState {
  if (p.inServer) return 'alreadyInServer';
  return p.legacy ? 'ready' : 'notInLegacy';
}

export const STATE_TEXT: Record<Exclude<ImportState, 'ready'>, string> = {
  alreadyInServer: '이미 서버에 있는 계정이에요 — 옮길 필요가 없어요. 사용자 목록에서 찾아 주세요.',
  notInLegacy: '옛 DB 에 없는 사용자 코드예요 — 코드를 다시 확인해 주세요.',
};

/** 옛 계정의 로그인 수단 — 옮긴 뒤 어떻게 안내할지 정하는 데 쓴다. */
export function loginText(a: Pick<LegacyAccount, 'hasPassword' | 'hasGoogle'>): string {
  const parts = [a.hasGoogle && '구글', a.hasPassword && '친구 코드 + 비밀번호'].filter(Boolean);
  return parts.length ? parts.join(' · ') : '없음';
}

/**
 * 옮기기 실패 글 — 미리 보기 뒤에 상태가 바뀐 두 경우(그새 옮겨짐 · 옛 DB 에서 사라짐)는 까닭을 적는다.
 * 옛 DB 에 없음은 서버가 구체 코드(`LEGACY_USER_NOT_FOUND`)의 404 로 준다 — 일반 `NOT_FOUND` 는 «서버가 이 주소를 모름» 이라 여기로 오지 않는다.
 */
export function importErrorText(error: unknown, fallback: string): string {
  if (isPortError(error, 'conflict')) return '그새 서버에 생긴 계정이에요 — 덮어쓰지 않았어요.';
  if (isPortError(error, 'notFound')) return STATE_TEXT.notInLegacy;
  return isPortError(error) ? error.message : fallback;
}
