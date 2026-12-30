/* ═══ sim-chat-name-color.js — 채팅창 이름 색(대화창 [설정] › 이름 색) ═══
   진짜 chat-name-color.js · lv-tier.js 를 돌려 본다.
   ・1절 색 표 — 모든 색이 흰 바탕 대비 4.5 이상 · 회차 별 색 열여섯도 읽히게 어두워진다 · 티어 1~12 가 다 있다
   ・2절 고르기 — 처음 값 «나만 강조» 는 아무것도 칠하지 않음 · 저장 · 모르는 저장값 · ✓
   ・3절 레벨 색 — 레벨을 모르는 사람(나감 · 못 받음)은 칠하지 않음 · 회차는 별 색 · 레벨이 오면 다시 칠함
   ・4절 사람마다 — 같은 사람은 늘 같은 색 · 나는 그대로
   ・5절 메뉴의 고르기 이름이 모듈과 같다 · mutation test
   [실행] node checks/run.js sim-chat-name-color */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (...names) => names.map((f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } }).find(Boolean);
const MOD = read('chat-name-color.js', 'parts/chat/chat-name-color.js'), TIER = read('lv-tier.js', 'parts/focus/lv-tier.js');
const PROG = read('focus-progress.js', 'parts/focus/focus-progress.js'), HTML = read('desk-companion-prototype.html');
if(!MOD || !TIER || !PROG || !HTML){ say('  ? 원본 못 찾음 — chat-name-color.js · lv-tier.js · focus-progress.js · html'); process.exit(2); }

const load = (src, name, g) => { const win = {}; new Function('window', 'module', 'document', 'localStorage', src)(win, undefined, g && g.document, g && g.localStorage); return win[name]; };
const lvTierNum = load(TIER, 'TwLvTier').createLvTier({}).lvTierNum;
const STARS = load(PROG, 'TwFocusProgress').STAR_PALETTE;
const NC = (HTML.match(/data-nc="[a-z]+"/g) || []).map((s) => s.slice(9, -1));

function lum(hex){ const f = (i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(1) + 0.7152 * f(3) + 0.0722 * f(5); }
const contrast = (hex) => 1.05 / (lum(hex) + 0.05);

function world(src, saved){
  const store = saved == null ? {} : { 'tw.chatNameColor': saved };
  const items = NC.map((id) => { const c = { textContent: '' }; return { dataset: { nc: id }, chk: c, querySelector: () => c }; });
  const T = load(src, 'TwChatNameColor', {
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } },
    document: { querySelectorAll: () => items },
  });
  const W = { T, store, items, seats: [
    { isMe: true },
    { remote: true, friendUserId: 'u-a', friendLevel: 15, friendStar: null },
    { remote: true, friendUserId: 'u-b', friendLevel: null, friendStar: null },
    { remote: true, friendUserId: 'u-s', friendLevel: 999, friendStar: { cyc: 1, lv: 5, color: '#ffe066' } },
  ] };
  W.rows = ['u-me', 'u-a', 'u-b', 'u-s', 'u-gone', null, 'u-a'].map((uid) => ({ uid }));
  W.names = W.rows.map(() => ({ style: { color: '' } }));
  W.box = { querySelectorAll: () => W.names.map((n, i) => ({ dataset: { i: String(i) }, querySelector: () => n })) };
  W.m = T.createChatNameColor({ myCode: () => 'u-me', lvTierNum });
  W.m.setMine(30, null);
  W.colors = () => W.names.map((n) => n.style.color);
  return W;
}

