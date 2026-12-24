/* ═══ 🩹 sim-fix-0923.js — 2026-09-23 제보 다섯 건 (개정 65 신설) ═══════════════════════════════════
   ・1절: 🎰 보관함 모자를 빼면 기본 모자도 빠짐 — 가챠 = stackable(입구 두 곳) · 숫자키 맵 착용 목록의 넣기/빼기
   ・3절: 🎨 게시글 글자 배경색 — 서식 태그(FONT·B·STRONG·I·EM·U)의 style 을 남긴다(값은 다섯 속성만)
   ・5절: 🫨 말랑이 제자리 떨림 — 짧은 간격으로 세 번째 돌아서려 하면 쉰다
   [실행] app.js · mallang.js · premium-assets.js 가 있는 폴더에서. */
'use strict';
const _MI_JOIN = require('./sim-renderer-src.js').joinRenderer;   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const SRC = _MI_JOIN(read('app.js')), ML = read('mallang.js'), PA = read('premium-assets.js');   // loadLocal 은 여러 모듈에 있어 이 모듈 글에서 따로 뽑는다
if(!SRC || !ML){ say('  ? 원본 못 찾음 — app.js · mallang.js'); process.exit(2); }
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
const CODE = strip(SRC);
const grab = (src, name) => { const i = src.indexOf('function ' + name + '('); if(i < 0) return ''; let k = src.indexOf('{', i), d = 0;
  for(; k < src.length; k++){ if(src[k] === '{') d++; else if(src[k] === '}' && --d === 0) return src.slice(i, k + 1); } return ''; };

say('── 1. 🎰 가챠 = stackable · 숫자키 맵');
{
  const N = new Function(grab(SRC, '_normPartRec') + ' return _normPartRec;')();
  chk(N({ id:'g', gacha:true, stackable:false }).stackable === true, '옛 가챠 파츠(stackable:false) → true');
  chk(N({ id:'n', stackable:false }).stackable === false, '일반 파츠는 그대로');
  /* 입구 두 곳은 글 모양이 아니라 진짜 함수를 돌려 본다 — 합치기 규칙을 옮겨도 판정이 안 깨지게 */
  const IN = new Function('accountStore', 'document', [
    "const SAVED_PARTS_KEY = 'tw.savedParts', CATALOG_ORDER_LAST = 9999; let savedParts = [];",
    'const log = [], seats = [];',
    'const persistSavedParts = () => {}, applyClothVisibility = () => {}, unequipPartFromSeat = () => {}, fitModel = () => {}, layoutSeats = () => {};',
    'const refitSeatAfterParts = () => {};',   // 다시 맞추기 한 벌(seat-refit.js — 판정은 sim-seat-refit)
    'const renderLauncher = () => {}, refreshWdPreviewChar = () => {}, renderWardrobe = () => {}, _remeasureRideHeadTop = () => {};',
    'const gachaMod = { pruneUnownedGachaParts: () => {} }, partEntryXf = (e) => e && e.xf;',
    "const partEntryId = (e) => typeof e === 'string' ? e : (e && e.id), entriesForCat = (def, c) => [].concat(def.equippedParts[c]);",
    "const alignPartCats = () => 0, wdDraftDef = () => null;",
    'const equipPartOnSeat = (s, cat, rec, opt) => { log.push([rec.id, opt.stackableXf]); };',
    ['_normPartRec', 'mergeCatalogList', 'mergeCatalogIntoSavedParts'].map(n => grab(SRC, n)).join('\n') + '\n' + grab(PA, 'loadLocal'),
    'return { load: loadLocal, merge: mergeCatalogIntoSavedParts, parts: () => savedParts, seats, log };',
  ].join('\n'));
  const doc = { getElementById: () => null };
  const old = [{ id:'g1', cat:'hat', gacha:true, stackable:false }, { id:'n1', cat:'hat', stackable:false }];
  let E = IN({ get: () => JSON.stringify(old) }, doc);
  E.load();
  chk(E.parts().find(p => p.id === 'g1').stackable === true && E.parts().find(p => p.id === 'n1').stackable === false, '입구 ① 계정 칸 읽기(loadLocal) — 옛 가챠 기록을 읽으면 stackable · 일반 파츠는 그대로');
  E = IN({ get: () => '[]' }, doc);
  E.seats.push({ charDef:{ equippedParts:{ hat:[{ id:'hat0', xf:{} }, { id:'g2', xf:{ y:1 } }] } } });
  E.merge({ g2:{ cat:'hat', gacha:true, stackable:false }, n2:{ cat:'hat', stackable:false } });
  const g2 = E.parts().find(p => p.id === 'g2');
  chk(g2 && g2.stackable === true && E.parts().find(p => p.id === 'n2').stackable === false, '입구 ② 카탈로그(mergeCatalogIntoSavedParts) — 서버가 stackable:false 로 보낸 가챠 파츠도 stackable');
  chk(E.log.length === 1 && E.log[0][0] === 'g2' && E.log[0][1] && E.log[0][1].y === 1, '  그래서 착용 중인 가챠 파츠는 겹쳐 달기(자기 xf)로 다시 붙는다');
  const body = ['partEntryId', 'isPartEntryContainer', 'entriesForCat', '_flattenCatContainer', 'addEntryToCat', 'removeEntryFromCat'].map(n => grab(SRC, n)).join('\n');
  const F = new Function(body + ' return { add:addEntryToCat, rm:removeEntryFromCat, list:entriesForCat };')();
  const hat = { id:'hat', xf:{} }, rib = { id:'rib', xf:{} };
  let def = { equippedParts:{ hat:{ 0:hat, 1:rib } } };
  F.add(def, 'hat', { id:'gacha', xf:{} });
  chk(Array.isArray(def.equippedParts.hat) && F.list(def, 'hat').map(e => e.id).join() === 'hat,rib,gacha', '숫자키 맵에 넣기 → 펴서 셋(예전: [맵, 새것] 으로 싸여 모자·리본이 안 보임)');
  def = { equippedParts:{ hat:{ 0:hat, 1:rib } } };
  F.rm(def, 'hat', 'rib');
  chk(def.equippedParts.hat && def.equippedParts.hat.id === 'hat', '숫자키 맵에서 빼기 → 그 하나만 빠지고 기본 모자는 남는다(예전: 아무것도 안 빠짐)');
  def = { equippedParts:{ hat:[hat, { id:'gacha' }] } }; F.rm(def, 'hat', 'gacha');
  chk(def.equippedParts.hat === hat, '배열에서 가챠만 빼기 → 기본 모자 하나로(예전과 같음)');
}

