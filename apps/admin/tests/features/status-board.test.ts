// @vitest-environment jsdom
// 📋 버그 현황판 — 요청 모양 · 폼 규칙 · 화면을 실제로 붙여 채택 → 올리기 · 신호 바꾸기 · 내리기.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardEntry, BugItem } from '@/entities/bug-board';
import { canPost, checkBoard, firstInput, StatusBoard } from '@/features/bug-board/status-board';
import { createServerStatusBoardPort } from '@/features/bug-board/status-board/api/server';
import { ApiError, isPortError, PortError } from '@/shared/api';
import { fakeApiOf } from '../shared/fakeApi';

const port = { put: vi.fn(), remove: vi.fn() };
const toasts: string[] = [];
vi.mock('@/features/bug-board/status-board/api', () => ({ useStatusBoardPort: () => port }));
vi.mock('@/shared/api', async (original) => ({
  ...(await original<typeof import('@/shared/api')>()),
  useEnv: () => 'dev',
  withProdMark: (_env: unknown, text: string) => text,
}));
vi.mock('@/shared/ui', async (original) => ({
  ...(await original<typeof import('@/shared/ui')>()),
  useToast: () => (text: string) => toasts.push(text),
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NO = 'B-1230-4';
const item = (extra: Partial<BugItem> = {}): BugItem => ({
  id: NO,
  no: NO,
  vis: 'pub',
  status: 'checking',
  cat: 'bug',
  name: '철수',
  ts: 1,
  version: 7,
  ...extra,
});
const content = { title: '노래가 안 넘어가요', body: '본문' };
const board: BoardEntry = { title: '제목', body: '내용', signal: 'waiting', postedAt: 1, version: 3 };

describe('요청 — API 판', () => {
  const PUT = `PUT /v2/admin/bugs/${NO}/board`;

  it('처음 올릴 때 version 0, 고칠 때 읽은 version — 앞뒤 빈칸은 뗀다', async () => {
    const s = fakeApiOf({ [PUT]: () => null });
    const p = createServerStatusBoardPort(s.api);
    await p.put(item(), null, { title: ' 가 ', body: ' 나 ', signal: 'working' }, NO);
    expect(s.calls[0].body).toEqual({ title: '가', body: '나', signal: 'WORKING', version: 0 });
    await p.put(item(), board, { title: '가', body: '나', signal: 'done' }, NO);
    expect(s.calls[1].body).toMatchObject({ signal: 'DONE', version: 3 });
  });

  it('내리기는 본 version 을 실은 DELETE, 겹치면 conflict', async () => {
    const s = fakeApiOf({
      [`DELETE /v2/admin/bugs/${NO}/board`]: () => null,
      [PUT]: () => {
        throw new ApiError('request', 409, 'CONCURRENT_UPDATE', '다른 관리자가 먼저 고쳤어요');
      },
    });
    const p = createServerStatusBoardPort(s.api);
    await p.remove(item(), board, NO);
    expect(s.calls).toHaveLength(1);
    expect(s.calls[0].query).toEqual({ version: 3 });
    const e = await p.put(item(), board, board, NO).catch((x: unknown) => x);
    expect(isPortError(e, 'conflict')).toBe(true);
  });
});

describe('폼 규칙', () => {
  it('공개 제보만 원래 제목으로 시작하고, 올라간 글은 그 글로 시작한다', () => {
    expect(firstInput(item(), content, null)).toEqual({ title: content.title, body: '', signal: 'waiting' });
    expect(firstInput(item({ vis: 'prv' }), content, null).title).toBe('');
    expect(firstInput(item({ vis: 'prv' }), content, board)).toEqual({
      title: '제목',
      body: '내용',
      signal: 'waiting',
    });
  });

  it('빈 제목 · 빈 내용은 막고, 닫힌 제보는 새로 못 올린다', () => {
    expect(checkBoard({ title: ' ', body: 'a', signal: 'done' })).toMatch(/제목/);
    expect(checkBoard({ title: 'a', body: ' ', signal: 'done' })).toMatch(/내용/);
    expect(checkBoard({ title: 'a', body: 'b', signal: 'done' })).toBeNull();
    expect([
      canPost(item()),
      canPost(item({ status: 'fixed' })),
      canPost(item({ status: 'norepro' })),
    ]).toEqual([true, false, false]);
  });
});

describe('화면', () => {
  let root: Root;
  let host: HTMLElement;
  let client: QueryClient;
  const show = (at: BoardEntry | null, it = item()) =>
    act(async () =>
      root.render(
        createElement(
          QueryClientProvider,
          { client },
          createElement(StatusBoard, { item: it, content, board: at, label: NO }),
        ),
      ),
    );
  const button = (text: string) => [...host.querySelectorAll('button')].find((b) => b.textContent === text)!;
  const click = (text: string) => act(async () => button(text).click());
  const type = (el: HTMLInputElement | HTMLTextAreaElement, value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });

  beforeEach(() => {
    port.put.mockReset().mockResolvedValue(undefined);
    port.remove.mockReset().mockResolvedValue(undefined);
    toasts.length = 0;
    client = new QueryClient();
    host = document.createElement('div');
    root = createRoot(host);
  });
  afterEach(() => act(async () => root.unmount()));

  it('채택 → 내용이 비면 막고, 적으면 대기 중으로 올린다', async () => {
    await show(null);
    await click('채택');
    await click('현황판에 올리기');
    expect(port.put).not.toHaveBeenCalled();
    expect(toasts[0]).toMatch(/내용/);
    await type(host.querySelector('textarea')!, '고치는 중');
    await click('현황판에 올리기');
    expect(port.put.mock.calls[0][1]).toBeNull();
    expect(port.put.mock.calls[0][2]).toEqual({ title: content.title, body: '고치는 중', signal: 'waiting' });
    expect(host.querySelector('textarea')).toBeNull();
  });

  it('올라간 글의 신호를 누르면 바로 바꾸고, 지금 신호는 다시 보내지 않는다', async () => {
    await show(board);
    await click('대기 중');
    expect(port.put).not.toHaveBeenCalled();
    await click('작업 완료');
    expect(port.put.mock.calls[0].slice(1, 3)).toEqual([
      board,
      { title: '제목', body: '내용', signal: 'done' },
    ]);
  });

  it('내리기는 물어본 뒤에만, 실패하면 알린다', async () => {
    await show(board);
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await click('내리기');
    expect(port.remove).not.toHaveBeenCalled();
    ask.mockReturnValue(true);
    port.remove.mockRejectedValue(new Error('끊김'));
    await click('내리기');
    expect(port.remove).toHaveBeenCalledTimes(1);
    expect(port.remove.mock.calls[0][1]).toEqual(board);
    expect(toasts).toHaveLength(1);
    const again = vi.spyOn(client, 'invalidateQueries');
    port.remove.mockRejectedValue(new PortError('conflict', '겹침', 'CONCURRENT_UPDATE'));
    await click('내리기');
    expect(toasts).toHaveLength(2);
    expect(again).toHaveBeenCalled();
    ask.mockRestore();
  });

  it('수정 중 다른 곳이 고치거나 내리면 저장을 막고 알린다 — 받은 새 version 으로 덮지 않는다', async () => {
    await show(board);
    await click('수정');
    await type(host.querySelector('textarea')!, '내 글');
    for (const now of [{ ...board, body: '남의 글', version: 4 }, null]) {
      await show(now);
      expect(host.textContent).toContain('다른 곳에서 현황판을 바꿨어요');
      expect(host.querySelector('textarea')!.value).toBe('내 글');
      await click('저장');
    }
    expect(port.put).not.toHaveBeenCalled();
    await show({ ...board, body: '남의 글', version: 4 });
    await click('취소');
    expect(host.textContent).toContain('남의 글');
  });

  it('저장하는 동안 내가 저장한 글이 먼저 다시 와도 «다른 곳에서 바꿈» 으로 알리지 않는다', async () => {
    await show(board);
    await click('수정');
    port.put.mockReturnValue(new Promise(() => {}));
    await click('저장');
    await show({ ...board, version: 4 });
    expect(host.textContent).toContain('저장 중…');
    expect(host.textContent).not.toContain('다른 곳에서');
  });

  it('저장은 폼을 열 때 본 글로 보내고, 성공 · 겹침(409) 뒤에 글을 다시 받는다', async () => {
    const again = vi.spyOn(client, 'invalidateQueries');
    await show(board);
    await click('수정');
    port.put.mockRejectedValueOnce(new PortError('conflict', '겹침', 'CONCURRENT_UPDATE'));
    await click('저장');
    expect(port.put.mock.calls[0][1]).toEqual(board);
    expect(host.querySelector('textarea')).not.toBeNull();
    const conflicts = again.mock.calls.length;
    expect(conflicts).toBeGreaterThan(0);
    await click('저장');
    expect(again.mock.calls.length).toBeGreaterThan(conflicts);
    expect(host.querySelector('textarea')).toBeNull();
  });

  it('닫힌 제보는 채택 단추가 없고, 비공개 제보는 적기 전에 알린다', async () => {
    await show(null, item({ status: 'fixed' }));
    expect(button('채택')).toBeUndefined();
    await show(null, item({ vis: 'prv' }));
    await click('채택');
    expect(host.textContent).toContain('비공개 제보예요');
    expect(host.querySelector('input')!.value).toBe('');
  });
});
