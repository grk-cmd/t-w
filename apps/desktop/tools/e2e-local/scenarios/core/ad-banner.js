// 런처 광고 배너 · 게임 설정 — 관리자가 배너 두 장(광고 한 장 · 광고 아닌 한 장)을 저장하면(웹 관리자와 같은 서버 경로),
// 다른 사람(앱 B) 런처에 서버 알림으로 뜨고 4초마다 다음 장으로 넘어간다 · 광고 장에만 AD · 다 비우면 숨는다.
// 앱 A 의 배너 창은 읽기만 하고 저장은 «웹 관리자에서 바꿔 주세요» 로 안내한다. 게임 설정(동물 해금 레벨)을 바꾸면 B 가 받는 카탈로그에 그 값이 실린다.
// 배너 · 해금 레벨은 모두가 같이 보는 서버 값이라 끝에(실패해도) 비우고 원래 레벨로 되돌린다.
'use strict';
const { run } = require('./_kit.js');

const SLIDES = [
  { img: 'https://help.together-working.com/e2e-banner-a.png', link: 'https://together-working.com/e2e-a', ad: true },
  { img: 'https://help.together-working.com/e2e-banner-b.png', link: 'https://together-working.com/e2e-b', ad: false },
];

async function putBanner(ADM, slides){
  const g = await ADM.call('GET', '/v2/admin/notices/launcher-banner');
  if(g.status !== 200) throw new Error('배너 읽기 ' + g.status);
  const r = await ADM.call('PUT', '/v2/admin/notices/launcher-banner', { version: g.body.data.version, slides: slides.map((s) => ({ imageUrl: s.img, linkUrl: s.link, isAd: s.ad })) });
  if(r.status !== 200) throw new Error('배너 저장 ' + r.status);
}
const bannerOf = (A) => A.w.evaluate(() => {
  const a = document.getElementById('lcAdBanner');
  const badge = document.getElementById('lcAdBannerBadge');
  return { shown: getComputedStyle(a).display !== 'none', src: document.getElementById('lcAdBannerImg').getAttribute('src'), href: a.getAttribute('href'), ad: !!badge && !badge.hidden };
});
const animalUnlock = async (t, A) => {
  const r = await t.api(A, 'GET', '/v2/catalog');
  const u = ((r.body && r.body.data && r.body.data.unlocks) || []).find((x) => x.kind === 'ANIMAL_CHARACTER' && x.key === 'animal');
  return u ? u.level : null;
};

run('ad-banner', async (t) => {
  const A = await t.newUser('admin');
  const B = await t.newUser('user');
  await t.step('A 관리자 모드', async () => { await t.makeAdmin(A); await t.enterAdmin(A); });
  const lv0 = await animalUnlock(t, B);
  t.note('처음 동물 해금 레벨 ' + lv0);
  // 되돌릴 처음 배너 — 정리는 앱이 죽었어도 돌게 앱 없는 관리자로
  const ADM = await t.headlessAdmin();
  const BANNER = '/v2/admin/notices/launcher-banner';
  const b0 = await ADM.call('GET', BANNER);
  t.check(b0.status === 200 && b0.body && b0.body.data && Array.isArray(b0.body.data.slides), '처음 배너를 못 읽음 ' + b0.status);
  const slides0 = b0.body.data.slides;
  t.note('처음 배너 ' + slides0.length + '장');
  // 모두가 보는 값이라 처음 값으로 되돌린다(앞 단계가 실패했어도 · 신호로 끝나도) — 못 되돌리면 «FAIL 정리» 로 남는다
  const undoBanner = t.undo('광고 배너 처음 값(' + slides0.length + '장)', async (ADM) => {
    const g = await ADM.call('GET', BANNER);
    if(g.status !== 200) return g;
    return ADM.call('PUT', BANNER, { version: g.body.data.version, slides: slides0.map((s) => ({ imageUrl: s.imageUrl, linkUrl: s.linkUrl, isAd: s.isAd })) });
  });
  const undoLv = lv0 == null ? async () => {} : t.undo('동물 해금 레벨 ' + lv0, async (ADM) => {
    const r = await ADM.call('GET', '/v2/catalog');
    if(r.status !== 200) return r;
    const u = (r.body.data.unlocks || []).find((x) => x.kind === 'ANIMAL_CHARACTER' && x.key === 'animal');
    if(!u) throw new Error('해금 줄이 없음');
    if(u.level === lv0) return null;
    return ADM.call('PUT', '/v2/admin/catalog/unlocks/ANIMAL_CHARACTER/animal', { version: u.version, level: lv0, label: u.label });
  });
  try {
    await t.step('A 배너 창은 읽기만 — 저장은 웹 관리자로 안내', async () => {
      await A.w.click('#lcAdBannerEdit');
      await A.w.locator('#adBannerSaveBtn').waitFor({ state: 'visible', timeout: 10000 });
      await A.w.click('#adBannerSaveBtn');
      await t.poll(async () => /광고 배너는 웹 관리자에서 바꿔 주세요/.test(await A.w.textContent('#toast')), 8000, '안내 문구');
      await A.w.click('#adBannerCloseBtn');
    });
    await t.step('관리자가 배너 두 장 저장(광고 · 광고 아님)', async () => { await putBanner(ADM, SLIDES); });
    await t.step('B 런처에 서버 알림으로 배너가 뜬다', async () => {
      const b = await t.poll(async () => { const x = await bannerOf(B); return x.shown && x; }, 70000, 'B 배너 보임');
      const s0 = SLIDES.find((s) => s.img === b.src && s.link === b.href);
      t.check(!!s0, 'B 배너가 저장한 장이 아님: ' + JSON.stringify(b));
      t.check(s0 && b.ad === s0.ad, 'AD 표시가 광고 여부와 다름: ' + JSON.stringify(b));
      await t.shot(B, '01-banner');
    });
    await t.step('B 배너가 4초마다 다음 장으로', async () => {
      const first = (await bannerOf(B)).src;
      const next = await t.poll(async () => { const x = await bannerOf(B); return x.src !== first && x; }, 6000, '다음 장');
      const s1 = SLIDES.find((s) => s.img === next.src && s.link === next.href);
      t.check(!!s1, '다음 장이 저장한 장이 아님');
      t.check(s1 && next.ad === s1.ad, '넘어간 장의 AD 표시가 광고 여부와 다름: ' + JSON.stringify(next));
    });
    await t.step('A 게임 설정 — 동물 해금 레벨을 바꾸면 B 의 카탈로그에 실린다', async () => {
      const want = lv0 === 37 ? 38 : 37;
      await A.w.click('#lcGameCfg');
      await A.w.locator('#gameCfgAnimalLv').waitFor({ state: 'visible', timeout: 10000 });
      await A.w.fill('#gameCfgAnimalLv', String(want));
      await A.w.click('#gameCfgSaveBtn');
      await t.poll(async () => new RegExp('동물 해금 Lv\\.' + want).test(await A.w.textContent('#toast')), 8000, '저장 알림');
      await t.poll(async () => (await animalUnlock(t, B)) === want, 10000, 'B 카탈로그 동물 해금 ' + want);
    });
    await t.step('관리자가 배너를 다 비움 → B 배너 숨음', async () => {
      await putBanner(ADM, []);
      await t.poll(async () => !(await bannerOf(B)).shown, 70000, 'B 배너 숨음');
    });
  } finally {
    await undoBanner();
    await undoLv();
  }
});