say('── 3. 🎨 서식 태그의 배경색');
{
  const m = CODE.match(/const _MH_ALLOWED_ATTRS = (\{[\s\S]*?\});/);
  let A = null; try{ A = new Function('return ' + m[1])(); }catch(_){}
  chk(!!A, '허용 속성 표를 읽었다');
  if(A){
    chk(A.FONT.includes('style') && A.FONT.includes('color') && A.FONT.includes('size'), 'FONT — color · size · style');
    chk(['B', 'STRONG', 'I', 'EM', 'U'].every(t => A[t] && A[t].includes('style')), 'B · STRONG · I · EM · U — style');
    chk(!A.A.includes('style') && !A.IMG.includes('style'), 'A · IMG 는 그대로(style 없음)');
  }
  const sn = (CODE.match(/const _MH_STYLE_OK = [^\n]*/) || [''])[0];
  chk(/\^\(color\|background-color\|font-size\|font-weight\|font-style\)\\s\*:/.test(sn), 'style 값은 여전히 다섯 속성만(position 등은 지워진다)');
}


say('── 5. 🫨 말랑이 제자리 떨림');
{
  const T = new Function('Math', 'const REST_MIN = 60, REST_MAX = 180; const JITTER_GAP_F = 40, JITTER_TURNS = 3;' + grab(ML, 'turnOrRest') + ' return turnOrRest;')(Object.assign(Object.create(Math), { random:()=>0 }));
  let g = { vx:0.5, rest:0 };
  const walk = (n)=>{ g._sinceTurn = (g._sinceTurn == null) ? 40 : g._sinceTurn + n; };
  walk(1); T(g); chk(g.vx === -0.5 && g.rest === 0, '처음 막힘 → 돌아선다');
  walk(1); T(g); chk(g.vx === 0.5 && g.rest === 0, '바로 또 막힘 → 한 번 더 돌아선다');
  walk(1); T(g); chk(g.vx === 0.5 && g.rest === 60, '세 번째 짧은 간격 → 뒤집지 않고 쉰다');
  g = { vx:0.5, rest:0 }; walk(1); T(g); walk(200); T(g); walk(200); T(g); walk(200); T(g);
  chk(g.rest === 0 && g.vx === 0.5 && g._turnN === 1, '평소 걸음(벽에 가끔 닿음)은 매번 돌아선다(네 번 → 제자리 방향 · 쉬지 않음)');
}

