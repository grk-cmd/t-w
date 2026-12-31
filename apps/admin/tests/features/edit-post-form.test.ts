// @vitest-environment jsdom
// 제보 수정 폼을 실제로 붙여 본다 — 고치는 사이 다른 관리자가 바꾼 글을 덮지 않는지(포트만 가짜).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { BugContent, BugItem } from '@/entities/bug-board';
import { EditPostForm } from '@/features/bug-board/edit-post';
import { PortError } from '@/shared/api';

const port = { check: vi.fn(() => null), edit: vi.fn() };
vi.mock('@/features/bug-board/edit-post/api', () => ({ useEditPostPort: () => port }));
vi.mock('@/shared/api', async (original) => ({
  ...(await original<typeof import('@/shared/api')>()),
  useEnv: () => 'dev',
  withProdMark: (_env: unknown, text: string) => text,
}));
vi.mock('@/shared/ui', async (original) => ({
  ...(await original<typeof import('@/shared/ui')>()),
  useToast: () => () => {},
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const item: BugItem = {
  id: 'B-1230-4',
  vis: 'pub',
  status: 'new',
  cat: 'bug',
  name: '철수',
  ts: 1,
  version: 7,
};
const content: BugContent = { title: '제목 ', body: '본문' };
const NOTICE = '다른 곳에서 이 제보를 바꿨어요';
const onDone = vi.fn();
let root: Root;
let host: HTMLElement;
let client: QueryClient;

const show = (it = item, c = content) =>
  act(async () =>
    root.render(
      createElement(
        QueryClientProvider,
        { client },
        createElement(EditPostForm, { item: it, content: c, label: it.id, onDone }),
      ),
    ),
  );
const saveButton = () => [...host.querySelectorAll('button')].find((b) => b.textContent === '저장')!;
const save = () => act(async () => saveButton().click());
const typeBody = (value: string) =>
  act(async () => {
    const el = host.querySelector('textarea')!;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });

beforeEach(async () => {
  port.edit.mockReset().mockResolvedValue({ ok: true });
  onDone.mockReset();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  client = new QueryClient();
  host = document.createElement('div');
  root = createRoot(host);
  await show();
  await typeBody('내 글');
});
afterEach(() => act(async () => root.unmount()));

it('겹쳤다는 답(409) 뒤 다시 받은 글이 달라졌으면 저장을 막고 알린다 — 적던 글은 남는다', async () => {
  const again = vi.spyOn(client, 'invalidateQueries');
  port.edit.mockRejectedValueOnce(new PortError('conflict', '겹침', 'CONCURRENT_UPDATE'));
  await save();
  expect(again).toHaveBeenCalled();
  expect(onDone).not.toHaveBeenCalled();
  await show({ ...item, version: 8 }, { ...content, body: '남의 글' });
  await save();
  expect(port.edit).toHaveBeenCalledTimes(1);
  expect(host.textContent).toContain(NOTICE);
  expect(host.querySelector('textarea')!.value).toBe('내 글');
});

it('제목 · 분류 · 공개 범위가 바뀌어도 막는다', async () => {
  for (const [it, c] of [
    [item, { ...content, title: '남의 제목' }],
    [{ ...item, cat: 'ui' }, content],
    [{ ...item, vis: 'prv' }, content],
  ] as [BugItem, BugContent][]) {
    await show({ ...it, version: 8 }, c);
    expect(saveButton().disabled).toBe(true);
  }
});

it('상태 바꾸기 · 답변으로 번호만 올랐으면 새 번호로 저장한다', async () => {
  const now: BugItem = { ...item, status: 'checking', ansN: 1, version: 8 };
  await show(now);
  expect(host.textContent).not.toContain(NOTICE);
  await save();
  expect(port.edit.mock.calls[0][0]).toEqual(now);
  expect(port.edit.mock.calls[0][2]).toMatchObject({ body: '내 글' });
  expect(onDone).toHaveBeenCalled();
});
