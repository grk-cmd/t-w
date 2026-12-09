/* sim-myhome-preset.js — 👑 디자인 프리셋 규칙(myhome-preset.js — 지금 디자인 → 칸 · 저장본 씻기 · 그림 키 · 페이지 몫)
   실행:  node sim-myhome-preset.js   (러너 스테이징 또는 저장소 루트에서)
   ★ 왜 이 검사가 있는가 — 이 판단이 디자인 스튜디오의 저장 · 불러오기 · 이름 · 칸 그리기 · IMG 올리기에 흩어져 있었다.
     칸에 담는 것과 칸에서 꺼내는 것이 어긋나면 불러온 디자인이 «초기화» 처럼 보인다(B-1013-8). 판단은 이 모듈 한 곳에만.
   ★ B-1013-8: 1번 칸에 그림 배경 저장 → 2번 칸에서 배경을 색으로 → 1번 불러오면 기본 배경. 칸이 색만 담아서였다.
     이제 칸은 색 · 그림 통째(img:true). 칸 → 지금 디자인(적용)은 서버가 한다(POST …/presets/{i}/apply — sim-myhome-store 가 본다).
   ★ B-1117-2: 칸에 사진 · 스티커(페이지 몫 page)도 담는다 — 고를 때만(withPage).
   ・1절: 순수 함수 입력 → 출력 · 경계값(빈 값 · 객체 저장본 · 상한 · 틀린 번호 · data: 그림) · 받은 값을 고치지 않는다
   ・1-2절: 제보 순서 그대로 · 옛 앱(그림 담기 전 판)이 새 저장본을 읽고 · 불러오고 · 다시 써도 깨지지 않는다
   (2절 연결 글자 찾기는 #1221 에서 걷었다, html 순서는 sim-firebase-left · smoke 가 본다)
   ・3절: mutation test */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, path.basename(f)]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const MOD = read('myhome/myhome-preset.js');
if (!MOD) { say('  ? 원본 못 찾음, myhome-preset.js'); process.exit(2); }
const J = JSON.stringify;
const load = (src) => { const win = {}; new Function('window', 'module', src + '\nreturn window.TwMyHomePreset;')(win, undefined); return win; };

/* 디자인 스튜디오 항목 표 모양(그룹 줄 · 바깥 배경 special · imgKey 를 따로 준 줄 · 그림 없는 줄) */
const ROWS = {
  home: [{ group: '바깥' }, { key: 'outer', img: true, special: 'bg' }, { key: 'tab', img: true }, { key: 'tabText' }, { key: 'roomBg', img: true, imgKey: 'roomImg' }],
  friend: [{ key: 'fList', img: true }, { group: '그룹', img: true }],
};

