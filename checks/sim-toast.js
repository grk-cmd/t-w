/* ═══ 🍞 sim-toast.js — 🍞 토스트 · 저장 실패 문구 모듈 구조 (2026-10-16 신설 · 구역 떼기 C · w2) ═══════════════
   app.js 의 토스트 · 저장 실패 문구 본문 을 parts/shared/toast.js 로 옮겼다(글자 그대로 · 바뀐 줄 0 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(4절 — 가짜 DOM · 타이머로 띄우기 · 끄기 · 그림 · 시간 경계 · 거부 문구).
   여기서는 모듈 모양을 본다(app.js 연결 · html 순서 글자 찾기는 #1221 에서 걷었다).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(_saveFailMsg · toast)
   ・4절: 동작 — 순수 판정 · 가짜 객체로 입력 → 출력 · 경계값(옮기기 전 app.js 글로도 같은 판정이 돈다)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] app.js · desk-companion-prototype.html · toast.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const SRC = read('app.js'), HTML = read('desk-companion-prototype.html');
if(!SRC || !HTML){ say('  ? 원본 못 찾음 — app.js · desk-companion-prototype.html'); process.exit(2); }
const MOD = ["toast.js","parts/shared/toast.js","app/parts/shared/toast.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — toast.js'); process.exit(2); }
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1 ');

const FN_DEPS = [];
const VAL_DEPS = [];
const GET_DEPS = [];
const SET_DEPS = [];
const EXPORTS = ["_saveFailMsg","hold","toast"];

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
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module', 'MutationObserver', 'ResizeObserver',
    src + '\nreturn window.TwToast;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined, class { observe(){} disconnect(){} }, class { observe(){} disconnect(){} });
  return api.createToast(deps);
}

function judgeAll(mod, app, html){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  let out = null, err = null;
  try{ out = build(mod); }catch(e){ err = e; }
  t(!err && out && typeof out === 'object', '만들 때 던지지 않는다' + (err ? ' — ' + String(err.message || err).slice(0, 80) : ''));
  t(out && EXPORTS.every(n => n in out) && Object.keys(out).length === EXPORTS.length, '내놓는 이름 ' + EXPORTS.length + '개' + (EXPORTS.length ? ' — ' + EXPORTS.join(' · ') : ''));
  return r;
}

const rows = judgeAll(MOD, SRC, HTML);
rows.forEach(([ok, msg], i) => { if(i === 0) say('── 1. 만들 때'); chk(ok, msg); });
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwToast = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createToast(deps){', 'function createToast(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm, fa, fh] of breaks){
  const m2 = fm ? fm(MOD) : MOD, a2 = fa ? fa(SRC) : SRC, h2 = fh ? fh(HTML) : HTML;
  const changed = m2 !== MOD || a2 !== SRC || h2 !== HTML;
  let rows2; try{ rows2 = judgeAll(m2, a2, h2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}

/* ── 4. 동작 — 가짜 DOM · 타이머 위에서 토스트 띄우기 · 지우기 · 저장 실패 문구(옮기기 전 app.js 글로도 같은 판정이 돈다) */
say('── 4. 동작 — 토스트 · 저장 실패 문구');
{
  const PREMOVE = !!process.env.TW_PREMOVE;
  const load = () => {
    const log = { timers: [], cleared: [] };
    let seq = 0;
    const el = { textContent: '', cls: new Set(), kids: [], tail: [], on: {}, classList: null, prepend(n){ this.kids.unshift(n); },
      appendChild(n){ this.tail.push(n); }, addEventListener(k, fn){ (this.on[k] = this.on[k] || []).push(fn); } };
    el.classList = { add: (c) => el.cls.add(c), remove: (c) => el.cls.delete(c), contains: (c) => el.cls.has(c) };
    Object.defineProperty(el, 'textContent', { get(){ return this._t; }, set(v){ this._t = v; this.kids = []; this.tail = []; } });
    const doc = { getElementById: (id) => id === 'toast' ? el : null, createElement: (t) => ({ tag: t, style: {}, ls: {}, addEventListener(k, fn){ this.ls[k] = fn; } }), createTextNode: (x) => ({ text: x }) };
    /* 클립보드 — 부른 글을 적어 두고, 약속(then)은 손으로 풀어 본다(fail 이면 거절) */
    const clip = { calls: [], fail: false, pend: [] };
    const nav = { clipboard: { writeText: (x) => { clip.calls.push(x); return { then: (ok, no) => clip.pend.push(clip.fail ? no : ok) }; } } };
    log.clip = clip;
    const st = (fn, ms) => { const id = ++seq; log.timers.push({ id, fn, ms }); return id; };
    const ct = (id) => log.cleared.push(id);
    let api;
    if(!PREMOVE){
      const w = {}; new Function('window', 'module', 'document', 'setTimeout', 'clearTimeout', 'navigator', MOD)(w, undefined, doc, st, ct, nav);
      api = w.TwToast.createToast({});
    } else {
      const a = SRC.indexOf('/* --- toast --- */'), b = SRC.indexOf('/* ============================================================ ANIM', a);
      api = new Function('document', 'setTimeout', 'clearTimeout', SRC.slice(a, b) + '\nreturn { toast, _saveFailMsg };')(doc, st, ct);
    }
    return { api, log, el };
  };
  const { api, log, el } = load();
  const M = api._saveFailMsg;
  const ADMIN = '권한이 없어요 — 관리자 계정으로 로그인했는지 확인해 주세요', NET = '저장에 실패했어요 — 인터넷 연결을 확인해 주세요';
  chk(M({ code: 'PERMISSION_DENIED' }) === ADMIN && M({ message: 'permission-denied: x' }) === ADMIN && M({ code: 'permission_denied' }) === ADMIN && M({ message: 'Client: PERMISSION DENIED' }) !== ADMIN, '_saveFailMsg — 규칙 거부(PERMISSION_DENIED · permission-denied · 대소문자 무관)면 «관리자 계정으로 로그인» 안내(띄어쓰기 사이는 아님)');
  chk(M({ code: 'unavailable' }) === NET && M(null) === NET && M(undefined, '') === NET && M({ message: 'x' }, '전송 실패') === '전송 실패', '  그 밖엔 넘겨 준 문구 · 없거나 빈 글이면 «인터넷 연결을 확인해 주세요»');
  chk(M({ code: 'PERMISSION_DENIED' }, '전송 실패') === ADMIN, '  거부면 넘겨 준 문구보다 권한 안내가 먼저');
  api.toast('안녕');
  chk(el.textContent === '안녕' && el.cls.has('on') && log.timers[0].ms === 1900 && !el.kids.length, 'toast — 글(textContent)을 넣고 on · 1.9초 뒤 끈다');
  log.timers[0].fn();
  chk(!el.cls.has('on'), '  시간이 되면 on 을 뗀다');
  api.toast('<b>x</b>', 'icon.png', 5000);
  chk(el.textContent === '<b>x</b>' && el.kids.length === 1 && el.kids[0].tag === 'img' && el.kids[0].src === 'icon.png' && /width:16px/.test(el.kids[0].style.cssText) && log.timers[1].ms === 5000, '  그림은 글 앞에 img 로 끼운다(글은 HTML 로 안 읽는다) · 시간을 주면 그만큼');
  chk(log.cleared[1] === log.timers[0].id, '  새 토스트는 앞 타이머를 지운다(먼저 꺼지지 않게)');
  api.toast('a', null, 0); api.toast('b', null, -5); api.toast('c', null, '3000');
  chk(log.timers.slice(2).every(t => t.ms === 1900), '  경계 — 0 · 음수 · 숫자 아닌 시간은 1.9초');
  api.toast('d', '');
  chk(!el.kids.length, '  빈 그림 주소는 img 를 안 만든다');
  /* 문구 안 \n 은 줄바꿈 — .toast 규칙의 white-space:pre-line 이 맡는다(글은 textContent 그대로). 규칙에서 빼면 빨강인지도 같이 굴려 본다 */
  const preLine = (h) => /\.toast\{[^}]*white-space:pre-line;/.test(h);
  api.toast('첫 줄\n둘째 줄');
  chk(preLine(HTML) && !preLine(HTML.replace(/(\.toast\{[^}]*)white-space:pre-line;/, '$1')) && el.textContent === '첫 줄\n둘째 줄' && !/innerHTML/.test(strip(MOD)), '  toast 는 pre-line — 문구 안 \\n 을 줄바꿈으로(글은 textContent 그대로 · innerHTML 안 씀)');
  /* 📋 누르면 복사 — 같은 토스트 끝에 «복사했어요» · 남은 시간 + 1.5초 (옮기기 전 app.js 글에는 없는 기능이라 모듈에서만) */
  if(!PREMOVE){
    const clip = log.clip, click = () => (el.on.click || []).forEach(f => f());
    chk((el.on.click || []).length === 1, '  누르기 — 클릭 받기는 한 번만 단다(토스트를 여러 번 띄워도)');
    api.toast('저장 실패 E-1017-AB', 'icon.png', 4000);
    const nT = log.timers.length;
    click();
    chk(clip.calls.length === 1 && clip.calls[0] === '저장 실패 E-1017-AB' && !el.tail.length, '  누르면 복사 함수가 보이는 글 그대로 불린다(그림 · 표시 빼고) — 복사가 끝나기 전엔 표시 없음');
    clip.pend.shift()();
    const tm = log.timers[log.timers.length - 1];
    chk(el.tail.length === 1 && el.tail[0].text === ' (복사했어요)' && el.kids.length === 1 && el.cls.has('on'), '  복사가 되면 같은 토스트 글 끝에 « (복사했어요)» — 새 토스트로 덮지 않음 · 그림 그대로');
    chk(log.timers.length === nT + 1 && tm.ms > 4000 && tm.ms <= 5500 && log.cleared.includes(log.timers[nT - 1].id), '  사라지는 타이머 = 남은 시간 + 1.5초(앞 타이머는 지운다)');
    click(); clip.pend.shift()();
    chk(clip.calls[1] === '저장 실패 E-1017-AB' && el.tail.length === 1, '  다시 눌러도 원래 글만 복사 · 표시는 한 번만');
    api.toast('하나'); click(); api.toast('둘'); clip.pend.shift()();
    chk(clip.calls[2] === '하나' && !el.tail.length && el.textContent === '둘', '  복사 중에 새 토스트가 뜨면 표시를 안 붙인다(새 글을 건드리지 않음)');
    clip.fail = true; click(); clip.pend.shift()();
    chk(el.tail.length === 1 && el.tail[0].text === ' (복사하지 못했어요)', '  복사가 거절되면 « (복사하지 못했어요)»');
    clip.fail = false; el.cls.delete('on'); const n0 = clip.calls.length; click();
    chk(clip.calls.length === n0, '  꺼진 토스트는 눌러도 복사 안 함');
    /* 🔘 안내 단추(네 번째 인자 action) — 글 끝에 [라벨] · 누르면 복사하지 않고 onClick 만 · 토스트는 닫는다 */
    let went = 0, stopped = 0;
    api.toast('기기를 모두 썼어요', undefined, 7000, { label: '설정 열기', onClick: () => { went++; } });
    const btn = el.tail[el.tail.length - 1], nClip = clip.calls.length;
    chk(btn && btn.tag === 'button' && btn.textContent === '[설정 열기]' && log.timers[log.timers.length - 1].ms === 7000, '  action → 글 끝에 단추 [설정 열기] · 시간은 넘겨 준 대로');
    btn.ls.click({ stopPropagation(){ stopped++; } });
    chk(went === 1 && stopped === 1 && !el.cls.has('on') && clip.calls.length === nClip, '  단추를 누르면 onClick 한 번 · 눌림이 토스트로 번지지 않음(복사 안 함) · 토스트를 닫는다');
    api.toast('단추 없는 글'); api.toast('반쪽 action', undefined, 0, { label: '라벨만' });
    chk(!el.tail.length, '  action 이 없거나 onClick 이 없으면 단추를 안 만든다(다음 토스트에 단추가 남지도 않음)');
    /* ⏳ hold — 내릴 때까지 떠 있는 한 줄(«접속 중…»). 내리면 끄고, 그 사이 다른 토스트가 떴으면 그 토스트는 건드리지 않는다 */
    const release = api.hold('접속 중…');
    chk(el.textContent === '접속 중…' && el.cls.has('on') && log.timers[log.timers.length - 1].ms === 60000, '  hold — 글을 넣고 켠다 · 내리기를 잊어도 60초 뒤에는 꺼진다');
    release();
    chk(!el.cls.has('on'), '  hold — 돌려준 함수로 내린다');
    const release2 = api.hold('접속 중…'); api.toast('저장했어요'); release2();
    chk(el.cls.has('on') && el.textContent === '저장했어요', '  hold — 그 사이 다른 토스트가 떴으면 내리기는 그 토스트를 건드리지 않는다');
    const holdBroke = MOD.replace('    if(seq !== toastSeq) return;\n', '');
    { const w = {}; const el2 = { cls: new Set(), classList: null, addEventListener(){}, prepend(){}, appendChild(){} }; el2.classList = { add: (c) => el2.cls.add(c), remove: (c) => el2.cls.delete(c), contains: (c) => el2.cls.has(c) };
      new Function('window', 'module', 'document', 'setTimeout', 'clearTimeout', 'navigator', holdBroke)(w, undefined, { getElementById: () => el2 }, () => 1, () => {}, {});
      const a2 = w.TwToast.createToast({}); const r2 = a2.hold('x'); a2.toast('y'); r2();
      chk(holdBroke !== MOD && !el2.cls.has('on'), '  mutation test — 내리기가 남의 토스트까지 끄면 빨강'); }
    const onRule = (h) => /\.toast\.on\{[^}]*pointer-events:auto;[^}]*cursor:pointer;/.test(h) && /\.toast\{[^}]*pointer-events:none;/.test(h);
    chk(onRule(HTML) && !onRule(HTML.replace(/(\.toast\.on\{[^}]*)pointer-events:auto;/, '$1')), '  html — 켜진 토스트(.toast.on)만 클릭 받기 · 손 모양(꺼진 토스트는 통과)');
  }
}

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
