import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { prerenderAll } from '@/app/entry-server';
import { LANGS, messagesFor } from '@/shared/i18n';

/** 화면 글에는 줄표(— · –)를 쓰지 않는다(우리 글 규격). 마침표 · 쉼표 · 쌍점 · 두 문장으로 쓴다. 주석은 보지 않는다. */
const DASH = /[—–]/;

/** 글 한 벌 안의 모든 글(묶음 · 목록 안까지)을 [자리, 글] 로 */
function strings(v: unknown, at: string): [string, string][] {
  if (typeof v === 'string') return [[at, v]];
  if (Array.isArray(v)) return v.flatMap((x, i) => strings(x, `${at}[${i}]`));
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => strings(x, `${at}.${k}`));
  return [];
}

const SRC = fileURLToPath(new URL('../src', import.meta.url));
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? files(join(dir, e.name))
      : /\.tsx?$/.test(e.name) && !e.name.endsWith('.d.ts')
        ? [join(dir, e.name)]
        : [],
  );

/** console.* 에 넘기는 글 · new Error(...) 글은 화면에 나오지 않는다(개발 기록 · 빌드 실패) */
function notShown(n: ts.Node): boolean {
  for (let p = n.parent; p; p = p.parent) {
    if (
      ts.isCallExpression(p) &&
      ts.isPropertyAccessExpression(p.expression) &&
      p.expression.expression.getText() === 'console'
    )
      return true;
    if (ts.isNewExpression(p) && p.expression.getText() === 'Error') return true;
  }
  return false;
}

describe('화면 글에 줄표가 없다', () => {
  it('언어마다 글 한 벌(제목 · 설명 meta 포함)', () => {
    for (const lang of LANGS) {
      const bad = strings(messagesFor(lang), lang).filter(([, s]) => DASH.test(s));
      expect(bad, lang).toEqual([]);
    }
  });

  it('미리 그린 페이지(글 · 속성 · head) — 주석 · 스크립트는 빼고', () => {
    const template = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    for (const [file, html] of prerenderAll(template)) {
      const shown = html
        .replace(/<!--[^]*?-->/g, '')
        .replace(/<script\b[^]*?<\/script>/g, '')
        .replace(/<style\b[^]*?<\/style>/g, '');
      expect(shown.match(new RegExp(`.{0,40}${DASH.source}.{0,40}`, 'g')), file).toBeNull();
    }
  });

  it('화면 코드(.ts · .tsx)의 글 · JSX 글 — 주석은 빼고', () => {
    const bad: string[] = [];
    for (const f of files(SRC)) {
      const sf = ts.createSourceFile(
        f,
        readFileSync(f, 'utf8'),
        ts.ScriptTarget.Latest,
        true,
        f.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
      );
      const visit = (n: ts.Node): void => {
        const text =
          ts.isStringLiteral(n) ||
          ts.isNoSubstitutionTemplateLiteral(n) ||
          ts.isTemplateLiteralToken(n) ||
          ts.isJsxText(n)
            ? n.text
            : null;
        if (text !== null && DASH.test(text) && !notShown(n))
          bad.push(
            `${f.slice(SRC.length + 1)}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1} ${text}`,
          );
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
    expect(bad).toEqual([]);
  });
});
