import { describe, expect, it } from 'vitest';
import {
  attachCodes,
  CODE_HEAD,
  CODE_SHEET_MAX_ROWS,
  codeFileName,
  codeResultGrid,
  mapCodeSheet,
  rowsToMake,
} from '@/features/user/grant-invites';
import { createManyInviteCodes } from '@/features/user/grant-invites/api/firebase';
import { createServerGrantInvitesPort } from '@/features/user/grant-invites/api/server';
import { ApiError } from '@/shared/api';
import { fakeApiOf } from '../shared/fakeApi';
import { fakeDb, withoutAudits } from '../shared/fakeDb';

const DUP = { dupFirst: true };
const st = (grid: string[][], options = DUP) => mapCodeSheet(grid, options)!.rows.map((r) => r.st);

describe('초대 코드 엑셀 — 시트 읽기', () => {
  it('머리 줄의 «이메일» · «닉네임» 으로 칸을 찾고 줄마다 만들 줄로 본다', () => {
    const sheet = mapCodeSheet(
      [
        ['번호', '닉네임', '이메일'],
        ['1', '고로케', 'a@x.com'],
        ['2', '파니니', 'b@x.com'],
      ],
      DUP,
    )!;
    expect(sheet).toMatchObject({
      hasHeader: true,
      headLine: 0,
      emailCol: 2,
      nameCol: 1,
      codeCol: -1,
      cut: false,
    });
    expect(sheet.rows).toEqual([
      { line: 2, email: 'a@x.com', name: '고로케', code: '', st: 'make' },
      { line: 3, email: 'b@x.com', name: '파니니', code: '', st: 'make' },
    ]);
  });

  it('머리 줄이 없으면 이메일처럼 생긴 칸이 가장 많은 열을 이메일로 본다(닉네임 칸은 모른다)', () => {
    const sheet = mapCodeSheet(
      [
        ['고로케', 'a@x.com'],
        ['파니니', 'b@x.com'],
      ],
      DUP,
    )!;
    expect(sheet).toMatchObject({ hasHeader: false, emailCol: 1, nameCol: -1 });
    expect(sheet.rows.map((r) => r.line)).toEqual([1, 2]);
  });

  it('이메일 열이 없거나 빈 시트면 null', () => {
    expect(mapCodeSheet([['이름'], ['고로케']], DUP)).toBeNull();
    expect(mapCodeSheet([], DUP)).toBeNull();
    expect(mapCodeSheet([['', ' ']], DUP)).toBeNull();
  });

  it('빈 이메일 · 모양이 아닌 이메일 · 빈 줄 · 같은 이메일(대소문자 무시)은 만들지 않는다', () => {
    const grid = [
      ['이메일', '닉네임'],
      ['a@x.com', '가'],
      ['', '나'],
      ['', ''],
      ['a.x.com', '다'],
      ['A@X.com', '라'],
      [' b@x.com ', '마'],
    ];
    const sheet = mapCodeSheet(grid, DUP)!;
    expect(sheet.rows.map((r) => [r.line, r.st])).toEqual([
      [2, 'make'],
      [3, 'noemail'],
      [5, 'bademail'],
      [6, 'dup'],
      [7, 'make'],
    ]);
    expect(sheet.rows[3].dupOf).toBe(2);
    expect(sheet.rows[4].email).toBe('b@x.com');
    // 같은 이메일도 만들기로 하면 줄마다 하나씩
    expect(st(grid, { dupFirst: false })).toEqual(['make', 'noemail', 'bademail', 'make', 'make']);
  });

  it('«초대 코드» 칸이 이미 찬 줄은 건너뛴다(결과 파일을 다시 올려 이어 만들기)', () => {
    const sheet = mapCodeSheet(
      [
        ['이메일', '닉네임', '초대 코드'],
        ['a@x.com', '가', 'INVT-AAAA-AAAA'],
        ['b@x.com', '나', ''],
      ],
      DUP,
    )!;
    expect(sheet.codeCol).toBe(2);
    expect(sheet.rows.map((r) => [r.st, r.code])).toEqual([
      ['has', 'INVT-AAAA-AAAA'],
      ['make', ''],
    ]);
    expect(rowsToMake(sheet.rows).map((r) => r.line)).toEqual([3]);
  });

  it('맨 위 제목 줄은 건너뛰고, 이메일이 처음 나오는 줄 바로 위를 머리 줄로 본다', () => {
    const sheet = mapCodeSheet(
      [['2026 후원자 명단'], [], ['닉네임', '이메일'], ['가', 'a@x.com'], ['나', 'b@x.com']],
      DUP,
    )!;
    expect(sheet).toMatchObject({ hasHeader: true, headLine: 2, emailCol: 1, nameCol: 0 });
    expect(sheet.rows.map((r) => [r.line, r.st, r.name])).toEqual([
      [4, 'make', '가'],
      [5, 'make', '나'],
    ]);
  });

  it('«메일» 이 든 머리 칸이 여럿이면 이메일이 가장 많은 칸을 고른다', () => {
    const sheet = mapCodeSheet(
      [
        ['메일 수신', '이메일', '닉네임'],
        ['Y', 'a@x.com', '가'],
        ['N', 'b@x.com', '나'],
      ],
      DUP,
    )!;
    expect(sheet.emailCol).toBe(1);
    expect(
      st([
        ['메일 수신', '이메일'],
        ['Y', 'a@x.com'],
      ]),
    ).toEqual(['make']);
  });

  it('머리 줄 없는 결과 파일을 다시 올려도 코드 칸을 알아보고 이미 받은 줄은 건너뛴다', () => {
    const g = [
      ['가', 'a@x.com'],
      ['나', 'b@x.com'],
      ['다', 'c@x.com'],
    ];
    const s1 = mapCodeSheet(g, DUP)!;
    expect(s1).toMatchObject({ hasHeader: false, headLine: -1, codeCol: -1 });
    const first = codeResultGrid(g, s1, attachCodes(s1.rows, ['INVT-AAAA-AAAA', 'INVT-BBBB-BBBB']));
    const s2 = mapCodeSheet(first, DUP)!;
    expect(s2.codeCol).toBe(2);
    expect(s2.rows.map((r) => r.st)).toEqual(['has', 'has', 'make']);
    expect(codeResultGrid(first, s2, attachCodes(s2.rows, ['INVT-CCCC-CCCC']))).toEqual([
      ['가', 'a@x.com', 'INVT-AAAA-AAAA'],
      ['나', 'b@x.com', 'INVT-BBBB-BBBB'],
      ['다', 'c@x.com', 'INVT-CCCC-CCCC'],
    ]);
  });

  it('머리 줄이 있으면 값으로 코드 칸을 찾지 않는다 — 메모 칸에 코드 한 칸이 섞여도 줄이 빠지지 않는다', () => {
    const g = [
      ['이메일', '닉네임', '메모'],
      ['a@x.com', '가', 'JK7P(6)'],
      ['b@x.com', '나', 'INVT-ABCD-EFGH'],
      ['c@x.com', '다', '-'],
    ];
    const sheet = mapCodeSheet(g, DUP)!;
    expect(sheet.codeCol).toBe(-1);
    expect(sheet.rows.map((r) => r.st)).toEqual(['make', 'make', 'make']);
    // 결과 파일에서 «메모» 머리와 값은 그대로 · 코드 칸은 닉네임 옆에 새로
    expect(codeResultGrid(g, sheet, attachCodes(sheet.rows, ['C1', 'C2', 'C3']))[0]).toEqual([
      '이메일',
      '닉네임',
      CODE_HEAD,
      '메모',
    ]);
  });

  it('머리 줄이 있으면 머리가 빈 열에 코드 한 칸만 있어도 코드 칸으로 보지 않는다', () => {
    const sheet = mapCodeSheet(
      [
        ['이메일', '닉네임', ''],
        ['a@x.com', '가', 'INVT-ABCD-EFGH'],
        ['b@x.com', '나', ''],
      ],
      DUP,
    )!;
    expect([sheet.hasHeader, sheet.codeCol]).toEqual([true, -1]);
    expect(sheet.rows.map((r) => r.st)).toEqual(['make', 'make']);
  });

  it('머리 줄 없는 파일도 찬 칸이 모두 코드 모양인 열만 코드 칸으로 본다', () => {
    const mixed = mapCodeSheet(
      [
        ['a@x.com', 'INVT-ABCD-EFGH'],
        ['b@x.com', '메모'],
      ],
      DUP,
    )!;
    expect([mixed.codeCol, mixed.rows.map((r) => r.st)]).toEqual([-1, ['make', 'make']]);
    const pure = mapCodeSheet(
      [
        ['a@x.com', 'INVT-ABCD-EFGH'],
        ['b@x.com', ''],
      ],
      DUP,
    )!;
    expect([pure.codeCol, pure.rows.map((r) => r.st)]).toEqual([1, ['has', 'make']]);
  });

  it('이메일이 하나도 없는 파일은 첫 줄을 머리 줄로 보고 줄마다 까닭을 보인다', () => {
    expect(
      st([
        ['이메일', '닉네임'],
        ['', '가'],
        ['없음', '나'],
      ]),
    ).toEqual(['noemail', 'bademail']);
    expect(mapCodeSheet([['이메일', '닉네임']], DUP)!.rows).toEqual([]);
  });

  it(`상한 ${CODE_SHEET_MAX_ROWS}줄 — 넘으면 앞에서부터만 읽고 잘렸다고 알린다`, () => {
    const rows = (n: number) => [['이메일'], ...Array.from({ length: n }, (_, i) => [`u${i}@x.com`])];
    const at = mapCodeSheet(rows(CODE_SHEET_MAX_ROWS), DUP)!;
    expect([at.rows.length, at.cut]).toEqual([CODE_SHEET_MAX_ROWS, false]);
    const over = mapCodeSheet(rows(CODE_SHEET_MAX_ROWS + 1), DUP)!;
    expect([over.rows.length, over.cut]).toEqual([CODE_SHEET_MAX_ROWS, true]);
  });
});

