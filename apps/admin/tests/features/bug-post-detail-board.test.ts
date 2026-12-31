// @vitest-environment jsdom
// 📋 제보 상세의 현황판 구획 — 서버가 board 칸을 보내기 전에는 숨는다(먼저 내보내도 지금 화면 그대로).
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import type { BugItem, BugPost } from '@/entities/bug-board';
import { BugPostDetail } from '@/widgets/bug-post-detail';

let post: BugPost;
const none = vi.hoisted(() => () => null);
vi.mock('@/entities/bug-board', async (original) => ({
  ...(await original<typeof import('@/entities/bug-board')>()),
  useBugPost: () => ({ data: post, error: null, isLoading: false }),
  useBugNo: () => ({ text: 'B-1230-4', fixed: true }),
  BugNoText: () => null,
}));
vi.mock('@/entities/user', () => ({ useUserName: () => ({}) }));
vi.mock('@/features/admin-todo/edit-todo', () => ({ ReportTodoButton: none, ReportTodos: none }));
vi.mock('@/features/bug-board/answer-post', () => ({ AnswerForm: none }));
vi.mock('@/features/bug-board/change-status', () => ({ StatusButtons: none }));
vi.mock('@/features/bug-board/delete-answer', () => ({ DeleteAnswerButton: none }));
vi.mock('@/features/bug-board/delete-post', () => ({ DeletePostButton: none }));
vi.mock('@/features/bug-board/edit-answer', () => ({ EditAnswerForm: none }));
vi.mock('@/features/bug-board/edit-post', () => ({ EditPostForm: none }));
vi.mock('@/features/bug-board/status-board', () => ({ StatusBoard: () => '현황판 구획' }));
vi.mock('@/shared/ui', () => ({ useModalDialog: () => ({ dialogProps: {} }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const shown = async (extra: Pick<BugPost, 'board'> | object, notice = false) => {
  const item: BugItem = {
    id: 'B-1230-4',
    vis: 'pub',
    status: 'new',
    cat: 'bug',
    name: '철수',
    ts: 1,
    notice,
  };
  post = { item, content: { title: '제목', body: '본문' }, answers: [], ...extra };
  const host = document.createElement('div');
  const root = createRoot(host);
  await act(async () => root.render(createElement(BugPostDetail, { id: item.id, onClose: () => {} })));
  const text = host.textContent ?? '';
  await act(async () => root.unmount());
  expect(text).toContain('본문');
  return text.includes('현황판');
};

it('board 칸이 없으면 숨기고, null(안 올림)이면 보이고, 공지면 숨긴다', async () => {
  expect(await shown({})).toBe(false);
  expect(await shown({ board: null })).toBe(true);
  expect(await shown({ board: null }, true)).toBe(false);
});