(async ()=>{

say('── 6. 🎫 라이선스 — 등록 · 해제는 서버에(0.13 — 판정은 sim-license-premium · 계정 사본으로 옮기던 길은 걷었다)');
{
  chk(/LICENSE_REQ_ID_KEY,/.test(CODE) && !/LICENSE_KEY_STORAGE, LICENSE_REQ_ID_KEY|LICENSE_REQ_ID_KEY, LICENSE_OPTOUT_KEY/.test(CODE), '로그아웃이 옛 키 · 해제 표시를 지우지 않는다(첫 실행이 올린 뒤 지움 — ACCOUNT_LOCAL_KEYS)');
}

say('── 7. 🗼 탑에서 룰렛 — 나만 빠지고 탑은 한 칸 내려앉는다(A안)');
{
  const leave = grab(SRC, '_rideLeaveTower');
  chk(!!leave, '_rideLeaveTower 를 떼어 왔다');
  /* 흉내: unmountRide 의 본래 규칙(내 위층은 내 아래층으로) · mountRide 는 태우기만 */
  const mk = () => {
    const env = { seats:[] };
    const f = new Function('env', `
      let _rideQuietToast = false; const seats = env.seats;
      const _rideRiders = (s)=> seats.filter(x=>x.ridingOn===s);
      function mountRide(u, h){ u.ridingOn = h; return true; }
      function unmountRide(a){ if(!a || !a.ridingOn) return; const below = a.ridingOn; a.ridingOn = null;
        _rideRiders(a).forEach(up=>{ up.ridingOn = null; if(below){ mountRide(up, below); return; } }); }
      ${leave}
      return { leave:_rideLeaveTower, quiet:()=>_rideQuietToast };`);
    return Object.assign(env, f(env));
  };
  const tower = (e) => { const [A,B,C,D] = ['A','B','C','D'].map(n=>({ n })); B.ridingOn = A; C.ridingOn = B; D.ridingOn = C; e.seats.push(A,B,C,D); return {A,B,C,D}; };
  const shape = (e) => e.seats.map(s => s.n + (s.ridingOn ? '>' + s.ridingOn.n : '')).join(' ');
  let e = mk(), T = tower(e); e.leave(T.B);
  chk(shape(e) === 'A B C>A D>C', '가운데(B)가 빠지면 C·D 가 A 위로 내려앉는다 → ' + shape(e));
  e = mk(); T = tower(e); e.leave(T.A);
  chk(shape(e) === 'A B C>B D>C', '맨 아래(A)가 빠지면 B 가 새 바닥 · C·D 는 탄 채 → ' + shape(e));
  e = mk(); T = tower(e); e.leave(T.D);
  chk(shape(e) === 'A B>A C>B D', '맨 위(D)는 혼자 빠진다 → ' + shape(e));
  chk(e.quiet() === false, '끝나면 조용함 표식을 푼다');
}

say('── 8. 🖼️ 자리비움 그림 = 화면 px 고정 (개정 76 · 150 → 기본 80 · 주인이 60·80·100)');
{
  const fn = grab(SRC, '_awayWorldForPx');
  class V{ set(x,y,z){ this.x=x; this.y=y; this.z=z; return this; } applyMatrix4(m){ this.z = this.z - m.camZ; return this; } }
  const run = (px, camZ, fov, vh) => new Function('THREE', 'camera', 'renderer', 'innerHeight', 'var _awayCamV = null;' + fn + ' return _awayWorldForPx;')(
    { Vector3:V }, { fov, zoom:1, updateMatrixWorld(){}, matrixWorldInverse:{ camZ } }, { domElement:{ clientHeight:vh } }, vh)(px, 0, 0, 0);
  const w = run(60, 10, 34, 1000), expect = 60 * 2 * 10 * Math.tan(17 * Math.PI / 180) / 1000;
  chk(Math.abs(w - expect) < 1e-9, '60px → 월드 ' + w.toFixed(4) + '(거리 10 · fov 34 · 화면 1000px)');
  chk(Math.abs(run(60, 20, 34, 1000) - 2 * w) < 1e-9, '두 배 멀면 월드 길이도 두 배 — 화면에서는 같은 60px');
  chk(Math.abs(run(60, 10, 34, 2000) - w / 2) < 1e-9, '화면이 두 배 크면 절반 — 화면 px 고정');
}
say('── 10. 📏 자리비움 그림 크기 60·80·100 — 그림 주인이 고른다(개정 76 · A안)');
{
  const pf = grab(SRC, '_awayPxFor'), ok = grab(SRC, '_awaySzOk');
  chk(!!pf && !!ok, '_awayPxFor · _awaySzOk');
  const px = new Function('AWAY_SZ_OPTIONS', 'AWAY_PIC_SCREEN_PX', 'awayImgSz', ok + pf + ' return _awayPxFor;')([60, 80, 100], 80, 100);
  chk(px({ isMe:true }) === 100 && px({ remote:true, remoteAwaySz:60 }) === 60, '내 좌석 = 내가 고른 값 · 남의 좌석 = 그 사람이 보낸 값');
  chk(px({ remote:true, remoteAwaySz:null }) === 80 && px({ remote:true, remoteAwaySz:999 }) === 80 && px(null) === 80, '안 보냈거나(구버전) 엉뚱한 값이면 기본 80');
}

say('── 11. 🫧 자리비움 그림 위에 올라타면 그림 윗변에 얹힌다(개정 76 · 공중부양 제보)');
{
  const a = SRC.indexOf('      const _asp = host._awaySprite;'), b = SRC.indexOf('      seat.group.position.copy(_rideWP);', a);
  const blk = (a > 0 && b > a) ? SRC.slice(a, b) : '';
  chk(!!blk, '_positionRideSeat — 그림 갈래가 위치 확정 바로 앞에 있다');
  class V{ constructor(){ this.x=0; this.y=0; this.z=0; } set(x,y,z){ this.x=x; this.y=y; this.z=z; return this; } }
  const run = (o) => { const wp = new V().set(5, 9, 5);
    new Function('host','seat','_rideWP','_rideAwayP','_rideAwayS','_offY','_topUsed','charLiftWorld', blk)({ _awaySprite:o.sp }, {}, wp, new V(), new V(), o.offY, o.top, () => o.lift || 0);
    return wp; };
  const sp = (x,y,z,h,vis) => ({ visible:vis, getWorldPosition:v=>v.set(x,y,z), getWorldScale:v=>v.set(h,h,1) });
  let r = run({ sp:sp(1,0.4,2,0.8,true), offY:0.35, top:0.6 });
  chk(Math.abs(r.y - 0.55) < 1e-9 && r.x === 1 && r.z === 2, '1층 — 그림 윗변(0.8) + 자세 보정(0.35−0.6) · 가로·앞뒤 = 그림 가운데');
  r = run({ sp:sp(0,0.4,0,0.8,true), offY:0.2, top:null, lift:0.1 });
  chk(Math.abs(r.y - 0.7) < 1e-9, '실측이 없는 폴백 — 그림 윗변에서 내 높이만 상쇄');
  chk(run({ sp:sp(1,0.4,2,0.8,false), offY:0.35, top:0.6 }).y === 9 && run({ sp:null, offY:0.35, top:0.6 }).y === 9, '그림이 안 보이거나 없으면 예전(머리 기준) 그대로');
}

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
})();