describe('초대 코드 엑셀 — 코드 붙이기 · 결과 파일', () => {
  const grid = [
    ['이메일', '닉네임', '비고'],
    ['a@x.com', '가', 'x'],
    ['', '나', ''],
    ['b@x.com', '다', 'y'],
    ['c@x.com', '라', ''],
  ];
  const sheet = mapCodeSheet(grid, DUP)!;

  it('만든 코드는 «만들 줄» 에 앞에서부터 붙고, 모자라면 뒤 줄은 만들 줄로 남는다', () => {
    const rows = attachCodes(sheet.rows, ['C1', 'C2']);
    expect(rows.map((r) => [r.line, r.st, r.code])).toEqual([
      [2, 'has', 'C1'],
      [3, 'noemail', ''],
      [4, 'has', 'C2'],
      [5, 'make', ''],
    ]);
    expect(attachCodes(sheet.rows, []).map((r) => r.code)).toEqual(['', '', '', '']);
  });

  it('결과는 원본 줄 그대로 · 이메일 · 닉네임 바로 옆에 «초대 코드» 칸을 끼운다', () => {
    const out = codeResultGrid(grid, sheet, attachCodes(sheet.rows, ['C1', 'C2', 'C3']));
    expect(out).toEqual([
      ['이메일', '닉네임', CODE_HEAD, '비고'],
      ['a@x.com', '가', 'C1', 'x'],
      ['', '나', '', ''],
      ['b@x.com', '다', 'C2', 'y'],
      ['c@x.com', '라', 'C3', ''],
    ]);
    // 원본은 건드리지 않는다
    expect(grid[0]).toEqual(['이메일', '닉네임', '비고']);
  });

  it('닉네임이 이메일보다 왼쪽이면 이메일 옆에 · 칸이 모자란 줄은 채워서 끼운다', () => {
    const g = [['닉네임', '이메일'], ['가', 'a@x.com'], ['나']];
    const s = mapCodeSheet(g, DUP)!;
    expect(codeResultGrid(g, s, attachCodes(s.rows, ['C1']))).toEqual([
      ['닉네임', '이메일', CODE_HEAD],
      ['가', 'a@x.com', 'C1'],
      ['나', '', ''],
    ]);
  });

  it('«초대 코드» 칸이 이미 있으면 그 칸에 채우고 있던 코드는 지우지 않는다', () => {
    const g = [
      ['이메일', '초대 코드', '닉네임'],
      ['a@x.com', 'OLD', '가'],
      ['b@x.com', '', '나'],
    ];
    const s = mapCodeSheet(g, DUP)!;
    expect(codeResultGrid(g, s, attachCodes(s.rows, ['NEW']))).toEqual([
      ['이메일', '초대 코드', '닉네임'],
      ['a@x.com', 'OLD', '가'],
      ['b@x.com', 'NEW', '나'],
    ]);
  });

  it('머리 줄이 없으면 머리 글자를 넣지 않고 칸만 끼운다', () => {
    const g = [['가', 'a@x.com']];
    const s = mapCodeSheet(g, DUP)!;
    expect(codeResultGrid(g, s, attachCodes(s.rows, ['C1']))).toEqual([['가', 'a@x.com', 'C1']]);
  });

  it('제목 줄이 있는 파일 — «초대 코드» 머리 글자는 머리 줄에 붙고 제목 줄은 그대로', () => {
    const g = [['후원자 명단'], ['이메일', '닉네임'], ['a@x.com', '가']];
    const s = mapCodeSheet(g, DUP)!;
    expect(codeResultGrid(g, s, attachCodes(s.rows, ['C1']))).toEqual([
      ['후원자 명단', '', ''],
      ['이메일', '닉네임', CODE_HEAD],
      ['a@x.com', '가', 'C1'],
    ]);
  });

  it('결과 파일 이름', () => {
    expect(codeFileName('명단.xlsx')).toBe('명단_초대코드.xlsx');
    expect(codeFileName('list.CSV')).toBe('list_초대코드.xlsx');
    expect(codeFileName('.xlsx')).toBe('초대코드_초대코드.xlsx');
  });
});

