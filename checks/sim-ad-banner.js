/* ═══ 📢 sim-ad-banner.js — 📢 런처 광고 배너 · ⚙️ 게임 설정(사용자 쪽 모듈 구조 (2026-10-14 신설 · 앱 FSD 43번) ═══════════════
   app.js 의 광고 배너 · 게임 설정 구역 본문 을 parts/launcher/ad-banner.js 로 옮겼다(글자 그대로 · 바뀐 줄 0 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(광고 배너 검사들).
   여기서는 모듈 모양을 본다(만들어 보기 · 내놓는 이름).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(AD_BANNER_KEY · slides · refreshAdBanner)
   ・2-2절: 서버 배너 — 공지 한 판이 바뀔 때 그린다(그림 · 링크 · 숨김 · 광고 장에만 AD) · 같은 배너면 다시 안 그림 · 설정 패널 배너도 같이 · 이 PC 에 사본(localStorage)을 안 남김
   ・2절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] ad-banner.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ["ad-banner.js","parts/launcher/ad-banner.js","app/parts/launcher/ad-banner.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — ad-banner.js'); process.exit(2); }

const FN_DEPS = [];
const VAL_DEPS = ["noticeFeed","settingsMod"];
const GET_DEPS = [];
const SET_DEPS = [];
const EXPORTS = ["AD_BANNER_KEY","slides","refreshAdBanner"];

/* 아무 이름 · 아무 부름이나 받아 주는 가짜 — 만들 때 하는 일(버튼 연결 · 저장값 읽기)이 던지지 않는지만 본다.
   then 도 받는다 — 만들 때 부르는 서버 요청(.then 잇기)이 던지지 않게(풀리지는 않는다) */
