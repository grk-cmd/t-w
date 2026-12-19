// @vitest-environment jsdom
// 화면을 떠나면 만들기를 멈추는지 — 훅을 실제로 붙였다 뗀다(포트만 가짜).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, createElement, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import type { ManyCodesOpts, ManyCodesResult } from '@/features/user/grant-invites/api';
import { useCreateManyInviteCodes } from '@/features/user/grant-invites/model/useGrantInvites';

const tick = () => new Promise((r) => setTimeout(r, 0));
const port = { createManyCodes: vi.fn() };
vi.mock('@/features/user/grant-invites/api', () => ({ useGrantInvitesPort: () => port }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** 묶음 하나(2개)를 만들 때마다 한 박자 쉬는 가짜 — 멈춤 신호를 묶음 사이에 본다. */
function slowPort(made: string[]) {
  return async (n: number, opts: ManyCodesOpts = {}): Promise<ManyCodesResult> => {
    const codes: string[] = [];
    while (codes.length < n) {
      if (opts.shouldStop?.()) return { codes, stopped: true };
      const batch = [`C${codes.length + 1}`, `C${codes.length + 2}`];
      codes.push(...batch);
      made.push(...batch);
      opts.onCodes?.(batch);
      await tick();
    }
    return { codes, stopped: false };
  };
}

function mount() {
  const box: { hook: ReturnType<typeof useCreateManyInviteCodes> | null } = { hook: null };
  function Probe() {
    const hook = useCreateManyInviteCodes();
    useEffect(() => {
      box.hook = hook;
    });
    return null;
  }
  const root = createRoot(document.createElement('div'));
  act(() =>
    root.render(createElement(QueryClientProvider, { client: new QueryClient() }, createElement(Probe))),
  );
  return { get: () => box.hook!, unmount: () => act(() => root.unmount()) };
}

describe('초대 코드 많이 만들기 — 훅', () => {
  it('만든 코드를 묶음마다 쌓고, 멈추기를 누르면 그 묶음까지만 만든다', async () => {
    const made: string[] = [];
    port.createManyCodes.mockImplementation(slowPort(made));
    const h = mount();
    let run!: Promise<ManyCodesResult>;
    await act(async () => {
      run = h.get().mutateAsync(100);
      await tick();
    });
    expect(h.get().codes.length).toBeGreaterThan(0);
    await act(async () => {
      h.get().stop();
      await run;
    });
    const r = await run;
    expect(r.stopped).toBe(true);
    expect(r.codes.length).toBeLessThan(100);
    expect(h.get().codes).toEqual(r.codes);
    h.unmount();
  });

  it('화면을 떠나면(언마운트) 더 만들지 않는다', async () => {
    const made: string[] = [];
    port.createManyCodes.mockImplementation(slowPort(made));
    const h = mount();
    let run!: Promise<ManyCodesResult>;
    await act(async () => {
      run = h.get().mutateAsync(100);
      await tick();
    });
    h.unmount();
    const r = await run;
    expect(r.stopped).toBe(true);
    expect(made.length).toBeLessThan(100);
    const after = made.length;
    await tick();
    await tick();
    expect(made.length).toBe(after);
  });
});
