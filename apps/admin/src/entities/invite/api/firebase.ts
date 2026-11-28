// Firebase 판 — 지금 코드 그대로: 초대권 · 초대 코드를 RTDB 에서 읽고 쓴다(트랜잭션).
import type { Db } from '@/shared/api';
import type { KeysetPage } from '@/shared/lib';
import { getUserName } from '@/entities/user/@x/invite';
import {
  addInvites,
  genInviteCode,
  INVITE_ISSUER_ADMIN,
  INVITES_LEFT_MAX,
  type InviteRecord,
} from '../model/invite';
import {
  GROUP_INVITE_NOTE_MAX,
  isGroupMaxUses,
  toGroupInvites,
  toGroupInviteUses,
  type GroupInvite,
  type GroupInviteUse,
  type GroupInviteDraft,
  type GroupInviteRecord,
} from '../model/groupInvite';
import type { InvitePort } from './port';

/** 초대권 칸이 없으면 null — 규칙이 «없던 칸은 0 으로만 만들 수 있다» 고 해서 지급 대상이 아니다. */
export async function getInvitesLeft(db: Db, uid: string): Promise<number | null> {
  const v = await db.get<unknown>(`users/${uid}/invite/invitesLeft`);
  return typeof v === 'number' ? v : null;
}

export type AddInvitesResult =
  { ok: true; before: number; after: number } | { ok: false; reason: 'no-invite' | 'full' };

/**
 * 초대권에 count 장을 더한다(999 에서 자름). 트랜잭션이라 그 사이 본인이 쓰거나 다른 관리자가 지급해도 덮지 않는다.
 * 칸이 없으면 쓰지 않는다 — 규칙이 새 칸을 0 으로만 받아 어차피 거부된다.
 */
export async function addInvitesLeft(db: Db, uid: string, count: number): Promise<AddInvitesResult> {
  // 서버가 거절하면 update 가 다시 불리므로 마지막 호출의 판단만 남긴다.
  const seen: { before: number | null } = { before: null };
  const r = await db.transaction<unknown>(`users/${uid}/invite/invitesLeft`, (current) => {
    seen.before = typeof current === 'number' ? current : null;
    if (seen.before === null || seen.before >= INVITES_LEFT_MAX) return undefined;
    return addInvites(seen.before, count);
  });
  if (seen.before === null) return { ok: false, reason: 'no-invite' };
  if (!r.committed || typeof r.value !== 'number') return { ok: false, reason: 'full' };
  return { ok: true, before: seen.before, after: r.value };
}

export type ClearInvitesResult = { ok: true; before: number } | { ok: false; reason: 'no-invite' | 'empty' };

/**
 * 남은 초대권을 0 장으로. 1장 이상일 때만 쓴다 — 마이너스(앱이 회수로 깎아 둔 음수 잔액)는 0 으로 올리면 그 잔액이 지워지므로 그대로 둔다.
 * 트랜잭션이라 그 사이 본인이 초대장을 써도 그 값을 보고 다시 판단한다.
 */
export async function clearInvitesLeft(db: Db, uid: string): Promise<ClearInvitesResult> {
  const seen: { before: number | null } = { before: null };
  const r = await db.transaction<unknown>(`users/${uid}/invite/invitesLeft`, (current) => {
    seen.before = typeof current === 'number' ? current : null;
    if (seen.before === null || seen.before <= 0) return undefined;
    return 0;
  });
  if (seen.before === null) return { ok: false, reason: 'no-invite' };
  if (!r.committed) return { ok: false, reason: 'empty' };
  return { ok: true, before: seen.before };
}

/**
 * 새 초대 코드 하나. invites 는 규칙상 누구나 덮어쓸 수 있어, 이미 있는 코드면 쓰지 않도록 트랜잭션으로 «없을 때만» 만든다.
 * 겹치면 새 코드로 몇 번 더 해 본다.
 */
export async function createInviteCode(
  db: Db,
  now = Date.now(),
  gen: () => string = genInviteCode,
): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const code = gen();
    const record: InviteRecord = { issuedBy: INVITE_ISSUER_ADMIN, createdAt: now };
    const r = await db.transaction<InviteRecord>(`invites/${code}`, (current) =>
      current === null ? record : undefined,
    );
    if (r.committed) return code;
  }
  throw new Error('초대 코드가 계속 겹쳐요');
}

