import { describe, expect, it } from 'vitest';
import { fetchReleaseDownloads, isRateLimited, latestDownloads, parseReleases } from '@/entities/release';

const gh = (tag: string, publishedAt: string, extra: object = {}) => ({
  tag_name: tag,
  published_at: publishedAt,
  draft: false,
  prerelease: false,
  body: '긴 릴리스 노트',
  assets: [{ name: 'latest.yml', download_count: 1, size: 1 }],
  ...extra,
});

describe('GitHub 릴리스', () => {
  it('정식만 최근 순으로 5개 — 초안 · 베타는 뺀다', () => {
    const raw = [
      gh('v0.10.3-beta.1', '2026-10-04T00:00:00Z', { prerelease: true }),
      gh('v0.10.3', '2026-10-05T00:00:00Z', { draft: true }),
      ...['0.9.0', '0.9.1', '0.9.2', '0.9.3'].map((v, i) => gh(`v${v}`, `2026-0${i + 1}-01T00:00:00Z`)),
      gh('v0.10.2', '2026-10-01T00:00:00Z'),
    ];
    const rows = latestDownloads(parseReleases(raw));
    expect(rows.map((r) => r.version)).toEqual(['0.10.2', '0.9.3', '0.9.2', '0.9.1', '0.9.0']);
    expect(rows[0]).toEqual({ version: '0.10.2', publishedAt: Date.parse('2026-10-01T00:00:00Z') });
  });

  it('응답에서 쓰는 필드만 고르고, 모양이 다른 항목은 버린다', () => {
    expect(parseReleases({ message: 'Not Found' })).toEqual([]);
    expect(parseReleases([null, { name: '태그 없음' }, gh('v1.0.0', 'bad-date')])).toEqual([
      { tag: 'v1.0.0', publishedAt: null, draft: false, prerelease: false },
    ]);
  });

  it('403 · 429 는 요청 한도로, 그 밖의 실패는 그냥 실패로 본다', async () => {
    const reply = (status: number, body: unknown = []) =>
      (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;
    const failed = async (status: number) => fetchReleaseDownloads(reply(status)).catch((e: unknown) => e);
    expect(isRateLimited(await failed(403))).toBe(true);
    expect(isRateLimited(await failed(429))).toBe(true);
    expect(isRateLimited(await failed(500))).toBe(false);
    expect(await fetchReleaseDownloads(reply(200, [gh('v1.0.0', '2026-01-01T00:00:00Z')]))).toHaveLength(1);
  });
});
