/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Tabs } from '@/shared/ui';

describe('Tabs — 폴더 탭 한 벌', () => {
  const html = renderToStaticMarkup(
    createElement(Tabs<string>, {
      items: [
        { id: 'a', label: '발급된 키' },
        { id: 'b', label: '대기 중인 요청', badge: 2 },
        { id: 'c', label: '시크릿룸', badge: 0 },
      ],
      value: 'b',
      onChange: () => {},
    }),
  );

  it('tablist 안에 탭마다 role=tab · 고른 탭만 aria-selected=true', () => {
    expect(html).toContain('role="tablist"');
    expect(html.match(/role="tab"/g)).toHaveLength(3);
    expect(html.match(/aria-selected="true"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-selected="true"[^>]*>대기 중인 요청<span[^>]*>2<\/span>/);
  });

  it('배지는 0 이면 안 그린다 — 탭 이름이 «시크릿룸0» 이 되지 않게', () => {
    expect(html).toMatch(/>시크릿룸<\/button>/);
  });
});

// 탭 줄은 shared/ui/Tabs 한 곳에서만 그린다 — 페이지마다 .tabs 를 다시 만들지 않게.
const SRC = join(process.cwd(), 'src');
const TABS_FILE = join('shared', 'ui', 'Tabs.tsx');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.(tsx|css)$/.test(name) ? [path] : [];
  });
}

it('role="tablist" · .tabs 는 shared/ui/Tabs 밖에 없다', () => {
  const found = files(SRC)
    .map((path) => relative(SRC, path).split(sep).join('/'))
    .filter((rel) => rel !== TABS_FILE.split(sep).join('/') && rel !== 'shared/ui/Tabs.module.css')
    .filter((rel) => {
      const text = readFileSync(join(SRC, rel), 'utf8');
      return rel.endsWith('.css') ? /^\.tabs\b/m.test(text) : /role="tablist"/.test(text);
    });
  expect(found).toEqual([]);
});