function anything(){
  const f = function(){ return P; };
  const P = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? (() => '') : k === 'then' ? (() => P) : k === 'length' ? 0 : P, apply: () => P, construct: () => P, set: () => true, has: () => true });
  return P;
}
function build(src){
  const any = anything();
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  SET_DEPS.forEach(n => { deps['set' + n.replace(/^_+/, '').replace(/^./, c => c.toUpperCase())] = () => {}; });
  const win = new Proxy({}, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  const store = {};
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module',
    src + '\nreturn window.TwAdBanner;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined);
  return api.createAdBanner(deps);
}

function judgeAll(mod){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  let out = null, err = null;
  try{ out = build(mod); }catch(e){ err = e; }
  t(!err && out && typeof out === 'object', '만들 때 던지지 않는다' + (err ? ' — ' + String(err.message || err).slice(0, 80) : ''));
  t(out && EXPORTS.every(n => n in out) && Object.keys(out).length === EXPORTS.length, '내놓는 이름 ' + EXPORTS.length + '개' + (EXPORTS.length ? ' — ' + EXPORTS.join(' · ') : ''));
  return r;
}

say('── 1. 만들 때');
judgeAll(MOD).forEach(([ok, msg]) => chk(ok, msg));
say('── 2-2. 서버 배너');
function bannerRun(src){
  const els = {};
  const mkEl = () => ({ style: {}, href: '', src: '', addEventListener(){}, getAttribute(){ return null; } });
  const doc = { getElementById: (id) => els[id] || (els[id] = mkEl()) };
  const slides = { v: [] }, subs = [], log = { fs: 0, ls: 0 };
  const noticeFeed = { banner: () => slides.v, onChange: (fn) => { subs.push(fn); return () => {}; } };
  const settingsMod = { refreshFsAdBanner: () => { log.fs++; } };
  const ls = { getItem: () => null, setItem: () => { log.ls++; }, removeItem: () => { log.ls++; } };
  const TwSafeHtml = { safeUrl: (u) => u };
  const TwNetReady = { whenNetReady: () => {} };
  const win = {};
  const tick = { fn: null };
  const api = new Function('window', 'document', 'localStorage', 'TwSafeHtml', 'TwNetReady', 'setInterval', 'clearInterval', 'module', src + '\nreturn window.TwAdBanner;')(win, doc, ls, TwSafeHtml, TwNetReady, (fn) => { tick.fn = fn; return 1; }, () => { tick.fn = null; }, undefined);
  const out = api.createAdBanner({ noticeFeed, settingsMod });
  return { els, slides, subs, log, out, tick };
}
function judgeBanner(mod){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  const b = bannerRun(mod);
  t(b.els.lcAdBanner.style.display === 'none', '받기 전에는 배너를 숨긴다');
  b.slides.v = [{ img: 'https://x/a.png', link: 'https://x/l' }];
  b.subs.forEach(f => f());
  t(b.els.lcAdBanner.style.display === 'block' && b.els.lcAdBannerImg.src === 'https://x/a.png' && b.els.lcAdBanner.href === 'https://x/l', '공지 한 판이 바뀌면 배너를 그린다(그림 · 링크)');
  t(b.log.fs === 1, '  설정 패널 배너도 같이 다시 그린다');
  b.subs.forEach(f => f());
  t(b.log.fs === 1, '배너가 그대로면 다시 그리지 않는다(슬라이드 순서를 처음으로 돌리지 않게)');
  b.slides.v = [];
  b.subs.forEach(f => f());
  t(b.els.lcAdBanner.style.display === 'none' && b.log.fs === 2, '서버에서 배너를 내리면 숨긴다');
  t(b.log.ls === 0 && b.out.slides().length === 0, '이 PC 에 사본(localStorage)을 남기지 않는다 · slides() 는 서버가 준 것');
  /* AD 표시 — 서버가 광고라고 한 장(ad === true)에만. 값이 없거나 false 면 숨긴다(모르는 값을 광고로 짐작하지 않는다) */
  b.slides.v = [{ img: 'https://x/ad.png', link: 'https://x/1', ad: true }, { img: 'https://x/own.png', link: 'https://x/2', ad: false }, { img: 'https://x/unk.png', link: 'https://x/3' }];
  b.subs.forEach(f => f());
  const badge = b.els.lcAdBannerBadge;
  t(badge && badge.hidden === false && b.els.lcAdBannerImg.src === 'https://x/ad.png', 'AD — 광고 장에는 오른쪽 위 AD 를 보인다');
  b.tick.fn && b.tick.fn();
  t(badge.hidden === true && b.els.lcAdBannerImg.src === 'https://x/own.png', '  다음 장(광고 아님)으로 넘어가면 AD 를 숨긴다');
  b.tick.fn && b.tick.fn();
  t(badge.hidden === true && b.els.lcAdBannerImg.src === 'https://x/unk.png', '  광고 여부를 모르는 장도 AD 를 숨긴다');
  b.tick.fn && b.tick.fn();
  t(badge.hidden === false && b.els.lcAdBannerImg.src === 'https://x/ad.png', '  다시 광고 장이면 AD 를 보인다');
  return r;
}
judgeBanner(MOD).forEach(([ok, msg]) => chk(ok, msg));

say('── 2. mutation test — 하나라도 못 잡으면 빨강');
{
  const cases = [
    ['같은 배너도 다시 그림', MOD.replace("if(key === _shownKey) return;", "")],
    ['받아도 안 그림', MOD.replace("  refreshAdBanner();\n  settingsMod.refreshFsAdBanner();\n});", "  settingsMod.refreshFsAdBanner();\n});")],
    ['이 PC 사본을 남김', MOD.replace("_shownKey = key;", "_shownKey = key; localStorage.setItem(AD_BANNER_KEY, key);")],
    ['설정 패널은 안 그림', MOD.replace("  settingsMod.refreshFsAdBanner();\n});", "});")],
    ['AD 를 늘 보임', MOD.replace("badge.hidden = s.ad !== true;", "badge.hidden = false;")],
    ['모르는 값도 광고로', MOD.replace("badge.hidden = s.ad !== true;", "badge.hidden = s.ad === false;")],
    ['AD 를 안 그림', MOD.replace("if(badge) badge.hidden = s.ad !== true;", "")],
  ];
  for(const [name, m2] of cases){
    let bad; try{ bad = judgeBanner(m2).some(([ok]) => !ok); }catch(_){ bad = true; }
    chk(m2 !== MOD && bad, name + ' → 빨강');
  }
}
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwAdBanner = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createAdBanner(deps){', 'function createAdBanner(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm] of breaks){
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
