/* ═══ 💬 sim-overhead.js — 💬 머리 위 말풍선 · 회사원 모드 라벨 · 🏷️ 머리 위 이름표 · 공지 배너 모듈 구조 (2026-10-14 신설 · 앱 FSD 34번) ═══════════════
   app.js 의 머리 위 말풍선 · 이름표 두 구역 본문 을 parts/room/overhead.js 로 옮겼다(글자 그대로 · 바뀐 줄 3 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(말풍선 · 이름표 검사들).
   여기서는 모듈 모양 · app.js 연결을 본다.
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(NAMEPLATE_BELOW_EXPBAR · beginLabelFrame · labelSize · nameplateHeight · _officeDemojiHtml · _seatLabelName · setSeatMenu · setLabelDrag · bindLabelDrag · applyChipOrientation · chipHorizontal · setChipHorizontal · dismissSeatHeadBubble · ensureSeatLabelsLayer · nameplateEnabled · setNameplateEnabled · projectWorldToScreenPx · removeSeatLabels · setSeatHeadBubble · setSeatNamePlate)
   (2절 app.js 연결 글자 찾기는 #1221 에서 걷었다, html 순서는 sim-firebase-left · smoke, 남은 꼭대기 선언은 sim-app-wiring, 옛 이름 부름은 sim-global-names 가 본다)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] app.js · desk-companion-prototype.html · overhead.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ["overhead.js","parts/room/overhead.js","app/parts/room/overhead.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — overhead.js'); process.exit(2); }
/* 🛰 네트워크 준비 기다리기(shared/net-ready.js — 모듈이 TwNetReady.whenNetReady 를 부른다) — 가짜 window 위에 진짜 파일을 먼저 싣는다 */
const NET = ["net-ready.js","parts/shared/net-ready.js","app/parts/shared/net-ready.js"].map(read).find(Boolean);
if(!NET){ say('  ? 원본 못 찾음 — net-ready.js'); process.exit(2); }
/* 📐 라벨 잰 값 기억(room/label-measure.js — 만들 때 TwLabelMeasure.createLabelMeasure 를 부른다) — 같은 까닭으로 먼저 싣는다 */
const LMS = ["label-measure.js","parts/room/label-measure.js","app/parts/room/label-measure.js"].map(read).find(Boolean);
if(!LMS){ say('  ? 원본 못 찾음 — label-measure.js'); process.exit(2); }
const NET_PRE = NET + '\n' + LMS + '\nvar TwNetReady = window.TwNetReady, TwLabelMeasure = window.TwLabelMeasure;\n';

const FN_DEPS = ["_chatEsc","_diceSvg","_starPaint","getDisplayName","seatScale","npStarFill"];
const VAL_DEPS = ["ANIMAL_RUN_SCALE","_wpTmp3","camera","chatUiMod","renderer","rtHub","seats","tricksMod"];
const GET_DEPS = ["focusLevelMod","officeMode"];
const SET_DEPS = [];
const EXPORTS = ["NAMEPLATE_BELOW_EXPBAR","beginLabelFrame","canvasRect","labelSize","nameplateHeight","_officeDemojiHtml","_seatLabelName","setSeatMenu","setLabelDrag","bindLabelDrag","dismissSeatHeadBubble","ensureSeatLabelsLayer","nameplateEnabled","setNameplateEnabled","projectWorldToScreenPx","removeSeatLabels","setSeatHeadBubble","setSeatNamePlate","statusBubbleEnabled","setStatusBubbleEnabled"];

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
    NET_PRE + src + '\nreturn window.TwOverhead;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined);
  return api.createOverhead(deps);
}

