import { expect, test } from './fixtures';
import { dbGet } from './support/emulator';
import { card, openMenu } from './support/ui';

test('광고 배너 — 이미지가 있는 칸만 배열로 통째로 저장한다', async ({ page, seed }) => {
  await seed({
    catalog: { adBanner: [{ img: 'https://ads.example/old.png', link: 'https://old.example', ad: false }] },
  });
  await openMenu(page, 'settings');
  // 광고 배너는 설정 화면의 따로 된 탭이다 — 처음엔 설정 탭이 열려 있다.
  const banner = card(page, '광고 배너');
  await expect(page.locator('section.card', { hasText: '광고 배너' })).toBeHidden();
  await page.getByRole('tab', { name: '광고 배너' }).click();
  const imgs = banner.getByPlaceholder('이미지 주소 (https)');
  const links = banner.getByPlaceholder('링크 (선택)');
  await expect(imgs.nth(0)).toHaveValue('https://ads.example/old.png');

  await imgs.nth(2).fill('http://ads.example/plain.png');
  // 탭을 오가도 저장 전 값이 남는다.
  await page.getByRole('tab', { name: '설정' }).click();
  await expect(banner).toBeHidden();
  await page.getByRole('tab', { name: '광고 배너' }).click();
  await expect(imgs.nth(2)).toHaveValue('http://ads.example/plain.png');
  await banner.getByRole('button', { name: '게시' }).click();
  await expect(banner.getByText('이미지 주소는 https:// 로 시작해야 해요')).toBeVisible();
  expect(await dbGet('catalog/adBanner')).toEqual([
    { img: 'https://ads.example/old.png', link: 'https://old.example', ad: false },
  ]);

  // 가운데 칸을 비우면 빈 칸 없이 앞으로 당겨 쓴다.
  await imgs.nth(0).fill('https://ads.example/a.png');
  await links.nth(0).fill('https://a.example');
  await imgs.nth(2).fill('  https://ads.example/c.png  ');
  // 광고 여부 — 저장된 장은 그 값(광고 아님)대로, 새 칸은 «광고» 로 시작한다.
  const ads = banner.getByRole('checkbox', { name: '광고' });
  await expect(ads.nth(0)).not.toBeChecked();
  await expect(ads.nth(2)).toBeChecked();
  await ads.nth(0).check();
  await ads.nth(2).uncheck();
  await banner.getByRole('button', { name: '게시' }).click();
  await expect(banner.getByText('게시했어요 · 2장')).toBeVisible();
  expect(await dbGet('catalog/adBanner')).toEqual([
    { img: 'https://ads.example/a.png', link: 'https://a.example', ad: true },
    { img: 'https://ads.example/c.png', link: '', ad: false },
  ]);
});

test('게임 설정 — 지금 값이 든 칸을 고쳐 저장하고, 다른 설정은 남긴다', async ({ page, seed }) => {
  await seed({ catalog: { gameConfig: { animalUnlockLevel: 30, futureFlag: 'keep' } } });
  await openMenu(page, 'settings');
  const game = card(page, '게임 설정');
  const level = game.getByLabel('동물 캐릭터 해금 레벨');
  await expect(level).toHaveValue('30');
  await expect(game.getByRole('button', { name: '저장' })).toBeDisabled();

  await level.fill('0');
  await game.getByRole('button', { name: '저장' }).click();
  await expect(game.getByText('1~999 사이 숫자를 넣어 주세요')).toBeVisible();

  await level.fill('45');
  await game.getByRole('button', { name: '저장' }).click();
  await expect(game.getByText('저장했어요 · Lv.45')).toBeVisible();
  await expect(level).toHaveValue('45');
  expect(await dbGet('catalog/gameConfig')).toEqual({ animalUnlockLevel: 45, futureFlag: 'keep' });
});

test('게임 설정 — 서버 값이 없으면 기본값 50 을 보여 준다', async ({ page, seed }) => {
  await seed();
  await openMenu(page, 'settings');
  const game = card(page, '게임 설정');
  await expect(game.getByLabel('동물 캐릭터 해금 레벨')).toHaveValue('50');
  await expect(game.getByText('서버 값 없음 → 기본값 Lv.50')).toBeVisible();
});

// 올리면 그보다 낮은 앱이 방에서 막힌다 — 숫자 세 칸, 최신 릴리스보다 높은 값은 막고 확인창 뒤 저장 · 기록.
test('방 입장 최소 버전 — 숫자 세 칸으로 올리고, 최신 릴리스까지만 · 기록이 남는다', async ({
  page,
  seed,
}) => {
  await page.route('https://api.github.com/**', (route) => route.fulfill({ json: RELEASES }));
  await seed({ config: { minRoomVer: '0.10.1' } });
  await openMenu(page, 'settings');
  const minVer = card(page, '방 입장 최소 버전');
  await expect(minVer.locator('code.key')).toHaveText('0.10.1');
  await expect(minVer).toContainText('최신 릴리스 0.10.2');
  const patch = minVer.getByLabel('수 버전');
  await expect(minVer.getByLabel('주 버전')).toHaveValue('0');
  await expect(minVer.getByLabel('부 버전')).toHaveValue('10');
  await expect(patch).toHaveValue('1');
  const save = minVer.getByRole('button', { name: '저장' });
  await expect(save).toBeDisabled();

  // 숫자만 — 글자는 들어가지 않는다. ↑ 로 하나씩.
  await patch.press('ArrowUp');
  await patch.press('ArrowUp');
  await expect(patch).toHaveValue('3');
  await save.click();
  await expect(minVer.getByText('최신 릴리스(0.10.2)보다 높아요 — 모두 방에서 막혀요')).toBeVisible();
  expect(await dbGet('config/minRoomVer')).toBe('0.10.1');

  await patch.press('ArrowDown');
  await save.click();
  await expect(minVer.getByText('저장했어요 · 0.10.2')).toBeVisible();
  await expect(minVer.locator('code.key')).toHaveText('0.10.2');
  expect(await dbGet('config/minRoomVer')).toBe('0.10.2');
  const logs = Object.values(
    (await dbGet<Record<string, { action: string; detail?: string }>>('adminLog')) ?? {},
  );
  expect(logs).toContainEqual(
    expect.objectContaining({ action: 'settings.minRoomVer', detail: '0.10.1 → 0.10.2' }),
  );
});

