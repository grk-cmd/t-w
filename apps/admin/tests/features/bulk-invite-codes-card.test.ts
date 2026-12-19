// @vitest-environment jsdom
// 카드를 실제로 붙여 본다 — 화면을 떠날 때 아직 못 받은 코드를 결과 파일로 내려 주는지(포트 · 파일 읽기 쓰기만 가짜).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BulkInviteCodesCard, CODE_HEAD } from '@/features/user/grant-invites';
import type { ManyCodesOpts, ManyCodesResult } from '@/features/user/grant-invites/api';
import type { Grid } from '@/shared/sheet';

const tick = () => new Promise((r) => setTimeout(r, 0));
const port = { createManyCodes: vi.fn() };
const written: Grid[] = [];
const downloads: string[] = [];
let source: Grid = [];

vi.mock('@/features/user/grant-invites/api', () => ({ useGrantInvitesPort: () => port }));
vi.mock('@/shared/sheet', async (original) => ({
  ...(await original<typeof import('@/shared/sheet')>()),
  readSheetFile: async () => source,
  writeXlsx: async (grid: Grid) => {
    written.push(grid);
    return new Uint8Array();
  },
  downloadBytes: (_bytes: Uint8Array, name: string) => {
    downloads.push(name);
  },
}));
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

/** 묶음 하나(2개)마다 한 박자 쉬는 가짜 포트 — 멈춤은 묶음 사이에서만 본다(진짜 포트와 같다). */
const slowPort = async (n: number, opts: ManyCodesOpts = {}): Promise<ManyCodesResult> => {
  const codes: string[] = [];
  while (codes.length < n) {
    if (opts.shouldStop?.()) return { codes, stopped: true };
    await tick();
    const batch = Array.from(
      { length: Math.min(2, n - codes.length) },
      (_, i) => `INVT-${codes.length + i + 1}`,
    );
    codes.push(...batch);
    opts.onCodes?.(batch);
  }
  return { codes, stopped: false };
};

const people = (n: number): Grid => [
  ['이메일', '닉네임'],
  ...Array.from({ length: n }, (_, i) => [`u${i + 1}@x.com`, `닉${i + 1}`]),
];

async function mount(grid: Grid) {
  source = grid;
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  act(() =>
    root.render(
      createElement(QueryClientProvider, { client: new QueryClient() }, createElement(BulkInviteCodesCard)),
    ),
  );
  const input = host.querySelector<HTMLInputElement>('input[type=file]')!;
  Object.defineProperty(input, 'files', { value: [new File(['x'], '명단.xlsx')], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
  });
  const button = (text: string) =>
    [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(text));
  return { host, button, unmount: () => act(() => root.unmount()) };
}

const codeColumn = (grid: Grid) => grid.slice(1).map((r) => r[2]);

describe('초대 코드 일괄 카드 — 화면을 떠날 때', () => {
  beforeEach(() => {
    written.length = 0;
    downloads.length = 0;
    port.createManyCodes.mockReset().mockImplementation(slowPort);
    vi.stubGlobal('confirm', () => true);
  });

  it('만드는 중에 떠나면 멈추고, 진행 중이던 묶음까지 받은 코드를 줄 순서대로 결과 파일로 내려 준다', async () => {
    // 첫 묶음을 알린 뒤 둘째 묶음을 «만드는 중» 에 붙잡아 둔다 — 떠난 뒤에 풀어 그 묶음이 그때 끝나게 한다(박자에 기대지 않는다).
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    port.createManyCodes.mockImplementation(
      async (_n: number, opts: ManyCodesOpts = {}): Promise<ManyCodesResult> => {
        const codes = ['INVT-1', 'INVT-2'];
        opts.onCodes?.(codes.slice());
        await held;
        codes.push('INVT-3', 'INVT-4');
        opts.onCodes?.(['INVT-3', 'INVT-4']);
        return { codes, stopped: opts.shouldStop?.() ?? false };
      },
    );
    const card = await mount(people(20));
    expect(card.button('20개 만들기')).toBeTruthy();
    await act(async () => {
      card.button('20개 만들기')!.click();
      await tick();
    });
    card.unmount();
    await tick();
    expect(downloads).toEqual([]); // 진행 중인 묶음이 끝나기를 기다린다
    release();
    const result = (await port.createManyCodes.mock.results[0].value) as ManyCodesResult;
    await tick();
    expect(result.stopped).toBe(true); // 떠나면서 멈춤 신호가 켜졌다
    expect(downloads).toEqual(['명단_초대코드.xlsx']);
    expect(written[0][0]).toEqual(['이메일', '닉네임', CODE_HEAD]);
    // 떠난 뒤에 끝난 묶음까지 — 만든 코드 전부가 앞줄부터 붙고 나머지는 빈 칸
    expect(codeColumn(written[0])).toEqual([
      'INVT-1',
      'INVT-2',
      'INVT-3',
      'INVT-4',
      ...Array.from({ length: 16 }, () => ''),
    ]);
  });

  it('결과 파일을 받은 뒤 · 코드를 하나도 안 만들었을 때 떠나면 내려 주지 않는다', async () => {
    const idle = await mount(people(4));
    idle.unmount();
    await tick();
    expect(downloads).toEqual([]);

    const card = await mount(people(4));
    await act(async () => {
      card.button('4개 만들기')!.click();
      await tick();
      await port.createManyCodes.mock.results[0].value;
      await tick();
    });
    await act(async () => {
      card.button('결과 파일 받기')!.click();
      await tick();
    });
    expect(downloads).toHaveLength(1);
    expect(codeColumn(written[0])).toEqual(['INVT-1', 'INVT-2', 'INVT-3', 'INVT-4']);
    card.unmount();
    await tick();
    expect(downloads).toHaveLength(1);
  });

  it('다 만들고 아직 안 받은 채 떠나면 내려 준다', async () => {
    const card = await mount(people(4));
    await act(async () => {
      card.button('4개 만들기')!.click();
      await tick();
      await port.createManyCodes.mock.results[0].value;
      await tick();
    });
    expect(downloads).toEqual([]);
    card.unmount();
    await tick();
    expect(downloads).toHaveLength(1);
    expect(codeColumn(written[0])).toEqual(['INVT-1', 'INVT-2', 'INVT-3', 'INVT-4']);
  });
});