function judge(src){
  const r = []; const t = (ok, msg) => r.push([!!ok, msg]);
  let W = world(src); const T = W.T;
  t(Object.values(T.TIER_INK).concat(T.EACH_INK).every((c) => contrast(c) >= 4.5), '1. 티어 색 · 사람 색 모두 흰 바탕 대비 4.5 이상');
  t(STARS.length === 16 && STARS.every(([c]) => { const o = T.readableOnWhite(c); return /^#[0-9a-f]{6}$/.test(o) && contrast(o) >= 4.5; }), '   회차 별 색 16개 — 읽히게 어두워진다');
  t(T.readableOnWhite('#2467b0') === '#2467b0', '   이미 읽히는 색은 그대로');
  t([1, 21, 41, 61, 81, 101, 131, 201, 301, 401, 601, 999].every((lv, i) => lvTierNum(lv) === i + 1 && T.TIER_INK[i + 1]), '   티어 1~12 마다 색이 있다');
  t(new Set(T.EACH_INK).size === T.EACH_INK.length, '   사람 색은 겹치지 않는다');

  W.m.paint(W.box, W.rows, W.seats);
  t(W.m.mode() === 'me' && W.colors().every((c) => c === ''), '2. 처음 값은 «나만 강조» — 아무 이름도 칠하지 않는다(지금 화면 그대로)');
  t(world(src, 'rainbow').m.mode() === 'me', '   모르는 저장값은 처음 값');
  W.m.setMode('rainbow'); t(!('tw.chatNameColor' in W.store), '   없는 고르기는 저장하지 않는다');
  W.m.setMode('level');
  t(W.store['tw.chatNameColor'] === 'level' && W.items.map((i) => i.chk.textContent).join() === ',✓,', '   고르면 저장 · ✓ 가 옮겨 간다');

  let c = W.colors();
  t(c[0] === T.TIER_INK[2] && c[1] === T.TIER_INK[1] && c[6] === c[1], '3. 고르자마자 레벨 색 — 나 30 · 친구 15');
  t(c[2] === '' && c[4] === '' && c[5] === '', '   레벨을 못 받은 사람 · 방에 없는 사람 · 코드 없는 줄은 칠하지 않는다');
  t(c[3] === T.readableOnWhite('#ffe066'), '   회차인 사람은 별 색(진하게)');
  W.m.setMine(null, null); W.seats[2].friendLevel = 70; W.seats.splice(1, 1); W.m.seatsChanged(); c = W.colors();
  t(c[0] === '' && c[2] === T.TIER_INK[4] && c[1] === '', '   레벨이 오면 칠하고 · 나간 사람 · 모르게 된 나는 걷는다');
  W.m.setMine(999, { cyc: 1, lv: 3, color: '#ff8a8a' });
  t(W.colors()[0] === T.readableOnWhite('#ff8a8a'), '   내 회차 별 색');
  W.m.setMine(999, { cyc: 1, lv: 3, color: '#8fc8ff' });
  t(W.colors()[0] === T.readableOnWhite('#8fc8ff'), '   별 색만 바꿔도 따라온다');

  W.m.setMode('each'); c = W.colors();
  t(c[0] === '' && c[5] === '', '4. 사람마다 — 나는 강조색 그대로 · 코드 없는 줄은 그대로');
  t([1, 2, 3, 4].every((i) => T.EACH_INK.includes(c[i])) && c[6] === c[1] && c[4] === T.eachInk('u-gone'), '   같은 사람은 같은 색 · 방을 나가도 그대로');
  const codes = Array.from({ length: 240 }, (_, i) => 'u' + (i * 7919 + 100000).toString(36) + 'abc');
  t(new Set(codes.map(T.eachInk)).size === T.EACH_INK.length, '   여러 코드에 색 열둘이 다 쓰인다');
  t(world(src, 'each').T.eachInk('u-a') === c[1], '   앱을 다시 켜도 같은 색');
  W.m.setMode('me'); t(W.colors().every((x) => x === ''), '   «나만 강조» 로 돌아오면 모두 걷힌다');
  t(NC.join() === 'me,level,each' && NC.every((id) => { const w = world(src); w.m.setMode(id); return w.store['tw.chatNameColor'] === id; }), '5. 메뉴의 고르기 세 개를 모듈이 모두 받는다');
  return r;
}

judge(MOD).forEach(([ok, msg]) => chk(ok, msg));
say('── mutation test');
[
  ['모르는 레벨을 티어 1 로', (s) => s.replace("tier == null ? ''", 'tier == null ? TIER_INK[1]')],
  ['별 색을 밝은 채로', (s) => s.replace('return readableOnWhite(star.color)', 'return star.color')],
  ['나도 사람 색으로', (s) => s.replace("mine ? '' : eachInk(uid)", 'eachInk(uid)')],
  ['처음 값 바뀜', (s) => s.replace("NAME_COLOR_DEFAULT = 'me'", "NAME_COLOR_DEFAULT = 'each'")],
  ['고른 뒤 다시 안 칠함', (s) => s.replace('applyMenu();\n    repaint();', 'applyMenu();')],
  ['레벨이 바뀌어도 그대로', (s) => s.replace("if(mode() === 'level') repaint();", '')],
  ['흰 바탕에 안 읽히는 색', (s) => s.replace("3: '#8a6400'", "3: '#e0aa22'")],
  ['저장 안 함', (s) => s.replace('localStorage.setItem(NAME_COLOR_KEY, m);', '')],
].forEach(([name, mut]) => {
  const src = MOD.replace(/\r\n/g, '\n'), bent = mut(src);
  if(bent === src){ chk(false, name + ' — 망가뜨릴 글을 못 찾음'); return; }
  let red; try{ red = judge(bent).some(([ok]) => !ok); }catch(_){ red = true; }
  chk(red, name + ' → 잡힘');
});
say(fail ? ('✗ ' + fail + '건 어긋남 · 통과 ' + pass) : ('✅ 전부 통과 ' + pass));
console.log(pass + ' · ' + fail);
process.exit(fail ? 1 : 0);