// 앱 최소 버전 — 방 입장과 같은 칸 · 같은 제약. 값이 없으면 «제한 없음» 에서 처음 저장하고, 방 값은 그대로.
test('앱 최소 버전 — 처음 저장 · 최신 릴리스까지만 · 방 입장 값은 그대로 · 기록', async ({ page, seed }) => {
  await page.route('https://api.github.com/**', (route) => route.fulfill({ json: RELEASES }));
  await seed({ config: { minRoomVer: '0.10.1' } });
  await openMenu(page, 'settings');
  const appVer = card(page, '앱 최소 버전');
  await expect(appVer.locator('code.key')).toHaveText('제한 없음');
  const save = appVer.getByRole('button', { name: '저장' });

  await appVer.getByLabel('부 버전').fill('11');
  await save.click();
  await expect(appVer.getByText('최신 릴리스(0.10.2)보다 높아요 — 모두 앱을 못 써요')).toBeVisible();
  expect(await dbGet('config/minAppVer')).toBeNull();

  await appVer.getByLabel('부 버전').fill('10');
  await appVer.getByLabel('수 버전').fill('2');
  await save.click();
  await expect(appVer.getByText('저장했어요 · 0.10.2')).toBeVisible();
  expect(await dbGet('config/minAppVer')).toBe('0.10.2');
  expect(await dbGet('config/minRoomVer')).toBe('0.10.1');
  const logs = Object.values(
    (await dbGet<Record<string, { action: string; detail?: string }>>('adminLog')) ?? {},
  );
  expect(logs).toContainEqual(
    expect.objectContaining({ action: 'settings.minAppVer', detail: '없음 → 0.10.2' }),
  );
});

const RELEASES = [
  {
    tag_name: 'v0.10.3-beta.1',
    published_at: '2026-10-04T00:00:00Z',
    draft: false,
    prerelease: true,
  },
  {
    tag_name: 'v0.10.2',
    published_at: '2026-10-01T00:00:00Z',
    draft: false,
    prerelease: false,
  },
  {
    tag_name: 'v0.9.8',
    published_at: '2026-09-01T00:00:00Z',
    draft: false,
    prerelease: false,
  },
];

// 설정은 기능별 구역 — Firebase 판에는 정수 설정 목록 · 하루 한도가 없어 «친구 · 선물 · 방명록» · «집중 · 일정» 구역이 없다.
test('설정 구역 — 기능별 순서 · 빈 구역은 숨김 · 목차를 누르면 그 구역으로', async ({ page, seed }) => {
  await seed();
  await openMenu(page, 'settings');
  const toc = page.getByRole('navigation', { name: '설정 목차' });
  await expect(toc.getByRole('button')).toHaveText([
    '🚪 방',
    '✉️ 가입 · 초대',
    '🐞 제보',
    '📱 앱',
    '🛠️ 서버 운영',
  ]);
  await expect(page.getByRole('heading', { name: '🎁 친구 · 선물 · 방명록' })).toHaveCount(0);

  // 카드가 제 구역 안에 있다.
  const room = page.getByRole('region', { name: '🚪 방' });
  await expect(room.getByRole('heading', { name: '방 입장 최소 버전' })).toBeVisible();
  await expect(room.getByRole('heading', { name: '방 서버 타이밍' })).toBeVisible();
  await expect(room.getByRole('heading', { name: '방 서버 프레임 상한' })).toBeVisible();
  const app = page.getByRole('region', { name: '📱 앱' });
  await expect(app.getByRole('heading', { name: '앱 최소 버전' })).toBeVisible();
  await expect(app.getByRole('heading', { name: '게임 설정' })).toBeVisible();
  const signup = page.getByRole('region', { name: '✉️ 가입 · 초대' });
  await expect(signup.getByRole('link', { name: '✉️ 초대장' })).toHaveAttribute('href', '#/invites');

  const ops = page.getByRole('region', { name: '🛠️ 서버 운영' });
  await toc.getByRole('button', { name: '🛠️ 서버 운영' }).click();
  await expect(ops.getByRole('heading', { name: '서버 운영 설정' })).toBeInViewport();
});

test('광고 배너 — 저장된 장에 광고 여부가 없으면 짐작해 채우지 않고 못 불러옴으로 둔다', async ({
  page,
  seed,
}) => {
  await seed({
    catalog: { adBanner: [{ img: 'https://ads.example/old.png', link: 'https://old.example' }] },
  });
  await openMenu(page, 'settings');
  await page.getByRole('tab', { name: '광고 배너' }).click();
  const banner = card(page, '광고 배너');
  await expect(banner.getByText('불러오지 못했어요')).toBeVisible();
  await expect(banner.getByRole('button', { name: '게시' })).toHaveCount(0);
  expect(await dbGet('catalog/adBanner')).toEqual([
    { img: 'https://ads.example/old.png', link: 'https://old.example' },
  ]);
});
