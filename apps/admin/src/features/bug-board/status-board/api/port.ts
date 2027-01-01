import type { BoardEntry, BoardInput, BugItem } from '@/entities/bug-board';

/** 📋 버그 현황판 — 채택한 제보를 앱 [제보하기] 앞 창에 올리고 · 고치고 · 내린다. */
export interface StatusBoardPort {
  /** 올리기 · 고치기. `current` 는 화면이 읽은 현황판 칸(없으면 처음 올림) — 그 사이 다른 곳이 고쳤으면 `conflict`. */
  put(item: BugItem, current: BoardEntry | null, input: BoardInput, label: string): Promise<void>;
  /** 내리기. `current` 는 화면이 보던 칸 — 그 사이 다른 곳이 고쳤으면 `conflict`. */
  remove(item: BugItem, current: BoardEntry, label: string): Promise<void>;
}
