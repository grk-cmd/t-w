// apps/desktop/package.json 의 build.publish(github owner/repo) 와 같은 값 — 앱이 이 저장소에서 업데이트를 받는다.
// 웹 관리자는 앱 파일을 import 하지 않으므로 여기 한 곳에 옮겨 적는다. 저장소를 옮기면 같이 고친다.
const RELEASE_REPO = 'grk-cmd/t-w';
export const RELEASES_URL = `https://api.github.com/repos/${RELEASE_REPO}/releases`;
export const RELEASES_SHOWN = 5;
// 베타(prerelease)가 정식 사이에 여럿 끼어도 정식 5개를 채울 만큼 받는다.
export const RELEASES_FETCHED = 30;

/** GitHub 응답에서 쓰는 필드만 골라 둔 릴리스. */
export interface Release {
  tag: string;
  publishedAt: number | null;
  draft: boolean;
  prerelease: boolean;
}

/** 공개된 정식 릴리스 한 판(판 이름 · 공개 시각) — 최소 버전 카드 · 내려받기 카드 · 할 일 화면이 판 이름(version)을 쓴다. */
export interface PublishedRelease {
  version: string;
  publishedAt: number | null;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** 응답(unknown) → Release[]. 모양이 다른 항목은 버린다. */
export function parseReleases(raw: unknown): Release[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isRecord).flatMap((r) => {
    if (typeof r.tag_name !== 'string') return [];
    const published = typeof r.published_at === 'string' ? Date.parse(r.published_at) : NaN;
    return [
      {
        tag: r.tag_name,
        publishedAt: Number.isNaN(published) ? null : published,
        draft: r.draft === true,
        prerelease: r.prerelease === true,
      },
    ];
  });
}

function toPublishedRelease(release: Release): PublishedRelease {
  return { version: release.tag.replace(/^v/, ''), publishedAt: release.publishedAt };
}

/** 정식 릴리스만(초안 · 베타 제외) 최근 순으로 limit 개. */
export function latestReleases(releases: Release[], limit = RELEASES_SHOWN): PublishedRelease[] {
  return releases
    .filter((r) => !r.draft && !r.prerelease)
    .sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0))
    .slice(0, limit)
    .map(toPublishedRelease);
}
