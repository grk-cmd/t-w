// @vitest-environment jsdom
// 🩺 진단 기록 — 제보 상세에서 동의 표시 · 요청 칸 · 기록 내려받기를 실제 화면으로 눌러 본다.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnswerInput, BugItem, BugPost } from '@/entities/bug-board';
import { createServerDownloadLogPort } from '@/features/bug-board/download-log/api/server';
import { ApiError, PortError } from '@/shared/api';
import { BugPostDetail } from '@/widgets/bug-post-detail';
import { fakeApiOf } from '../shared/fakeApi';

const h = vi.hoisted(() => ({
  none: () => null,
  toast: vi.fn(),
  refresh: vi.fn(),
  save: vi.fn(),
  download: vi.fn(),
  sent: [] as unknown[],
}));
let post: BugPost;
vi.mock('@/entities/bug-board', async (original) => ({
  ...(await original<typeof import('@/entities/bug-board')>()),
  useBugPost: () => ({ data: post, error: null, isLoading: false }),
  useBugNo: () => ({ text: 'B-1230-4', fixed: true }),
  useRefreshBugBoard: () => h.refresh,
  BugNoText: () => null,
}));
vi.mock('@/entities/user', () => ({ useUserName: () => ({}) }));
vi.mock('@/features/admin-todo/edit-todo', () => ({ ReportTodoButton: h.none, ReportTodos: h.none }));
vi.mock('@/features/bug-board/answer-post/api', () => ({
  useAnswerPostPort: () => ({
    check: () => null,
    canAskImages: true,
    canAskLogs: true,
    answer: async (_: BugItem, input: AnswerInput) => {
      h.sent.push(input);
      return { ok: true };
    },
  }),
}));
vi.mock('@/features/bug-board/download-log/api', () => ({
  useDownloadLogPort: () => ({ download: h.download }),
}));
vi.mock('@/features/bug-board/change-status', () => ({ StatusButtons: h.none }));
vi.mock('@/features/bug-board/delete-answer', () => ({ DeleteAnswerButton: h.none }));
vi.mock('@/features/bug-board/delete-post', () => ({ DeletePostButton: h.none }));
vi.mock('@/features/bug-board/edit-answer', () => ({ EditAnswerForm: h.none }));
vi.mock('@/features/bug-board/edit-post', () => ({ EditPostForm: h.none }));
vi.mock('@/shared/lib', async (original) => ({
  ...(await original<typeof import('@/shared/lib')>()),
  saveFile: h.save,
}));
vi.mock('@/shared/ui', () => ({ useModalDialog: () => ({ dialogProps: {} }), useToast: () => h.toast }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LOG = { id: 'l1', kind: 'diag', size: 319488, ts: 5000, from: 1000, to: 4000 } as const;

async function open(item: Partial<BugItem>, answers: BugPost['answers'] = []) {
  post = {
    item: { id: 'B-1230-4', vis: 'pub', status: 'checking', cat: 'bug', name: '철수', ts: 1, ...item },
    content: { title: '제목', body: '본문' },
    answers,
  };
  const host = document.createElement('div');
  await act(async () =>
    createRoot(host).render(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(BugPostDetail, { id: 'B-1230-4', onClose: () => {} }),
      ),
    ),
  );
  const askLabel = [...host.querySelectorAll('label')].find((l) => l.textContent?.includes('진단 기록 요청'));
  const click = async (name: string) => {
    const b = [...host.querySelectorAll('button')].find((x) => x.textContent === name);
    await act(async () => b?.click());
    await act(async () => {});
  };
  return { host, text: host.textContent ?? '', ask: askLabel?.querySelector('input'), askLabel, click };
}

beforeEach(() => {
  vi.clearAllMocks();
  h.sent.length = 0;
});

describe('제보 상세의 진단 기록', () => {
  it('동의함 · 동의 안 함을 보이고, 모르면 짐작하지 않고 숨긴다', async () => {
    const yes = await open({ logsConsent: true });
    expect(yes.text).toContain('진단 기록 동의함');
    expect(yes.askLabel?.textContent).toContain('자동으로 와요');
    const no = await open({ logsConsent: false });
    expect(no.text).toContain('진단 기록 동의 안 함');
    expect(no.askLabel?.textContent).toContain('직접 붙여야');
    expect((await open({})).text).not.toContain('동의');
  });

  it('요청을 켜고 등록하면 askLogs 를 싣고 칸이 꺼진다 · 해결된 글 · 공지에는 켤 수 없다', async () => {
    const v = await open({ logsConsent: true });
    await act(async () => v.ask?.click());
    await v.click('답변 등록');
    expect(h.sent).toEqual([expect.objectContaining({ askLogs: true })]);
    expect(v.ask?.checked).toBe(false);
    const done = await open({ logsConsent: true, status: 'fixed' });
    expect(done.ask?.disabled).toBe(true);
    expect((await open({ notice: true, logsConsent: false })).askLabel).toBeUndefined();
  });

  it('켜 둔 채 해결 상태를 고르면 싣지 않는다', async () => {
    const v = await open({ logsConsent: true });
    await act(async () => v.ask?.click());
    const select = v.host.querySelector('select') as HTMLSelectElement;
    await act(async () => {
      select.value = 'fixed';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    document.body.append(v.host);
    expect(v.ask?.checked).toBe(false);
    await v.click('답변 등록');
    expect(h.sent[0]).not.toHaveProperty('askLogs');
    v.host.remove();
  });

  it('기록 줄 — 크기 · 올린 때, 누르면 «번호-종류.log» 로 받는다 · 그새 지워졌으면 알리고 글을 새로 받는다', async () => {
    const reply = { id: 'r', vis: 'pub', text: '보냄', ts: 9, byAuthor: true, logs: [LOG] } as const;
    const blob = new Blob(['x']);
    h.download.mockResolvedValueOnce(blob);
    const v = await open({ logsConsent: true }, [{ ...reply, logs: [...reply.logs] }]);
    expect(v.text).toContain('진단 기록 · 312KB');
    expect(v.text).toContain('올린 때');
    await v.click('내려받기');
    expect(h.save).toHaveBeenCalledWith(blob, 'B-1230-4-diag.log');
    expect(h.refresh).not.toHaveBeenCalled();
    h.download.mockRejectedValueOnce(
      new PortError('notFound', '이미 지워진 기록이에요', 'BUG_LOG_NOT_FOUND'),
    );
    await v.click('내려받기');
    expect(h.save).toHaveBeenCalledTimes(1);
    expect(h.toast).toHaveBeenCalled();
    expect(h.refresh).toHaveBeenCalledTimes(1);
  });
});

it('API 판 — 그 글 · 그 기록의 주소로 받고, 없으면 notFound', async () => {
  const PATH = 'GET /v2/admin/bugs/B-1230-4/logs/l1';
  const blob = new Blob(['x']);
  const s = fakeApiOf({ [PATH]: () => blob });
  expect(await createServerDownloadLogPort(s.api).download('B-1230-4', LOG)).toBe(blob);
  const gone = fakeApiOf({
    [PATH]: () => {
      throw new ApiError('notFound', 404, 'BUG_LOG_NOT_FOUND', '없음');
    },
  });
  await expect(createServerDownloadLogPort(gone.api).download('B-1230-4', LOG)).rejects.toMatchObject({
    kind: 'notFound',
  });
});
