import type { AddInvitesResult } from '@/entities/invite';
import { kstLocalToInstant, kstMinuteLabel } from '@/shared/lib';

/** 한 사람 지급의 결과 — 지급한 뒤 남은 장수, 또는 못 준 까닭. */
export type GrantInvitesResult = { ok: true; after: number } | Extract<AddInvitesResult, { ok: false }>;

/** friendCodes 는 코드 → 사용자라 코드를 바꾼 사람이 여럿 나온다 — 한 번씩만. */
export function uniqueUserIds(friendCodes: Record<string, { userId?: string }>): string[] {
  const uids = new Set<string>();
  for (const entry of Object.values(friendCodes)) if (entry?.userId) uids.add(entry.userId);
  return [...uids];
}

/**
 * 여러 명 지급의 결과. `null` 인 칸은 모르는 값이다(API 판에서 그 칸이 생기기 전에 적힌 요청 기록을
 * 같은 요청 번호로 다시 받으면 서버가 대상 수 · 건너뛴 수를 싣지 않는다) — 0 으로 보이지 않게 화면이 «모름» 으로 다룬다.
 */
export interface GrantAllResult {
  total: number | null;
  granted: number;
  /** 초대권 칸이 없거나 이미 상한인 사람. */
  skipped: number | null;
  failed: number;
  stopped: boolean;
}

/** 여러 명 지급의 범위 — 기록에서 «선택» 과 «전체» 를 가른다. */
export type GrantScope = 'selected' | 'all';

/**
 * 지급의 대상 — 전체이거나 고른 사람들(사용자코드).
 * 전체 지급은 `joinedBefore`(UTC 순간 `…Z`)가 있으면 그 시각 이전(같은 시각 제외) 가입자만 — 회수의 `joinedSince`(같은 시각 포함)와 한 사람도 겹치거나 빠지지 않는다.
 */
export type InviteTarget = { kind: 'all'; joinedBefore?: string } | { kind: 'picked'; uids: string[] };

/** 회수 대상 — 전체는 `joinedSince`(UTC 순간 `…Z`)가 있으면 그 시각 이후(같은 시각 포함) 가입자만. */
export type RevokeTarget = { kind: 'all'; joinedSince?: string } | { kind: 'picked'; uids: string[] };

/**
 * «전체 회수» 시각 칸의 처음 값(서울 시각) — 0.13 전환 시각. 전환 뒤 가입자의 초대권을 이 시각 기준으로 손으로 한 번 거뒀고,
 * 같은 회수를 단추로 다시 할 수 있게 미리 채운다. 칸을 비우면 전체 회수.
 */
export const REVOKE_SINCE_DEFAULT = '2026-11-21T20:00';

/**
 * «전체 회수» 대상 — 시각 칸(서울 시각 `datetime-local` 값)이 비면 전체, 맞는 값이면 그 뒤 가입자만.
 * 틀린 값이면 null — 화면이 회수를 막아 아무것도 보내지 않는다.
 */
export function revokeAllTarget(sinceInput: string): RevokeTarget | null {
  const local = sinceInput.trim();
  if (!local) return { kind: 'all' };
  const joinedSince = kstLocalToInstant(local);
  return joinedSince === null ? null : { kind: 'all', joinedSince };
}

/**
 * «이 시각 이전 가입자에게만 지급» 을 서버가 받는가 — 서버(`POST …/invite-quotas/grants` 의 `joinedBefore`)가 나가면 true 로 바꾼다.
 * 그 전에 보내면 서버가 모르는 칸을 버리고 전원에게 지급할 수 있어, 화면이 시각 칸을 숨기고 시각을 넣은 지급을 만들지 않는다.
 */
export const GRANT_BEFORE_READY = false;

/**
 * «전체 지급» 대상 — 시각 칸(서울 시각 `datetime-local` 값)이 비면 전체, 맞는 값이면 그 전 가입자만.
 * 틀린 값이거나 서버가 아직 못 받으면(`ready` 가 false) null — 화면이 지급을 막아 아무것도 보내지 않는다.
 */
export function grantAllTarget(
  beforeInput: string,
  ready: boolean = GRANT_BEFORE_READY,
): InviteTarget | null {
  const local = beforeInput.trim();
  if (!local) return { kind: 'all' };
  if (!ready) return null;
  const joinedBefore = kstLocalToInstant(local);
  return joinedBefore === null ? null : { kind: 'all', joinedBefore };
}

export interface BatchOpts {
  onProgress?: (done: number, total: number) => void;
  shouldStop?: () => boolean;
  scope?: GrantScope;
}

export interface RevokeAllResult {
  total: number;
  /** 0 장으로 바꾼 사람. */
  revoked: number;
  /** 거둔 장수의 합. */
  taken: number;
  /** 초대권 칸이 없거나 이미 0 장 이하인 사람. */
  skipped: number;
  failed: number;
  stopped: boolean;
}

/**
 * «전체 지급» 확인 단추 글자 — 대상 수를 못 읽었으면(null) 수를 지어내지 않고 그렇게 말한다.
 * 가입 시각(`joinedBefore`)을 골랐으면 대상 수는 서버가 세므로 수 대신 시각을 적는다.
 */
export function grantAllLabel(
  total: number | null,
  count: number,
  running: boolean,
  joinedBefore?: string,
): string {
  if (running) return '지급 중…';
  if (total === null) return '대상 수 못 읽음';
  return joinedBefore
    ? `${kstMinuteLabel(joinedBefore)} 이전 가입자에게 ${count}장씩 지급`
    : `${total}명에게 ${count}장씩 지급`;
}

/**
 * «전체 회수» 확인 단추 글자 — 대상 수를 못 읽었으면(null) 0명으로 보이지 않게 한다.
 * 가입 시각(`joinedSince`)을 골랐으면 대상 수는 서버가 세므로 수 대신 시각을 적는다.
 */
export function revokeAllLabel(total: number | null, running: boolean, joinedSince?: string): string {
  if (running) return '회수 중…';
  if (total === null) return '대상 수 못 읽음';
  return joinedSince ? `${kstMinuteLabel(joinedSince)} 이후 가입자 0장으로` : `${total}명 초대권 0장으로`;
}