/* 📣 확성기 announce 메시지 — 진짜 모듈을 만들어 메시지를 쏴 본다(좌석 라벨 숨김 · 끝나는 때 타이머) */
function announceRun(src){
  const any = anything();
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  const log = { timers: [], cleared: 0, handler: null };
  const el = { style: { display: 'block' } };
  deps.seats = [{ announceEl: el }];
  deps.rtHub = { store: { onMessage: (t, fn) => { if(t === 'announce') log.handler = fn; } } };
  const win = new Proxy({}, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  const ls = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const st = (fn, ms) => { log.timers.push({ fn, ms }); return log.timers.length; };
  new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module',
    NET_PRE + src + '\nreturn window.TwOverhead;')(win, any, ls, any, any, any, st, () => 0, () => { log.cleared++; }, () => {}, () => 0, any, () => {}, () => {}, undefined).createOverhead(deps);
  return { log, el, send: (m) => { el.style.display = 'block'; log.handler(m); } };
}
function judgeAnnounce(src){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  let a;
  try{ a = announceRun(src); }catch(e){ return [[false, '확성기 — 만들 때 던짐 ' + String(e.message).slice(0, 60)]]; }
  t(typeof a.log.handler === 'function', '확성기 — announce 메시지를 받도록 건다');
  a.send({ text: '점검', until: Date.now() + 5000 });
  const d1 = a.log.timers.length ? a.log.timers[a.log.timers.length - 1].ms : -1;
  t(a.log.timers.length === 1 && d1 > 3000 && d1 <= 5000 && a.el.style.display === 'block', '확성기 — 서버가 정한 끝나는 때까지 남은 시간(5초 이내)만큼 보이고 그때 숨기려 타이머를 건다');
  a.log.timers[0].fn();
  t(a.el.style.display === 'none', '  타이머가 돌면 숨긴다');
  a.send({ text: '긴 공지', until: Date.now() + 10 * 60000 });
  t(a.log.timers[a.log.timers.length - 1].ms === 60000, '확성기 — 10분 뒤로 와도 60초로 자른다(이 PC 시계가 틀려도 오래 안 보임)');
  const n0 = a.log.timers.length;
  a.send({ text: '지난 공지', until: Date.now() - 1000 });
  t(a.log.timers.length === n0 && a.el.style.display === 'none', '확성기 — 끝나는 때가 이미 지났으면 보이지 않고 타이머도 안 건다');
  const n1 = a.log.timers.length;
  for(const bad of [undefined, null, '9999999999999', NaN]){ a.send({ text: '이상', until: bad }); }
  t(a.log.timers.length === n1 && a.el.style.display === 'none', '확성기 — 숫자가 아닌 until 은 보이지 않는다');
  const c0 = a.log.cleared;
  a.send({ text: null, until: null });
  t(a.el.style.display === 'none' && a.log.cleared > c0, '확성기 — text:null 은 끈다(기다리던 타이머도 거둔다)');
  const n2 = a.log.timers.length;
  a.send({ text: null, until: Date.now() + 5000 });
  t(a.el.style.display === 'none' && a.log.timers.length === n2, '확성기 — until 이 남아 있어도 text 가 없으면 보이지 않는다');
  return r;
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

const rows = judgeAll(MOD);
rows.forEach(([ok, msg], i) => { if(i === 0) say('── 1. 만들 때'); chk(ok, msg); });
say('── 2-2. 📣 확성기 announce 메시지');
judgeAnnounce(MOD).forEach(([ok, msg]) => chk(ok, msg));
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwOverhead = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createOverhead(deps){', 'function createOverhead(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm] of breaks){
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
for(const [name, from, to] of [
  ['확성기가 60초로 안 자름', 'Math.min(m.until - Date.now(), ANNOUNCE_MAX_MS)', '(m.until - Date.now())'],
  ['확성기가 지난 공지도 보임', 'if(remain > 0){', 'if(true){'],
  ['확성기가 until 타입을 안 봄', "typeof m.until === 'number'", 'm.until'],
  ['확성기 끄기가 타이머를 안 거둠', 'clearTimeout(_announceExpireTimer);\n  _activeAnnounceText = null;', '_activeAnnounceText = null;'],
  ['확성기 끄기가 안 먹음', 'if(m && m.text && ', 'if(m && '],
]){
  const bad = MOD.replace(from, to);
  let caught; try{ caught = bad !== MOD && judgeAnnounce(bad).some(([ok]) => !ok); }catch(_){ caught = true; }
  chk(caught, name + ' → 빨강');
}
say('── 4. 💭 머리 위 상태 말풍선 — 설정으로 끄기 · 눌러 지우면 채팅 뒤에도 안 다시 뜸(B-1028-14)');
{
  /* 진짜 createOverhead 를 가짜 DOM 위에서 — 같은 좌석으로 setSeatHeadBubble · dismissSeatHeadBubble 을 차례로 부르고 보이는 글을 본다 */
  const mkE = () => { const e = { style: {}, children: [], _t: '', classList: { s: new Set(), toggle(c, v){ v ? this.s.add(c) : this.s.delete(c); }, add(c){ this.s.add(c); }, contains(c){ return this.s.has(c); } },
    appendChild(c){ this.children.push(c); return c; }, querySelector(){ return this.children[0] || null; }, querySelectorAll: () => [], addEventListener(){},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10, right: 10, bottom: 10 }), offsetWidth: 10, offsetHeight: 10 };
    Object.defineProperty(e, 'textContent', { get(){ return e._t; }, set(v){ e._t = v; } }); Object.defineProperty(e, 'innerHTML', { get(){ return e._t; }, set(v){ e._t = v; } }); return e; };
  const V3 = () => ({ x: 0, y: 0, z: 0, set(){ return this; }, copy(){ return this; }, project(){ return this; }, clone(){ return this; } });
  const stage = (src, init, byId, extra) => {
    const store = Object.assign({}, init || {});
    const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
    const doc = { body: mkE(), createElement: () => mkE(), getElementById: (id) => (byId && byId[id]) || mkE(), querySelector: () => null, querySelectorAll: () => [], addEventListener(){}, documentElement: mkE() };
    const api = new Function('window', 'document', 'localStorage', 'setTimeout', 'clearTimeout', 'requestAnimationFrame', 'getComputedStyle', 'THREE', 'module', NET_PRE + src + '\nreturn window.TwOverhead;')(
      { devicePixelRatio: 1, addEventListener(){}, getComputedStyle: () => ({}) }, doc, ls, () => 0, () => {}, () => 0, () => ({}), { Vector3: function(){ return V3(); } }, undefined);
    const m = api.createOverhead({ ANIMAL_RUN_SCALE: 1, _chatEsc: (x) => x, _diceSvg: () => '', _starPaint: () => '', getDisplayName: () => '나', seatScale: () => 1, _wpTmp3: V3(), camera: {}, chatUiMod: {},
      renderer: { domElement: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) } }, seats: [], tricksMod: { BONK_BUBBLE_MARK: '[bonk]' }, focusLevelMod: () => ({}), officeMode: () => false,
      npStarFill: () => '', rtHub: { store: { onMessage(){} } }, ...(extra || {}) });
    return { m, store, api };
  };
  const scenario = (src) => {
    const { m, store } = stage(src);
    const seat = { group: { getWorldPosition(){} }, isMe: false };
    const vis = () => (seat.bubbleEl && seat.bubbleEl.style.display === 'block') ? seat.bubbleEl.children[0]._t : '';
    const r = {};
    m.setSeatHeadBubble(seat, '📱 A', true); r.a0 = vis();
    m.dismissSeatHeadBubble(seat); r.a1 = vis();
    m.setSeatHeadBubble(seat, '안녕', false); r.chat = vis();
    m.setSeatHeadBubble(seat, '📱 A', true); r.back = vis();                       // 채팅이 끝나 같은 상태로
    m.setSeatHeadBubble(seat, '또', false); m.dismissSeatHeadBubble(seat); r.memAfterChatDismiss = seat._statusDismissedFor;   // 채팅 말풍선을 눌러 지움
    m.setSeatHeadBubble(seat, null, true); m.setSeatHeadBubble(seat, '📱 A', true); r.afterOnline = vis();   // 온라인 뒤 같은 앱
    m.setSeatHeadBubble(seat, '📱 B', true); r.other = vis();
    m.setStatusBubbleEnabled(false); r.saved0 = store['tw.statusBubble'];
    return r;
  };
  const R = scenario(MOD);
  chk(R.a0 === '📱 A' && R.a1 === '', '상태 말풍선을 눌러 지우면 사라진다');
  chk(R.chat === '안녕', '  채팅 말풍선은 그대로 뜬다');
  chk(R.back === '', '★ 채팅이 끝나 같은 상태로 돌아와도 다시 안 뜬다(예전엔 채팅이 기억을 지워 다시 떴다)');
  chk(R.memAfterChatDismiss === '📱 A', '  채팅 말풍선을 눌러 지워도 상태 기억은 그대로');
  chk(R.afterOnline === '📱 A' && R.other === '📱 B', '  다른 상태(온라인 · 다른 앱)가 오면 다시 보인다');
  chk(R.saved0 === '0' && stage(MOD, { 'tw.statusBubble': '0' }).m.statusBubbleEnabled() === false && stage(MOD).m.statusBubbleEnabled() === true,
    '  설정 — 끄면 이 PC 에 tw.statusBubble=0 · 다음에 켜도 꺼진 채 · 기본 켜짐');
  /* 말풍선 갈래는 프레임 루프(launcher/frame-loop.js)에 있다 */
  const FL = ["frame-loop.js","parts/launcher/frame-loop.js","app/parts/launcher/frame-loop.js"].map(read).find(Boolean) || '';
  const iChat = FL.indexOf('else if(_chatting){ overheadMod.setSeatHeadBubble(seat, seat.chatBubbleText); }'), iOff = FL.indexOf('else if(!overheadMod.statusBubbleEnabled()){ overheadMod.setSeatHeadBubble(seat, null); }'),
    iSt = FL.indexOf('overheadMod.setSeatHeadBubble(seat, _conf ? _conf.label : focusLevelMod()._mobileBubbleText(_mobApp), true)');
  chk(iChat > 0 && iOff > iChat && iSt > iOff, '★ 설정에서 끄면 상태 말풍선은 안 뜬다 — 프레임 루프 말풍선 갈래(채팅 다음 · 상태 앞)가 정한다(무엇을 보일지는 한 곳)');
  /* mutation test */
  const b1 = MOD.replace('  seat._lastBubbleThink = !!think;   // 지울 때 상태 말풍선이었는지(dismissSeatHeadBubble)\n', '');
  chk(b1 !== MOD && scenario(b1).back !== '', '  mutation test — 상태 말풍선인지 안 적으면 지운 기억이 안 걸려 채팅 뒤 다시 떠 빨강');
  const b2 = MOD.replace('if(seat._lastBubbleThink && seat._lastBubble) seat._statusDismissedFor', 'if(seat._lastBubble) seat._statusDismissedFor');
  chk(b2 !== MOD && scenario(b2).memAfterChatDismiss !== '📱 A', '  mutation test — 채팅 말풍선을 지울 때도 기억하면 상태 기억이 바뀌어 빨강');
  const b3 = MOD.replace("  if(text !== seat._statusDismissedFor){ seat._statusDismissedFor = undefined; return text; }\n  return null;", "  seat._statusDismissedFor = undefined; return text;");
  chk(b3 !== MOD && scenario(b3).back !== '', '  mutation test — 지운 기억을 안 지키면 채팅 뒤 다시 떠 빨강');
  /* ── 5. 🗨️ 발밑으로 뒤집힌 말풍선이 내 메뉴 버튼과 가로로 겹치면 그 밑으로(공지 배너와 같은 판단 _chipBottomOver) */
  say('── 5. 🗨️ 발밑 말풍선이 내 메뉴 버튼에 가리지 않는다');
  const invTop = (src, o) => {
    const chip = mkE(); chip.style.display = o.chipHidden ? 'none' : 'flex'; chip._box = o.box || null;
    const { m } = stage(src, {}, { myStatusChip: chip });
    const np = mkE(); np.style.display = 'block'; np._bottom = 120;
    const seat = { group: { getWorldPosition(){} }, isMe: o.me !== false, _invertLabels: true, namePlateEl: np };
    m.setSeatHeadBubble(seat, '📱 A', true);
    if(o.second) m.setSeatHeadBubble(seat, '📱 A', true);   // 둘째 프레임 — 첫 프레임에 잰 크기(높이 10 · 반폭 5)로 본다
    return parseFloat(seat.bubbleEl.style.top);
  };
  const judge5 = (src) => {
    const r = [];
    const on = { left: 20, right: 80, top: 124, bottom: 300 };   // 이름표(아래변 120) 바로 아래 가로 묶음   // 말풍선 가운데 x 50(가짜 투영 · 캔버스 100 의 가운데)과 가로로 겹침
    r.push([invTop(src, {}) === 126, '칩 사각형이 없으면 이름표 아래변(120) + 6']);
    const mine = invTop(src, { box: on });
    r.push([mine === 306, '★ 가로로 겹치면 메뉴 아래변(300) + 6 — 메뉴 밑으로 비킨다 — ' + mine]);
    r.push([invTop(src, { box: { left: 200, right: 260, top: 124, bottom: 300 } }) === 126, '가로로 안 겹치면(세로메뉴 · 옆에 둔 메뉴) 그대로']);
    r.push([invTop(src, { box: { left: 20, right: 80, top: 700, bottom: 726 }, second: true }) === 126, '★ 가로로는 겹쳐도 라벨 자리보다 아래에 떨어져 있으면(따로 두기로 화면 아래쪽) 그대로 — 뛰어 내려가지 않는다(크기를 안 뒤)']);
    r.push([invTop(src, { box: { left: 20, right: 80, top: 126, bottom: 300 } }) === 306, '★ 처음 뜨는 프레임(말풍선 높이를 모름)은 위변이 말풍선 자리와 같아도 겹침으로 본다 — 한 프레임 깔렸다 뛰지 않게']);
    r.push([invTop(src, { box: { left: 20, right: 80, top: 135, bottom: 300 }, second: true }) === 306 && invTop(src, { box: { left: 20, right: 80, top: 136, bottom: 300 }, second: true }) === 126, '경계 — 크기를 안 뒤(높이 10) 칩 위변이 말풍선 아래변(136)보다 위면 겹침, 같거나 아래면 그대로']);
    r.push([invTop(src, { box: { left: 49, right: 80, top: 124, bottom: 300 } }) === 306 && invTop(src, { box: { left: 51, right: 80, top: 124, bottom: 300 } }) === 126, '경계 — 처음 프레임(반폭 아직 0)은 말풍선 가운데가 칩 안이어야 겹침']);
    r.push([invTop(src, { box: on, me: false }) === 126, '남의 말풍선은 내 메뉴를 보지 않는다']);
    r.push([invTop(src, { box: on, chipHidden: true }) === 126, '메뉴가 숨었으면(런처 · 이동 모드) 보지 않는다']);
    return r;
  };
  judge5(MOD).forEach(([ok, msg]) => chk(ok, '  ' + msg));
  const b5 = MOD.replace("if(seat.isMe) _bubTop = Math.max(_bubTop, _chipBottomOver(", "if(false) _bubTop = Math.max(_bubTop, _chipBottomOver(");
  chk(b5 !== MOD && judge5(b5).some(([ok]) => !ok), '  mutation test — 말풍선이 메뉴를 안 보면 가려 빨강');
  const b6 = MOD.replace('if(!b || !(b.right > x - halfW && b.left < x + halfW)) return -Infinity;', 'if(!b) return -Infinity;');
  chk(b6 !== MOD && judge5(b6).some(([ok]) => !ok), '  mutation test — 가로 겹침을 안 보면 빨강');
  const b7 = MOD.replace("const b = chip && chip.style.display !== 'none' ? chip._box : null;", 'const b = chip ? chip._box : null;');
  chk(b7 !== MOD && judge5(b7).some(([ok]) => !ok), '  mutation test — 숨은 메뉴도 피하면 빨강');
  const b8 = MOD.replace('  if(b.top >= top + h) return -Infinity;\n', '');
  chk(b8 !== MOD && judge5(b8).some(([ok]) => !ok), '  mutation test — 아래에 떨어진 메뉴까지 피하면 빨강');
  const b10 = MOD.replace('el._bxfH == null ? Infinity : el._bxfH)', 'el._bxfH || 0)');
  chk(b10 !== MOD && judge5(b10).some(([ok]) => !ok), '  mutation test — 처음 프레임에 말풍선 높이를 0 으로 보면 빨강');
  const b11 = MOD.replace('el._bxfH == null ? Infinity : el._bxfH)', 'Infinity)');
  chk(b11 !== MOD && judge5(b11).some(([ok]) => !ok), '  mutation test — 크기를 안 뒤에도 높이를 무한으로 보면(아래에 떨어진 메뉴까지 피함) 빨강');
  const b9 = MOD.replace('if(seat.isMe) _bubTop = Math.max(_bubTop, _chipBottomOver(', '_bubTop = Math.max(_bubTop, _chipBottomOver(');
  chk(b9 !== MOD && judge5(b9).some(([ok]) => !ok), '  mutation test — 남의 말풍선까지 내 메뉴를 피하면 빨강');
  /* ── 6. 📢 발밑으로 뒤집힌 공지 띠도 내 메뉴 버튼을 피한다 — 진짜 setSeatNamePlate 가 부르는 공지 갱신을 돌린다 */
  say('── 6. 📢 발밑 공지 띠가 내 메뉴 버튼에 가리지 않는다');
  const annTop = (src, o) => {
    const chip = mkE(); chip.style.display = o.chipHidden ? 'none' : 'flex'; chip._box = o.box || null;
    let onAnn = null;
    const { m } = stage(src, {}, { myStatusChip: chip }, {
      // 캔버스를 위로 40 밀어 캐릭터 머리가 화면 위쪽(y 10)에 오게 — 라벨이 발밑으로 뒤집힌다
      renderer: { domElement: { getBoundingClientRect: () => ({ left: 0, top: -40, width: 100, height: 100 }) } },
      rtHub: { store: { onMessage(t, fn){ if(t === 'announce') onAnn = fn; } } },
    });
    onAnn({ text: '점검', until: Date.now() + 5000 });
    const np = mkE(); np.offsetWidth = 0; np.offsetHeight = 0;   // 이름표 높이 0 — 이름표 아래변 = 발밑(10) + 5 = 15
    const ann = mkE(); ann.appendChild(mkE());
    if(o.unknown){ ann.offsetWidth = 0; ann.offsetHeight = 0; }   // 숨었다 처음 뜨는 프레임 — 크기를 아직 모른다
    const seat = { group: { getWorldPosition(){} }, isMe: true, namePlateEl: np, announceEl: ann };
    m.setSeatNamePlate(seat, 1, '나', null, null);
    return seat._invertLabels ? parseFloat(ann.style.top) : NaN;
  };
  const judge6 = (src) => {
    const r = [];
    const on = { left: 20, right: 80, top: 21, bottom: 300 };   // 공지 띠 자리(위변 20 · 가운데 x 50)와 겹치는 가로 묶음
    r.push([annTop(src, {}) === 20, '칩 사각형이 없으면 이름표 아래변(15) + 5']);
    r.push([annTop(src, { box: on }) === 305, '★ 겹치면 메뉴 아래변(300) + 5 로 내려간다']);
    r.push([annTop(src, { box: { left: 200, right: 260, top: 21, bottom: 300 } }) === 20, '가로로 안 겹치면 그대로']);
    r.push([annTop(src, { box: { left: 20, right: 80, top: 700, bottom: 726 } }) === 20, '★ 라벨 자리보다 아래에 떨어진 메뉴(따로 두기)는 피하지 않는다']);
    r.push([annTop(src, { box: on, chipHidden: true }) === 20, '메뉴가 숨었으면 보지 않는다']);
    r.push([annTop(src, { box: on, unknown: true }) === 305, '★ 처음 뜨는 프레임(공지 띠 크기를 모름)에도 겹친 메뉴를 피한다']);
    return r;
  };
  judge6(MOD).forEach(([ok, msg]) => chk(ok, '  ' + msg));
  for(const [name, from, to] of [
    ['공지 띠가 메뉴를 안 봄', '_top = Math.max(_top, _chipBottomOver(p.x,', '_top = Math.max(_top, -Infinity, (p.x,'],
    ['공지 띠가 라벨 자리 대신 투영점 · 폭 0 으로 봄', '_chipBottomOver(p.x, ((_as && _as.w) || 200) / 2, _top,', '_chipBottomOver(p.x, 0, p.y,'],
    ['처음 프레임에 높이를 0 으로 봄', '_as ? _as.h : Infinity', '(_as && _as.h) || 0'],
  ]){
    const bad = MOD.replace(from, to);
    let caught; try{ caught = bad !== MOD && judge6(bad).some(([ok]) => !ok); }catch(_){ caught = true; }
    chk(caught, '  mutation test — ' + name + ' → 빨강');
  }
  /* 공지 배너도 같은 함수 하나를 부른다(판단이 두 곳으로 갈라지지 않게) */
  chk((MOD.match(/_chipBottomOver\(/g) || []).length === 3 && !/myStatusChip'\)\.getBoundingClientRect|_chip\.getBoundingClientRect/.test(MOD), '  공지 · 말풍선이 _chipBottomOver 하나를 부른다(칩을 따로 재는 곳 없음)');
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