function judge(mod){
  const r = {};
  try {
    const win = load(mod), P = win.TwMyHomePreset;
    r.only = Object.keys(win).join() === 'TwMyHomePreset';
    r.consts = P.MAX === 3 && P.NAME_MAX === 8;
    /* 그림 키 */
    const keys = P.imgKeys(ROWS);
    r.imgKeys = J([...keys].sort()) === J(['fListImg', 'outerImg', 'roomImg', 'tabImg']) && P.imgKeys(null).size === 0 && P.imgKeys({ a: null }).size === 0;
    r.imgKeyOf = P.imgKeyOf({ key: 'tab' }) === 'tabImg' && P.imgKeyOf({ key: 'roomBg', imgKey: 'roomImg' }) === 'roomImg';
    /* 저장본 씻기 */
    const n0 = P.normalize(null), n1 = P.normalize('x');
    r.normEmpty = J(n0) === '[null,null,null]' && J(n1) === '[null,null,null]' && J(P.normalize([])) === '[null,null,null]';
    const obj = P.normalize({ 2: { name: '겨울', theme: { tab: '#fff' } }, 3: { name: '넘침' } });
    r.normObj = J(obj) === J([null, null, { name: '겨울', theme: { tab: '#fff' }, bg: null }]);
    const cut = P.normalize([{ name: '봄봄봄봄봄봄봄봄봄봄', theme: 'x', bg: { color: '#1', img: 'https://i/b' } }, 5, { name: 0, bg: { img: 'https://i/c' } }]);
    r.normCut = cut[0].name === '봄봄봄봄봄봄봄봄' && J(cut[0].theme) === '{}' && J(cut[0].bg) === '{"color":"#1"}' && cut[1] === null && J(cut[2]) === '{"name":"","theme":{},"bg":null}';
    /* 그림까지 담은 칸(img:true) — 바깥 그림을 살린다 · data: 그림은 버린다 · 표시는 true 만 */
    const v2 = P.normalize([{ name: 'a', theme: { tab: '#1', tabImg: 'https://i/t' }, bg: { img: 'https://i/b' }, img: true },
      { name: 'b', theme: {}, bg: { img: 'data:x', color: '#2' }, img: true }, { name: 'c', bg: { img: 'https://i/c' }, img: 'yes' }]);
    r.normV2 = J(v2[0]) === '{"name":"a","theme":{"tab":"#1","tabImg":"https://i/t"},"bg":{"img":"https://i/b"},"img":true}'
      && J(v2[1]) === '{"name":"b","theme":{},"bg":{"color":"#2"},"img":true}' && J(v2[2]) === '{"name":"c","theme":{},"bg":null}';
    /* 고른 칸 */
    r.cur = P.cur(2) === 2 && P.cur('1') === 1 && P.cur(3) === 0 && P.cur(-1) === 0 && P.cur(null) === 0 && P.cur(undefined) === 0 && P.cur('x') === 0;
    /* 지금 디자인 → 칸 */
    const home = { theme: { tab: '#111', tabImg: 'https://i/t', tabText: '', left: '#222', roomImg: 'data:old' }, bg: { color: '#333' } };
    const before = J(home);
    const s1 = P.snapshot(home, keys, '봄');
    r.snap = J(s1) === '{"name":"봄","theme":{"tab":"#111","tabImg":"https://i/t","left":"#222"},"bg":{"color":"#333"},"img":true}';
    r.snapImgBg = J(P.snapshot({ theme: null, bg: { img: 'https://i/b' } }, keys)) === '{"name":"","theme":{},"bg":{"img":"https://i/b"},"img":true}'
      && J(P.snapshot({ bg: { img: 'data:x' } }, keys)) === '{"name":"","theme":{},"bg":null,"img":true}'
      && J(P.snapshot(null, keys)) === '{"name":"","theme":{},"bg":null,"img":true}';
    r.snapPure = J(home) === before && s1.theme !== home.theme && s1.bg !== home.bg;
    /* 페이지 몫 — 고를 때만 · 사진은 Storage 주소만(data: 미리보기는 null) · 스티커는 Storage 그림인 것만 · 새 값 */
    const pageHome = { theme: {}, bg: null, avatar: 'https://i/me.png', stickers: { s1: { img: 'https://i/s1', x: 1, z: 2 }, s2: { img: 'data:x' }, s3: null } };
    const pageBefore = J(pageHome);
    const sp = P.snapshot(pageHome, keys, '', true);
    r.snapPage = J(sp.page) === '{"avatar":"https://i/me.png","stickers":{"s1":{"img":"https://i/s1","x":1,"z":2}}}'
      && !('page' in P.snapshot(pageHome, keys, '')) && !('page' in P.snapshot(pageHome, keys, '', 'yes'))
      && J(P.snapshot({ avatar: 'data:p' }, keys, '', true).page) === '{"avatar":null,"stickers":{}}'
      && J(P.snapshot(null, keys, '', true).page) === '{"avatar":null,"stickers":{}}';
    r.snapPagePure = J(pageHome) === pageBefore && sp.page.stickers.s1 !== pageHome.stickers.s1;
    /* 저장본의 몫 — 살린다(키 차례 avatar · stickers 는 myhome-api presetsOf 와 같다) · 모양이 틀리면 빈 몫 · 몫이 없으면 칸에 page 가 없다 */
    const np = P.normalize([{ name: 'a', img: true, page: { stickers: { s: { img: 'https://i/s' } }, avatar: 'https://i/a' } },
      { name: 'b', page: { avatar: 'data:x', stickers: [1] } }, { name: 'c', page: 'x' }]);
    r.normPage = J(np[0].page) === '{"avatar":"https://i/a","stickers":{"s":{"img":"https://i/s"}}}'
      && J(np[1].page) === '{"avatar":null,"stickers":{}}' && !('page' in np[2]);
        /* 1-2. 제보 순서(B-1013-8): 1번에 그림 배경 저장 → 2번 칸에서 배경을 색으로 바꿔 저장 → 1번 불러오기 */
    const d = { theme: { tab: '#1' }, bg: { img: 'https://st/design_p0_bg.jpg' } };
    const arr = P.normalize(null);
    arr[0] = P.snapshot(d, keys, '');
    d.bg = { color: '#abcdef' };
    arr[1] = P.snapshot(d, keys, '');
    const back = P.normalize(JSON.parse(J({ 0: arr[0], 1: arr[1] })));   // 저장 → RTDB → 다시 읽기
    r.report = J(back[0].bg) === '{"img":"https://st/design_p0_bg.jpg"}' && back[0].img === true && J(back[1].bg) === '{"color":"#abcdef"}';
    /* 옛 앱(그림 담기 전 판 — 이 파일의 옛 규칙과 같은 글)이 새 저장본을 읽는다 */
    const oldNorm = (raw) => { const out = [null, null, null]; if(!raw || typeof raw !== 'object') return out;
      for(let i = 0; i < 3; i++){ const p = raw[i]; if(!p || typeof p !== 'object') continue;
        out[i] = { name: String(p.name || '').slice(0, 8), theme: (p.theme && typeof p.theme === 'object') ? p.theme : {}, bg: (p.bg && p.bg.color) ? { color: p.bg.color } : null }; }
      return out; };
    const oldApply = (h, p) => { const next = {}; Object.keys(h.theme || {}).forEach(k => { if(keys.has(k)) next[k] = h.theme[k]; });
      Object.keys(p.theme || {}).forEach(k => { if(!keys.has(k)) next[k] = p.theme[k]; });
      return { theme: next, bg: (h.bg && h.bg.img) ? h.bg : ((p.bg && p.bg.color) ? { color: p.bg.color } : null) }; };
    arr[0] = Object.assign(P.snapshot(d, keys, ''), { page: { avatar: 'https://i/a', stickers: {} } });
    arr[0].bg = { img: 'https://st/design_p0_bg.jpg' };
    const saved = JSON.parse(J({ 0: arr[0], 2: arr[1] }));
    const o = oldNorm(saved);
    const oa = oldApply({ theme: { tabImg: 'https://i/mine' }, bg: { img: 'https://i/mybg' } }, o[0]);
    r.oldReads = o[0] && o[0].name === '' && !('img' in o[0]) && !('page' in o[0]) && o[0].bg === null && o[1] === null && o[2].bg.color === '#abcdef'
      && J(oa) === '{"theme":{"tabImg":"https://i/mine","tab":"#1"},"bg":{"img":"https://i/mybg"}}';
    /* 옛 앱이 다른 칸에 저장하며 배열을 다시 쓰면(img 표시 · 바깥 그림 · 몫이 빠진다) → 새 앱은 그 칸을 옛 칸(색만 · 몫 없음)으로 본다 — 적용 규칙은 서버가 같은 표시로 고른다 */
    const rewritten = P.normalize(JSON.parse(J(o)));
    r.oldWrites = !('img' in rewritten[0]) && !('page' in rewritten[0]) && rewritten[0].bg === null;
  } catch (e) { r.err = String(e && e.stack || e).split('\n').slice(0, 2).join(' / '); }
  return r;
}
const R = judge(MOD);
say('── 1. 순수 함수');
chk(!R.err && R.only && R.consts, '싣기만 하면 window.TwMyHomePreset 하나 · 칸 3 · 이름 8자' + (R.err ? ' — ' + R.err : ''));
chk(R.imgKeys && R.imgKeyOf, '그림 키 — 항목 표에서 뽑는다(그룹 줄 빼고 · imgKey 를 따로 준 줄 · 빈 표는 빈 집합)');
chk(R.normEmpty && R.normObj && R.normCut, '저장본 씻기 — 늘 3칸 · 빈 자리 객체 저장본 · 넷째 칸 버림 · 이름 8자 · 이상한 theme · 표시 없는 칸의 bg 그림은 버린다');
chk(R.normV2, '  그림까지 담은 칸(img:true)은 바깥 그림을 살린다 · data: 그림은 버리고 색으로 · 표시는 true 만');
chk(R.cur, '고른 칸 — 0~2 만 · 문자열 숫자 · 틀린 값은 0');
chk(R.snap && R.snapImgBg, '★ 지금 디자인 → 칸 — 색 · 그림 키 · 바깥 그림 통째 + img 표시(빈 값 · data: 그림은 뺌)');
chk(R.snapPure, '  받은 디자인을 고치지 않는다(새 값)');
chk(R.snapPage && R.snapPagePure, '★ B-1117-2 — 고르면 사진 · 스티커도 칸에(Storage 주소만 · data: 사진은 null · 안 고르면 page 없음) · 새 값');
chk(R.normPage, '  저장본의 몫을 살린다(키 차례 고정) · 모양이 틀리면 빈 몫 · 몫이 없으면 page 없음');
say('── 1-2. 제보 순서 · 옛 앱');
chk(R.report, '★ B-1013-8 — 1번(그림 배경) 저장 → 2번(배경색) 저장 → 다시 읽어도 1번은 그림 배경(img 표시) · 2번은 그 색');
chk(R.oldReads, '옛 앱이 새 저장본을 읽어도 선다 — 그 칸은 색만 칸으로 보이고(몫도 버림) 불러오면 옛 규칙(지금 그림 그대로)');
chk(R.oldWrites, '옛 앱이 배열을 다시 쓴 칸은 새 앱이 옛 칸으로 본다(img 표시 · 몫 없음)');
say('── 3. mutation test');
chk(!judge(MOD.replace("if(t[k] && (!keys.has(k) || _storable(t[k]))) theme[k] = t[k];", "if(!keys.has(k) && t[k]) theme[k] = t[k];")).snap, '칸에 그림 키를 안 담으면(예전 색만) 빨강');
chk(!judge(MOD.replace("    bg   : _bgOf(h.bg, true),", "    bg   : _bgOf(h.bg, false),")).report, '칸에 바깥 그림을 안 담으면 제보 순서가 빨강');
chk(!judge(MOD.replace("if(t[k] && (!keys.has(k) || _storable(t[k]))) theme[k] = t[k];", 'if(t[k]) theme[k] = t[k];')).snap, 'data: 그림까지 칸에 담으면 빨강');
chk(!judge(MOD.replace("  if(withPage === true){", '  if(withPage){')).snapPage, '«담기» 가 true 일 때만이 아니면 빨강');
chk(!judge(MOD.replace("    avatar : _storable(pg.avatar) ? pg.avatar : null,", '    avatar : pg.avatar || null,')).snapPage, 'data: 사진까지 칸에 담으면 빨강');
chk(!judge(MOD.replace("if(src[sid] && _storable(src[sid].img)) st[sid] = src[sid];", 'st[sid] = src[sid];')).snapPage, '올리지 않은 스티커까지 담으면 빨강');
chk(!judge(MOD.replace("    if(p.page && typeof p.page === 'object') out[i].page = _pageOf(p.page);\n", '')).normPage, '저장본의 몫을 버리면 빨강');
chk(!judge(MOD.replace("? JSON.parse(JSON.stringify(pg.stickers)) : {}", '? pg.stickers : {}')).snapPagePure, '스티커를 복사하지 않으면(받은 값을 같이 고침) 빨강');
chk(!judge(MOD.replace("return (n >= 0 && n < MAX) ? n : 0;", 'return n;')).cur, '고른 칸 번호를 안 거르면 빨강');
say('\n' + (fail ? '✗ 통과 ' + pass + ' · 실패 ' + fail : '전부 통과 ✅ ' + pass + ' — 디자인 프리셋 판단은 myhome-preset.js 한 곳'));
process.exit(fail ? 1 : 0);
