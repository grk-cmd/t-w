import { INVITE_BULK_MAX } from '@/entities/invite';
import type { Grid } from '@/shared/sheet';

/** 한 파일 상한 — 넘으면 앞에서부터 이만큼만 읽는다(한 번에 만들 수 있는 코드 수와 같다). */
export const CODE_SHEET_MAX_ROWS = INVITE_BULK_MAX;
/** 결과 파일에 붙는 칸 머리 — 다시 올린 파일에서 이 칸을 찾아 이미 받은 줄을 건너뛴다. */
export const CODE_HEAD = '초대 코드';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMAIL_HEAD = /이메일|e-?mail|메일/i;
const NAME_HEAD = /닉네임|이름|별명|nick|name/i;
const CODE_HEAD_RE = /초대\s*코드/;

/** make 만 코드를 만든다. has = 이미 코드가 있는 줄(결과 파일을 다시 올린 경우). */
export type CodeRowStatus = 'make' | 'has' | 'noemail' | 'bademail' | 'dup';

export interface CodeRow {
  /** 파일의 줄 번호(1부터 · 머리 줄 포함). */
  line: number;
  email: string;
  name: string;
  /** 이 줄에 있는 코드 — 파일에 있던 것, 또는 이번에 만든 것. */
  code: string;
  st: CodeRowStatus;
  /** 같은 이메일이 먼저 나온 줄. */
  dupOf?: number;
}

export interface CodeSheet {
  hasHeader: boolean;
  emailCol: number;
  /** 닉네임 칸 — 없으면 -1. */
  nameCol: number;
  /** 파일에 이미 있던 «초대 코드» 칸 — 없으면 -1(결과 파일에서 새로 끼운다). */
  codeCol: number;
  rows: CodeRow[];
  /** 상한 때문에 뒤가 잘렸다. */
  cut: boolean;
}

const cell = (row: readonly string[] | undefined, i: number) => (i >= 0 ? (row?.[i] ?? '').trim() : '');
const isBlank = (row: readonly string[]) => row.every((c) => !c.trim());

/**
 * 시트 → 줄마다 «코드를 만들 줄인가». 머리 줄은 «이메일» · «닉네임» · «초대 코드» 낱말로 찾고,
 * 머리 줄이 없으면(첫 줄에 이메일이 있으면) 이메일처럼 생긴 칸이 가장 많은 열을 이메일로 본다.
 * 이메일 열을 못 찾으면 null. 빈 줄은 건너뛴다(결과 파일에는 그대로 남는다).
 */
export function mapCodeSheet(grid: Grid, options: { dupFirst: boolean }): CodeSheet | null {
  const first = grid.find((r) => !isBlank(r));
  if (!first) return null;
  const headLine = grid.indexOf(first);
  const hasHeader = !first.some((c) => EMAIL_RE.test(c.trim()));
  const find = (re: RegExp) => (hasHeader ? first.findIndex((c) => re.test(c)) : -1);

  let emailCol = find(EMAIL_HEAD);
  if (emailCol < 0) {
    const width = Math.max(...grid.map((r) => r.length));
    const hits = Array.from(
      { length: width },
      (_, i) => grid.filter((r) => EMAIL_RE.test(cell(r, i))).length,
    );
    const best = Math.max(0, ...hits);
    emailCol = best > 0 ? hits.indexOf(best) : -1;
  }
  if (emailCol < 0) return null;
  const nameCol = find(NAME_HEAD);
  const codeCol = find(CODE_HEAD_RE);

  const rows: CodeRow[] = [];
  const seen = new Map<string, number>();
  let cut = false;
  grid.forEach((r, i) => {
    if (isBlank(r) || (hasHeader && i === headLine)) return;
    if (rows.length >= CODE_SHEET_MAX_ROWS) {
      cut = true;
      return;
    }
    const line = i + 1;
    const email = cell(r, emailCol);
    const code = cell(r, codeCol);
    const base = { line, email, name: cell(r, nameCol), code };
    const key = email.toLowerCase();
    if (!email) rows.push({ ...base, st: 'noemail' });
    else if (!EMAIL_RE.test(email)) rows.push({ ...base, st: 'bademail' });
    else if (options.dupFirst && seen.has(key)) rows.push({ ...base, st: 'dup', dupOf: seen.get(key) });
    else rows.push({ ...base, st: code ? 'has' : 'make' });
    if (EMAIL_RE.test(email) && !seen.has(key)) seen.set(key, line);
  });
  return { hasHeader, emailCol, nameCol, codeCol, rows, cut };
}

/** 코드를 만들 줄만 — 만든 코드는 이 순서대로 붙인다. */
export const rowsToMake = (rows: readonly CodeRow[]) => rows.filter((r) => r.st === 'make');

/** 만든 코드를 «만들 줄» 에 앞에서부터 붙인다. 코드가 모자라면(멈춤 · 실패) 뒤 줄은 그대로 남는다. */
export function attachCodes(rows: readonly CodeRow[], codes: readonly string[]): CodeRow[] {
  let next = 0;
  return rows.map((r) => {
    if (r.st !== 'make' || next >= codes.length) return r;
    return { ...r, code: codes[next++], st: 'has' as const };
  });
}

/**
 * 결과 시트 — 원본 줄을 그대로 두고 «초대 코드» 칸만 채운다.
 * 칸이 이미 있으면 그 칸에, 없으면 이메일 · 닉네임 가운데 오른쪽 칸 바로 옆에 새 칸을 끼운다.
 */
export function codeResultGrid(grid: Grid, sheet: CodeSheet, rows: readonly CodeRow[]): Grid {
  const byLine = new Map(rows.map((r) => [r.line, r.code]));
  const insertAt = Math.max(sheet.emailCol, sheet.nameCol) + 1;
  const first = grid.find((r) => !isBlank(r));
  return grid.map((r, i) => {
    const isHead = sheet.hasHeader && r === first;
    const value = isHead ? CODE_HEAD : (byLine.get(i + 1) ?? '');
    const out = r.slice();
    if (sheet.codeCol >= 0) {
      while (out.length <= sheet.codeCol) out.push('');
      // 원본에 있던 값은 지우지 않는다(이번에 안 만든 줄 · 건너뛴 줄).
      if (value) out[sheet.codeCol] = value;
      return out;
    }
    while (out.length < insertAt) out.push('');
    out.splice(insertAt, 0, isBlank(r) ? '' : value);
    return out;
  });
}

/** 결과 파일 이름 — 원본 이름 뒤에 붙인다. */
export const codeFileName = (source: string) =>
  `${source.replace(/\.(xlsx|csv)$/i, '') || '초대코드'}_초대코드.xlsx`;

/** 양식 — 머리 줄과 보기 한 줄. */
export const CODE_TEMPLATE: Grid = [
  ['이메일', '닉네임'],
  ['friend@example.com', '고로케'],
];
