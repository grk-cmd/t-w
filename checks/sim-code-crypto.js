/* ═══ 🔐 sim-code-crypto.js — 🔐 캐릭터 코드 암호화(encryptCode · decryptCode 모듈 구조 (2026-10-14 신설 · 앱 FSD 45번) ═══════════════
   app.js 의 캐릭터 코드 암호화 구역 본문 을 parts/character/code-crypto.js 로 옮겼다(글자 그대로 · 바뀐 줄 0 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(캐릭터 코드 암호화 검사들).
   여기서는 모듈 모양을 본다(만들어 보기 · 내놓는 이름).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(_b64 · _deriveKey · _unb64 · decryptCode · encryptCode)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   ・4절: 진짜 코어(vendor/char-core 빌드 사본)로 만들고 되살려 본다 — 그림 주소 → 캔버스 · 커미션 이름 · 동물 그림만 줄이기 · format 오류
     · 공개 코드(encodePublic → 비밀번호 없이 되살림) · 머리 가르기(isPublicCode · isCloneCode) · 불러오기 검사(이 앱 버킷 주소는 받고 남의 주소는 invalid)
     (DCC1 칸 · 옛 코드 읽기 호환은 코어 시험 packages/char-core/tests/clone-code.test.ts 가 옛 앱 표본으로 본다)
   [실행] code-crypto.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ["code-crypto.js","parts/character/code-crypto.js","app/parts/character/code-crypto.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — code-crypto.js'); process.exit(2); }

const FN_DEPS = ["charDef","loadImg","newCanvas","storageBucket"];
const VAL_DEPS = ["charCore"];
const GET_DEPS = [];
const SET_DEPS = [];
const EXPORTS = ["_b64","_deriveKey","_unb64","decryptCode","encryptCode","encodePublic","isPublicCode","isCloneCode"];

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
    src + '\nreturn window.TwCodeCrypto;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined);
  return api.createCodeCrypto(deps);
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
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwCodeCrypto = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createCodeCrypto(deps){', 'function createCodeCrypto(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm] of breaks){
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}

say('── 4. 진짜 코어로 만들고 되살린다');
const CORE = ['vendor/char-core/char-core.iife.js', 'app/vendor/char-core/char-core.iife.js', 'apps/desktop/app/vendor/char-core/char-core.iife.js'].map(read).find(Boolean);
if(!CORE){ say('  ? 원본 못 찾음 — vendor/char-core/char-core.iife.js'); process.exit(2); }
async function live(mod){
  const g = {}; new Function('self', CORE + '\n;self.TwCharCore = TwCharCore;')(g);
  const win = {};
  new Function('window', 'document', 'module', mod)(win, { createElement: () => { throw new Error('줄이기 실패 시험'); } }, undefined);
  const shrunk = [];
  const loadImg = async (u) => { shrunk.push(u); return { src: u }; };
  const newCanvas = () => { const c = { drawn: null }; c.getContext = () => ({ drawImage: (im) => { c.drawn = im.src; } }); return c; };
  const BUCKET = 'together-working.firebasestorage.app';
  const m = win.TwCodeCrypto.createCodeCrypto({ charCore: g.TwCharCore, charDef: (skin, face, blink, top, bot) => ({ type: 'creator', skin, face, blink, top, bot }), loadImg, newCanvas, storageBucket: () => BUCKET });
  const cv = (u) => ({ toDataURL: () => u });
  const F = 'data:image/png;base64,RkFDRQ==', B = 'data:image/png;base64,QkxJTks=', A = 'data:image/png;base64,QU5JTQ==';
  const OWN = 'https://firebasestorage.googleapis.com/v0/b/' + BUCKET + '/o/users%2Fabc%2Fear.png?alt=media';
  const r = {};
  const human = await m.decryptCode(await m.encryptCode({ skin: 2, face: cv(F), blink: cv(B), top: 't', bot: 'b', deskGlb: 'Rw==', isCommission: true, commName: '' }, 'pw'), 'pw');
  r.canvas = human.face.drawn === F && human.blink.drawn === B && human.skin === 2 && human.type === 'creator';
  r.comm = human.isCommission === true && human.commName === '커미션' && human.deskGlb === 'Rw==';
  shrunk.length = 0;
  await m.encryptCode({ face: cv(F), blink: cv(B), animal: true, animalBody: A, animalEarPaintL: 'https://u' }, 'pw');
  r.shrink = shrunk.length === 1 && shrunk[0] === A;      // dataURL 동물 그림만 줄이러 간다 · 얼굴 · 깜빡임 · 주소는 안 간다
  try{ await m.decryptCode('DCK1.desk.AAAA', 'pw'); r.format = false; }catch(e){ r.format = e.message === 'format'; }
  r.helpers = m._unb64(m._b64(new Uint8Array([0, 255, 7]).buffer)).join() === '0,255,7';
  const pub = await m.encodePublic({ skin: 1, face: cv(F), blink: cv(B), top: 't', bot: 'b', earPicL: OWN });
  const back = await m.decryptCode(pub, '');
  r.pub = pub.startsWith('DCP1.') && back.face.drawn === F && back.earPicL === OWN;     // 공개 코드 · 이 앱 버킷 주소는 받는다
  r.heads = m.isPublicCode(pub) && !m.isPublicCode('DCC1.x') && m.isCloneCode(pub) && m.isCloneCode('DCC1.x') && !m.isCloneCode('DCK1.x') && !m.isCloneCode(null);
  try{ await m.decryptCode(await m.encodePublic({ face: cv(F), blink: cv(B), earPicL: 'https://x/track.png' }), ''); r.invalid = false; }catch(e){ r.invalid = e.message === 'invalid'; }
  return r;
}
const okLive = (r) => r.canvas && r.comm && r.shrink && r.format && r.helpers && r.pub && r.heads && r.invalid;
(async () => {
  let r; try{ r = await live(MOD); }catch(e){ r = { err: e }; }
  if(r.err) say('  · 던진 것: ' + String(r.err && r.err.message || r.err).slice(0, 120));
  chk(r.canvas, '되살린 얼굴 · 깜빡임은 코드에 실린 그림을 그린 캔버스다');
  chk(r.comm, '커미션 이름이 비면 «커미션» · 책상 칸은 그대로 돌아온다');
  chk(r.shrink, '동물 그림 중 dataURL 만 줄이러 간다(얼굴 · 깜빡임 · 주소는 안 줄인다)');
  chk(r.format, 'DCC1 이 아니면 format 오류(char-code.js 가 이 글로 안내를 가른다)');
  chk(r.helpers, '_b64 · _unb64 가 바이트를 그대로 오간다(DCK1 · 커미션 코드가 쓴다)');
  chk(r.pub, '공개 코드(encodePublic) — DCP1 머리 · 비밀번호 없이 되살림 · 이 앱 버킷의 귀 그림 주소는 받는다');
  chk(r.heads, '머리 가르기 — isPublicCode(DCP1) · isCloneCode(DCC1 · DCP1 · 그 밖은 아님)');
  chk(r.invalid, '남의 주소가 든 코드는 invalid(char-code.js 가 E-CHAR-32 로 알린다)');
  for(const [name, f] of [
    ['커미션 이름 채우기 빠짐', m => m.replace("if(_d.isCommission && !_d.commName) _d.commName='커미션';", '')],
    ['줄이기를 안 넘김', m => m.replace('{ shrinkDataUrl: _shrinkDataUrl }', '{ shrinkDataUrl: async (u)=>u||null }')],
    ['버킷을 안 넘김', m => m.replace('{ bucket: storageBucket() }', '{}')],
    ['공개 코드를 비밀번호 코드로 만듦', m => m.replace("return charCore.encodePublicCode(def, { shrinkDataUrl: _shrinkDataUrl });", "return charCore.encodeCloneCode(def, '', { shrinkDataUrl: _shrinkDataUrl });")],
    ['얼굴을 주소 그대로 둠', m => m.replace('Object.assign(charDef(skin,fc,bc,top,bot),rest)', 'Object.assign(charDef(skin,_f,_b,top,bot),rest)')],
  ]){
    const m2 = f(MOD);
    let r2; try{ r2 = await live(m2); }catch(_){ r2 = {}; }
    chk(m2 !== MOD && !okLive(r2), name + ' → 빨강' + (m2 !== MOD ? '' : ' — 바꿀 글을 못 찾음'));
  }
  say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
