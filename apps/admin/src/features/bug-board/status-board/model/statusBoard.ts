import type { BoardEntry, BoardInput, BugContent, BugItem } from '@/entities/bug-board';

/** 올리기 전에 막을 입력 오류 — 없으면 null. 글자 수는 입력칸이 막고 마지막 판정은 서버. */
export function checkBoard(input: BoardInput): string | null {
  if (!input.title.trim()) return '현황판 제목을 적어 주세요';
  if (!input.body.trim()) return '현황판 내용을 적어 주세요';
  return null;
}

/** 폼의 처음 값 — 비공개 제보는 원래 제목을 옮기지 않는다(현황판은 모두가 본다). */
export function firstInput(
  item: BugItem,
  content: BugContent | null,
  current: BoardEntry | null,
): BoardInput {
  if (current) return { title: current.title, body: current.body, signal: current.signal };
  return { title: item.vis === 'pub' ? (content?.title ?? '') : '', body: '', signal: 'waiting' };
}

/** 고치기 시작한 뒤 다른 곳이 올리거나 · 고치거나 · 내렸는가 — 그러면 저장하지 않고 새 글부터 보게 한다. */
export const isStale = (base: BoardEntry | null, now: BoardEntry | null): boolean =>
  base?.version !== now?.version;

/** 새로 올릴 수 있는 제보인가 — 닫힌 제보는 서버도 거절한다. */
export const canPost = (item: BugItem): boolean => item.status !== 'fixed' && item.status !== 'norepro';