/**
 * 새 여러 명 코드 하나. 앱은 invites/{code} 를 먼저 보고 없을 때만 groupInvites 를 보니,
 * 한 명짜리와 이름이 겹치면 이 코드가 가려진다 — 양쪽 다 비었을 때만 만든다.
 */
export async function createGroupInvite(
  db: Db,
  draft: GroupInviteDraft,
  now = Date.now(),
  gen: () => string = genInviteCode,
): Promise<string> {
  if (!isGroupMaxUses(draft.maxUses)) throw new Error(`인원이 범위를 벗어났어요: ${draft.maxUses}`);
  if (draft.expiresAt !== null && draft.expiresAt <= now) throw new Error('마감 날짜가 이미 지났어요');
  const note = draft.note.trim().slice(0, GROUP_INVITE_NOTE_MAX);
  const record: GroupInviteRecord = {
    issuedBy: INVITE_ISSUER_ADMIN,
    createdAt: now,
    maxUses: draft.maxUses,
    usedCount: 0,
    ...(draft.expiresAt !== null ? { expiresAt: draft.expiresAt } : {}),
    ...(note ? { note } : {}),
  };
  for (let i = 0; i < 5; i++) {
    const code = gen();
    if ((await db.get(`invites/${code}`)) !== null) continue;
    const r = await db.transaction<GroupInviteRecord>(`groupInvites/${code}`, (current) =>
      current === null ? record : undefined,
    );
    if (r.committed) return code;
  }
  throw new Error('초대 코드가 계속 겹쳐요');
}

/** 관리자만 읽는 목록 — 코드 수는 적고 칸이 작아 통째로 받는다(들어온 사람 칸은 따로 있어 안 딸려 온다). */
export async function listGroupInvites(db: Db): Promise<GroupInvite[]> {
  return toGroupInvites(await db.get<Record<string, Record<string, unknown> | null>>('groupInvites'));
}

/**
 * 그 코드로 들어온 사람 한 쪽 — 펼친 코드 한 칸(groupInviteUses/{code})만 읽는다. 이름은 이 쪽 사람만 한 칸씩 읽는다.
 * 쪽 표시(cursor)는 몇 번째 줄부터인지 — 쪽마다 그 칸을 다시 받는다(꽉 찬 5000명 코드면 쪽마다 수백 KB · 지금 Hosting 은 API 판이라 이 판은 dev 몫).
 */
export async function listGroupInviteUses(
  db: Db,
  code: string,
  cursor: string | undefined,
  limit: number,
): Promise<KeysetPage<GroupInviteUse>> {
  // 빈 코드면 groupInviteUses 통째가 된다 — 읽지 않는다.
  if (!code || limit <= 0) return { items: [], nextCursor: null, total: cursor === undefined ? 0 : null };
  const all = toGroupInviteUses(
    await db.get<Record<string, Record<string, unknown> | null>>(`groupInviteUses/${code}`),
  );
  const from = cursor === undefined ? 0 : Number(cursor);
  const end = from + limit;
  const items = await Promise.all(
    all
      .slice(from, end)
      .map(async (u) => (u.userCode === null ? u : { ...u, name: await getUserName(db, u.userCode) })),
  );
  return {
    items,
    nextCursor: end < all.length ? String(end) : null,
    total: cursor === undefined ? all.length : null,
  };
}

export function createFirebaseInvitePort(db: Db): InvitePort {
  return {
    // 노드를 통째로 받는 판이라 한 쪽에 전부 싣는다(다음 쪽 없음 · 전체 수 = 받은 수).
    groups: async () => {
      const items = await listGroupInvites(db);
      return { items, nextCursor: null, total: items.length };
    },
    uses: (code, cursor, limit) => listGroupInviteUses(db, code, cursor, limit),
    invitesLeft: (uid) => getInvitesLeft(db, uid),
    // Firebase 판은 코드 찾기를 두지 않는다 — 화면이 features 를 보고 검색 카드를 숨긴다
    find: () => Promise.reject(new Error('이 판은 초대 코드 찾기가 없어요')),
    // 개인 초대 가입 상한은 서버에만 있다 — 화면이 features 를 보고 줄을 숨긴다
    personalSignups: () => Promise.reject(new Error('이 판은 개인 초대 가입 수가 없어요')),
    features: { find: false, personalSignups: false },
  };
}
