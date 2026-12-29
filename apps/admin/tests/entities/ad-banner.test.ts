import { describe, expect, it } from 'vitest';
import { buildSlides, isPreviewable, slideProblem, toSlides } from '@/entities/ad-banner';
import { isPortError } from '@/shared/api';
import { getAdBanner, saveAdBanner } from '@/entities/ad-banner/api/firebase';
import { fakeDb, withoutAudits } from '../shared/fakeDb';

describe('광고 배너', () => {
  it('DB 값: 배열이 아니면 없음, 이미지 없는 장은 뺀다', async () => {
    expect(toSlides(null)).toEqual([]);
    expect(toSlides({ img: 'https://a' })).toEqual([]);
    expect(
      toSlides([
        { img: 'https://a', ad: false },
        null,
        { link: 'https://b' },
        { img: 'https://c', ad: true },
      ]),
    ).toEqual([
      { img: 'https://a', link: '', ad: false },
      { img: 'https://c', link: '', ad: true },
    ]);
    const { db } = fakeDb({ 'catalog/adBanner': [{ img: 'https://a', link: 'https://l', ad: true }] });
    expect(await getAdBanner(db)).toEqual([{ img: 'https://a', link: 'https://l', ad: true }]);
  });

  it('DB 값: 광고 여부가 없거나 boolean 이 아니면 «광고 아님» 으로 짐작하지 않고 읽기 실패', async () => {
    for (const ad of [undefined, null, 'true', 1]) {
      const error = (() => {
        try {
          toSlides([{ img: 'https://a', ad }]);
          return null;
        } catch (e) {
          return e;
        }
      })();
      expect(isPortError(error, 'invalid')).toBe(true);
    }
    const { db } = fakeDb({ 'catalog/adBanner': [{ img: 'https://a', link: '' }] });
    const error = await getAdBanner(db).catch((e: unknown) => e);
    expect(isPortError(error, 'invalid')).toBe(true);
  });

  it('입력 → 배열: 공백 자르고 이미지 빈 칸은 건너뛰고 3장까지', () => {
    expect(
      buildSlides([
        { img: '', link: 'https://x', ad: true },
        { img: ' https://a ', link: ' ', ad: true },
        { img: 'https://b', link: 'https://l', ad: false },
        { img: 'https://c', link: '', ad: true },
      ]),
    ).toEqual([
      { img: 'https://a', link: '', ad: true },
      { img: 'https://b', link: 'https://l', ad: false },
      { img: 'https://c', link: '', ad: true },
    ]);
  });

  it('입력 검사: 이미지는 https, 링크는 비우거나 http(s)', () => {
    expect(slideProblem({ img: 'https://a/b.png', link: '', ad: true })).toBeNull();
    expect(slideProblem({ img: 'https://a/b.png', link: 'http://shop', ad: true })).toBeNull();
    expect(slideProblem({ img: 'http://a/b.png', link: '', ad: true })).not.toBeNull();
    expect(slideProblem({ img: 'https://a/b.png', link: 'javascript:alert(1)', ad: true })).not.toBeNull();
    expect(isPreviewable(' https://a/b.png ')).toBe(true);
    expect(isPreviewable('data:image/png;base64,xx')).toBe(false);
  });

  it('배열을 통째로 쓴다 — 앱과 같은 모양', async () => {
    const { db, writes } = fakeDb();
    await saveAdBanner(db, [{ img: 'https://a', link: '', ad: true }]);
    expect(withoutAudits(writes)).toEqual([
      ['commit', 'catalog/adBanner', [{ img: 'https://a', link: '', ad: true }]],
    ]);
  });
});