describe('초대 코드 많이 만들기 — Firebase 판', () => {
  it('하나씩 만들어 묶음(10개)마다 알리고 기록은 끝에 한 줄', async () => {
    const { db, writes } = fakeDb();
    const batches: number[] = [];
    const r = await createManyInviteCodes(db, 23, { onCodes: (c) => batches.push(c.length) });
    expect(r.stopped).toBe(false);
    expect(new Set(r.codes).size).toBe(23);
    expect(batches).toEqual([10, 10, 3]);
    expect(withoutAudits(writes)).toHaveLength(23);
    expect(writes.length - withoutAudits(writes).length).toBe(1);
  });

  it('멈추면 그 묶음까지만 만들고 돌려준다', async () => {
    const { db, writes } = fakeDb();
    let made = 0;
    const r = await createManyInviteCodes(db, 50, {
      onCodes: (c) => (made += c.length),
      shouldStop: () => made >= 20,
    });
    expect([r.stopped, r.codes.length]).toEqual([true, 20]);
    expect(withoutAudits(writes)).toHaveLength(20);
  });

  it('도중에 실패하면 던지되 그때까지 만든 코드는 알리고 기록도 남긴다', async () => {
    const { db, writes } = fakeDb();
    let n = 0;
    const tx = db.transaction;
    db.transaction = (path, change) => (++n > 13 ? Promise.reject(new Error('끊김')) : tx(path, change));
    const got: string[] = [];
    await expect(createManyInviteCodes(db, 30, { onCodes: (c) => got.push(...c) })).rejects.toThrow('끊김');
    expect(got).toHaveLength(13);
    expect(withoutAudits(writes)).toHaveLength(13);
    expect(writes.length - withoutAudits(writes).length).toBe(1);
  });

  it('범위 밖 개수는 쓰기 전에 막는다', async () => {
    const { db, writes } = fakeDb();
    for (const n of [0, -1, 1.5, CODE_SHEET_MAX_ROWS + 1])
      await expect(createManyInviteCodes(db, n)).rejects.toThrow();
    expect(writes).toHaveLength(0);
  });
});

