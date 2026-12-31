// @vitest-environment jsdom
// 답변 수정 폼을 실제로 붙여 본다 — 글 번호를 싣고, 고치는 사이 다른 관리자가 바꾼 답변을 덮지 않는지(포트만 가짜).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { BugAnswer, BugItem } from '@/entities/bug-board';
import { EditAnswerForm } from '@/features/bug-board/edit-answer';
import { PortError } from '@/shared/api';

const port = { check: vi.fn(() => null), edit: vi.fn() };
vi.mock('@/features/bug-board/edit-answer/api', () => ({ useEditAnswerPort: () => port }));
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

const post: Pick<BugItem, 'id' | 'version'> = { id: 'B-1230-4', version: 7 };
const answer: BugAnswer = { id: 'c1', vis: 'pub', text: '옛 답', ts: 1 };
const NOTICE = '다른 곳에서 이 답변을 바꿨어요';
const onDone = vi.fn();
let root: Root;
let host: HTMLElement;
let client: QueryClient;

const show = (p = post, a = answer) =>
  act(async () =>
    root.render(
      createElement(
        QueryClientProvider,
        { client },
        createElement(EditAnswerForm, { post: p, answer: a, label: p.id, onDone }),
      ),
    ),
  );
const saveButton = () => [...host.querySelectorAll('button')].find((b) => b.textContent === '저장')!;
const save = () => act(async () => saveButton().click());
const typeText = (value: string) =>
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
  await typeText('내 답');
});
afterEach(() => act(async () => root.unmount()));

it('화면이 가진 글 번호를 실어 저장한다', async () => {
  await save();
  expect(port.edit.mock.calls[0][0]).toEqual(post);
  expect(port.edit.mock.calls[0][2]).toMatchObject({ text: '내 답' });
  expect(onDone).toHaveBeenCalled();
});

it('겹쳤다는 답(409) 뒤 다시 받은 답변이 달라졌으면 저장을 막고 알린다 — 적던 글은 남는다', async () => {
  const again = vi.spyOn(client, 'invalidateQueries');
  port.edit.mockRejectedValueOnce(new PortError('conflict', '겹침', 'CONCURRENT_UPDATE'));
  await save();
  expect(again).toHaveBeenCalled();
  expect(onDone).not.toHaveBeenCalled();
  await show({ ...post, version: 8 }, { ...answer, text: '남의 답' });
  expect(saveButton().disabled).toBe(true);
  await save();
  expect(port.edit).toHaveBeenCalledTimes(1);
  expect(host.textContent).toContain(NOTICE);
  expect(host.querySelector('textarea')!.value).toBe('내 답');
});

it('오픈카톡 링크만 바뀌어도 막는다', async () => {
  await show({ ...post, version: 8 }, { ...answer, kakao: 'https://open.kakao.com/o/y' });
  expect(saveButton().disabled).toBe(true);
});

it('상태 바꾸기 · 다른 답변으로 번호만 올랐으면 새 번호로 저장한다', async () => {
  await show({ ...post, version: 8 });
  expect(host.textContent).not.toContain(NOTICE);
  await save();
  expect(port.edit.mock.calls[0][0]).toEqual({ ...post, version: 8 });
  expect(onDone).toHaveBeenCalled();
});