describe('초대 코드 많이 만들기 — API 판', () => {
  const INVITES = 'POST /v2/admin/invites';
  let seq = 0;
  const answer = (c: { body?: unknown }) => {
    const count = (c.body as { count: number }).count;
    const codes = Array.from({ length: count }, () => `INVT-${++seq}`);
    return { code: codes[0], codes };
  };

  it('한 요청에 10개씩 나눠 보내고 요청마다 번호가 다르다', async () => {
    const s = fakeApiOf({ [INVITES]: answer });
    const batches: number[] = [];
    const r = await createServerGrantInvitesPort(s.api).createManyCodes(23, {
      onCodes: (c) => batches.push(c.length),
    });
    expect([r.stopped, r.codes.length, new Set(r.codes).size]).toEqual([false, 23, 23]);
    expect(batches).toEqual([10, 10, 3]);
    expect(s.calls.map((c) => (c.body as { count: number }).count)).toEqual([10, 10, 3]);
    const ids = s.calls.map((c) => (c.body as { requestId: string }).requestId);
    expect(new Set(ids).size).toBe(3);
  });

  it('멈추면 그때까지 만든 것만', async () => {
    const s = fakeApiOf({ [INVITES]: answer });
    let made = 0;
    const r = await createServerGrantInvitesPort(s.api).createManyCodes(50, {
      onCodes: (c) => (made += c.length),
      shouldStop: () => made >= 20,
    });
    expect([r.stopped, r.codes.length, s.calls.length]).toEqual([true, 20, 2]);
  });

  it('서버가 거절하면 던지고 앞 묶음은 이미 알렸다', async () => {
    let n = 0;
    const s = fakeApiOf({
      [INVITES]: (c) => {
        if (++n > 1) throw new ApiError('request', 500, 'INTERNAL', '서버 오류');
        return answer(c);
      },
    });
    const got: string[] = [];
    await expect(
      createServerGrantInvitesPort(s.api).createManyCodes(30, { onCodes: (c) => got.push(...c) }),
    ).rejects.toThrow();
    expect(got).toHaveLength(10);
  });

  it('서버에 닿지 못해 끊기면 다음에 같은 묶음을 같은 요청 번호로 다시 보낸다(두 번 만들어지지 않게)', async () => {
    let n = 0;
    const s = fakeApiOf({
      [INVITES]: (c) => {
        if (++n === 2) throw new ApiError('unavailable', 0, 'NETWORK', '닿지 못함');
        return answer(c);
      },
    });
    const port = createServerGrantInvitesPort(s.api);
    await expect(port.createManyCodes(20)).rejects.toThrow();
    await port.createManyCodes(10);
    const ids = s.calls.map((c) => (c.body as { requestId: string }).requestId);
    expect(ids).toHaveLength(3);
    expect(ids[2]).toBe(ids[1]);
    expect(ids[1]).not.toBe(ids[0]);
  });

  it('범위 밖 개수는 보내지 않는다', async () => {
    const s = fakeApiOf({ [INVITES]: answer });
    const port = createServerGrantInvitesPort(s.api);
    for (const n of [0, 2.5, CODE_SHEET_MAX_ROWS + 1])
      await expect(port.createManyCodes(n)).rejects.toThrow();
    expect(s.calls).toHaveLength(0);
  });
});
