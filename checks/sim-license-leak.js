/* ═══ 🪑 sim-license-leak.js — 라이선스 전용 자산이 새는 자리 (제보 2 · 2026-09-18) ═════════
   [무엇을 지키나]
     [제보] 제보자(맥·보유자) 화면에서 친구(윈도우·미보유)가 가판대 책상을 착용한 것으로 보인다.
       친구 화면에는 안 보이고, 재입장·재시작에도 유지된다.
     [원인] 게이트가 **그리기만 막고 저장·전파는 안 막았다.** 게이트에 걸린 쪽이
       charDef.deskCatalogId 를 그대로 들고 있었고, 그 값이 serializeDefForNetwork
       (Object.assign 통째 복사)를 타고 방으로 나갔다. 받는 쪽은 seat.remote 라 게이트 없이 그린다.
     [대응] 지우지 않고 **접어 둔다** — deskCatalogId → deskLicenseHold 로 옮겨 적고,
       전파에서는 뺀다. 라이선스가 켜지면 restoreLicenseHeldAssets 가 되돌린다.

   ・1절: 접기 함수를 **떼어 와 실행한다** — 카탈로그 미도착엔 물러나고, 보유자·관리자는 건너뛰고,
          전용 자산만 옮기고, 남의 좌석은 안 건드린다.
   ・2절: 접기 ↔ 되돌리기가 **한 쌍**이고 왕복이 손실 없이 돈다.
   ・3절: 전파 차단. room-sync.js 의 serializeDefForNetwork 를 떼어 돌려 접어 둔 두 필드가 빠지는지 본다.
   ・6절: A안 이전. 5단계 책상 목록 필터를 떼어 돌린다(무료만 · 관리자는 예외).
     남의 좌석 그리기 게이트(!seat.remote) · 아이템 장착 게이트는 sim-premium-desk 가 본다.

   ⚠️ 이 검사는 `sim-premium-desk.js` 와 짝이다. 그쪽은 «그리기 게이트가 옳은가»,
      이쪽은 «게이트에 걸린 뒤 저장값이 어떻게 되는가» 를 본다. 한쪽만 보면 제보가 되살아난다.
   [실행] node checks/run.js sim-license-leak */
'use strict';
const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const fs = require('fs');
const vm = require('vm');
const SRC = _joinRenderer(fs.readFileSync('app.js', 'utf8'));
/* «막아야 하나» 는 레코드의 서버 locked 하나 — 접기는 _licenseLocked*Id 가 그 칸을 읽는다(조건을 이 검사에 다시 쓰지 않음) */
const ASSRC = ['account-state.js', 'parts/account/account-state.js', 'app/parts/account/account-state.js'].map(f => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } }).find(Boolean);
function realBlocked(c, item){
  const st = { premium: !!c.isPremium, admin: !!c.isAdmin };
  const mod = new Function('window', 'companion', 'localStorage', 'setTimeout', 'module', ASSRC + '\nreturn window.TwAccountState;')({}, {}, { getItem: () => null, setItem(){}, removeItem(){} }, (f) => f(), undefined);
  const as = mod.createAccountState({ isPremium: () => st.premium, isAdmin: () => st.admin, setIsPremium: (v) => { st.premium = v; } });
  if(c.premiumKnown) as._setPremium(st.premium);
  return as.licenseAssetBlocked(item);
}

let pass = 0, fail = 0, huhs = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const huh = (msg) => { huhs++; say('  ? ' + msg); };

function grabFn(name){
  const i = SRC.indexOf('function ' + name + '(');
  if(i < 0) return null;
  let k = SRC.indexOf('{', i), d = 0;
  for(; k < SRC.length; k++){
    if(SRC[k] === '{') d++;
    else if(SRC[k] === '}' && --d === 0) return SRC.slice(i, k + 1);
  }
  return null;
}

/* ── 0. 재료가 다 있나 ── */
const fnPrune   = grabFn('pruneUnownedLicenseAssets');
const fnRestore = grabFn('restoreLicenseHeldAssets');
const fnLockD   = grabFn('_licenseLockedDeskId');
const fnLockI   = grabFn('_licenseLockedItemId');
const constHold = /const DESK_LICENSE_HOLD = '([^']+)';\s*\nconst ITEM_LICENSE_HOLD = '([^']+)';/.exec(SRC);

/* ── 1. 접기 — 떼어 와 실행한다 ── */
say('── 1. 접기(pruneUnownedLicenseAssets) — 실제로 돌려서 본다');
let ctx = null;
if(!fnPrune || !fnRestore || !fnLockD || !fnLockI || !constHold || !ASSRC){
  huh('접기/되돌리기 함수나 HOLD 상수를 못 찾음 — 이름이 바뀌었으면 이 검사도 같이 고칠 것');
} else {
  const makeCtx = (opts) => {
    const c = {
      console: { warn(){}, log(){} },
      isPremium: !!opts.premium,
      premiumKnown: opts.known !== false,   // 서버가 프리미엄을 확인해 줬나 — 기본 «확인함»
      isAdmin: !!opts.admin,
      savedDesks: opts.desks || [],
      savedItems: opts.items || [],
      seats: opts.seats || [],
      slots: opts.slots || [],
      cBase: opts.cBase || null,
      DEFAULT_DESK_OVERRIDE_ID: '__default_desk__',
      _redrawn: [], _unequipped: [], _saved: 0, _pushed: 0,
    };
    c.licenseAssetBlocked = (item) => realBlocked(c, item);
    c.applyDeskCatalogRefToSeat = (s, def) => { c._redrawn.push(def.deskCatalogId); };
    c.deskItemDef = (id) => ({ id, name: id });
    c.equipDeskItem = (h, d, on) => { if(!on) c._unequipped.push(d.id); };
    c.saveSlots = () => { c._saved++; };
    c.findMySeat = () => (c.seats.find(s => s && s.isMe) || null);
    c.Presence = { active: () => true, updateDef: () => { c._pushed++; } };
    vm.createContext(c);
    vm.runInContext(constHold[0] + '\n' + fnLockD + '\n' + fnLockI + '\n' + fnPrune + '\n' + fnRestore, c);
    return c;
  };
  ctx = makeCtx;

  /* 서버가 «이 사람에게 잠김» 으로 준 레코드(locked:true) · 이 사람이 쓸 수 있어 풀려 온 레코드(locked:false — 라이선스 보유자 · 관리자에게는 서버가 이렇게 준다) */
  const LOCKED = [{ id: 'desk_gaming', licenseOnly: true, locked: true }, { id: 'desk_wood' }];
  const LOCKI  = [{ id: 'item_neon', licenseOnly: true, locked: true }, { id: 'item_cup' }];
  const OPEND = [{ id: 'desk_gaming', licenseOnly: true, locked: false }, { id: 'desk_wood' }];
  const OPENI = [{ id: 'item_neon', licenseOnly: true, locked: false }, { id: 'item_cup' }];
  const mkDef  = () => ({ deskCatalogId: 'desk_gaming', deskItems: { item_neon: { adj: {} }, item_cup: { adj: {} } } });

  /* (가) 카탈로그가 아직 안 왔으면 아무 일도 없어야 한다 — 가장 중요한 가드 */
  {
    const d = mkDef();
    const c = makeCtx({ desks: [], items: [], slots: [d] });
    const n = vm.runInContext('pruneUnownedLicenseAssets()', c);
    chk(n === 0 && d.deskCatalogId === 'desk_gaming',
      '★ 카탈로그 미도착 → 아무것도 안 접는다 (조회 실패를 «전용 아님»으로도 «전용»으로도 단정하지 않는다)');
  }
  /* (가-2) 서버 locked 를 모르는 레코드(분류만 있고 locked field 가 없다 — 받기 전 모양)는 접지 않는다. 앱이 분류(licenseOnly)로 판정하지 않는다 */
  {
    const d = mkDef();
    const c = makeCtx({ desks: [{ id: 'desk_gaming', licenseOnly: true }], items: [{ id: 'item_neon', licenseOnly: true }], seats: [{ isMe: true, charDef: d }], slots: [d] });
    const n = vm.runInContext('pruneUnownedLicenseAssets()', c);
    chk(n === 0 && d.deskCatalogId === 'desk_gaming' && c._saved === 0 && c._redrawn.length === 0 && c._pushed === 0,
      '★ locked field 가 없으면 접지도 · 저장도 · 다시 그리기도 · 방에 내보내기도 없다(분류만으로 막지 않는다)');
    /* mutation test — 분류(licenseOnly)로 접게 되돌리면 위 판정이 빨강이어야 한다 */
    const brokenD = fnLockD.replace('rec.locked === true', 'rec.licenseOnly');
    const brokenI = fnLockI.replace('rec.locked === true', 'rec.licenseOnly');
    const d2 = mkDef();
    const cb = makeCtx({ desks: [{ id: 'desk_gaming', licenseOnly: true }], items: [{ id: 'item_neon', licenseOnly: true }], slots: [d2] });
    vm.runInContext(brokenD + '\n' + brokenI, cb);
    chk(brokenD !== fnLockD && brokenI !== fnLockI && vm.runInContext('pruneUnownedLicenseAssets()', cb) > 0 && d2.deskCatalogId === null, '  ↳ mutation test: 분류로 접으면 모르는 동안에도 접는다(= 위 검사가 빨강이 된다)');
  }
  /* (나) 라이선스 보유자·관리자는 통째로 건너뛴다 */
  {
    const d = mkDef();
    const c = makeCtx({ premium: true, desks: OPEND, items: OPENI, slots: [d] });
    chk(vm.runInContext('pruneUnownedLicenseAssets()', c) === 0 && d.deskCatalogId === 'desk_gaming',
      '라이선스 보유자는 건드리지 않는다(서버가 locked:false 로 준다)');
    const d2 = mkDef();
    const c2 = makeCtx({ admin: true, desks: OPEND, items: OPENI, slots: [d2] });
    chk(vm.runInContext('pruneUnownedLicenseAssets()', c2) === 0 && d2.deskCatalogId === 'desk_gaming',
      '관리자도 건드리지 않는다 (등록·검수 절차가 보유 없이 착용한다)');
  }
  /* (다) 미보유자 — 전용만 접고 무료는 그대로 */
  {
    const d = mkDef();
    const c = makeCtx({ desks: LOCKED, items: LOCKI, slots: [d] });
    const n = vm.runInContext('pruneUnownedLicenseAssets()', c);
    chk(n === 2, '전용 책상 1 + 전용 아이템 1 = 2개를 접었다 (실제 ' + n + ')');
    chk(d.deskCatalogId === null, '내 저장값에서 전용 책상 참조가 빠졌다');
    chk(d[constHold[1]] === 'desk_gaming', '★ 지운 것이 아니라 ' + constHold[1] + ' 로 옮겨 적었다 (라이선스가 오면 돌아와야 한다)');
    chk(!(d.deskItems && d.deskItems.item_neon), '전용 아이템도 빠졌다');
    chk(!!(d.deskItems && d.deskItems.item_cup), '★ 무료 아이템은 그대로다');
    chk(d[constHold[2]] && d[constHold[2]].item_neon, '전용 아이템도 ' + constHold[2] + ' 로 옮겨 적었다');
    chk(c._saved === 0, '★ 접기는 저장하지 않는다 — 이 PC 의 화면 · 방 전송만(계정 캐릭터는 여러 PC 가 같이 써서, 저장하면 라이선스 있는 PC 와 서로 덮는다)');
    const fnHeld = grabFn('withHeldAssets');
    const held = fnHeld && new Function('DESK_LICENSE_HOLD', 'ITEM_LICENSE_HOLD', fnHeld + ' return withHeldAssets;')(constHold[1], constHold[2]);
    const saved = held && held({ deskCatalogId: d.deskCatalogId, deskItems: d.deskItems, top: 1 }, d);
    chk(!!saved && saved.deskCatalogId === 'desk_gaming' && saved.deskItems.item_neon && saved.deskItems.item_cup && saved.top === 1 && !(constHold[1] in saved),
      '★ 저장 모양(withHeldAssets)은 접기 전 그대로 — 전용 책상 · 아이템을 되돌려 싣는다(서버 캐릭터는 사람이 고른 그대로)');
    const picked = held && held({ deskCatalogId: 'desk_free', deskItems: null }, d);
    chk(!!picked && picked.deskCatalogId === 'desk_free', '  그사이 다른 책상을 골랐으면 고른 것이 이긴다');
    const brokenHeld = fnHeld && new Function('DESK_LICENSE_HOLD', 'ITEM_LICENSE_HOLD', fnHeld.replace("if(heldDesk && !out.deskCatalogId) out.deskCatalogId = heldDesk;", "") + ' return withHeldAssets;')(constHold[1], constHold[2]);
    chk(!!brokenHeld && brokenHeld({ deskCatalogId: null }, d).deskCatalogId !== 'desk_gaming', '  ↳ mutation test: 책상을 안 되돌리면 위 판정이 빨강');
  }
  /* (라) 남의 좌석은 절대 건드리지 않는다 — 되돌리면 옛 제보가 되살아난다 */
  {
    const mine  = { isMe: true,  charDef: mkDef() };
    const other = { remote: true, charDef: mkDef() };
    const c = makeCtx({ desks: LOCKED, items: LOCKI, seats: [mine, other] });
    vm.runInContext('pruneUnownedLicenseAssets()', c);
    chk(mine.charDef.deskCatalogId === null, '내 좌석은 접힌다');
    chk(other.charDef.deskCatalogId === 'desk_gaming',
      '★ 친구 좌석(remote)은 그대로다 — 남의 라이선스는 남의 기기가 판단한다 (예전 제보)');
    chk(c._redrawn.length === 1 && c._redrawn[0] === null,
      '내 좌석만 다시 그렸다(접은 def 그대로 — 기본 책상은 deskBodyPlan 이 고른다)');
    chk(c._unequipped.length === 1 && c._unequipped[0] === 'item_neon',
      '내 좌석의 전용 아이템만 내렸다');
    chk(c._pushed > 0, '★ 방에 있으면 즉시 다시 내보낸다 — 이 한 줄이 친구 화면에서 사라지게 한다');
  }
  /* (마) 멱등 — 좌석과 슬롯이 같은 객체여도 두 번 세지 않는다 */
  {
    const d = mkDef();
    const c = makeCtx({ desks: LOCKED, items: LOCKI, seats: [{ isMe: true, charDef: d }], slots: [d] });
    const n1 = vm.runInContext('pruneUnownedLicenseAssets()', c);
    const n2 = vm.runInContext('pruneUnownedLicenseAssets()', c);
    chk(n1 === 2 && n2 === 0, '★ 같은 객체(seat.charDef === slots[i])를 두 번 세지 않고, 다시 불러도 0이다');
  }
}

/* ── 2. 접기 ↔ 되돌리기는 한 쌍 ── */
say('── 2. 되돌리기(restoreLicenseHeldAssets) — 라이선스가 오면 그대로 돌아온다');
if(!ctx){ huh('1절에서 재료를 못 찾아 건너뜀'); }
else{
  const LOCKED = [{ id: 'desk_gaming', licenseOnly: true, locked: true }];
  const LOCKI  = [{ id: 'item_neon', licenseOnly: true, locked: true }];
  const d = { deskCatalogId: 'desk_gaming', deskItems: { item_neon: { adj: { scale: 3 } } } };
  const c = ctx({ desks: LOCKED, items: LOCKI, slots: [d] });
  vm.runInContext('pruneUnownedLicenseAssets()', c);
  const still = vm.runInContext('restoreLicenseHeldAssets()', c);
  chk(still === 0 && d.deskCatalogId === null, '★ 서버 locked 가 아직 참이면(카탈로그를 다시 받기 전) 되돌리지 않는다');
  c.savedDesks[0].locked = false; c.savedItems[0].locked = false;   // 키 등록 → realtime license → 카탈로그를 다시 받으니 서버가 locked:false 로 준다
  const n = vm.runInContext('restoreLicenseHeldAssets()', c);
  chk(n === 2, '되돌린 개수 2 (실제 ' + n + ')');
  chk(d.deskCatalogId === 'desk_gaming', '★ 책상 참조가 그대로 돌아왔다');
  chk(!!(d.deskItems && d.deskItems.item_neon && d.deskItems.item_neon.adj.scale === 3),
    '★ 아이템은 조정값(크기·위치)까지 그대로다 — 접어 둘 때 통째로 옮겼기 때문');
  chk(d[constHold[1]] === undefined && d[constHold[2]] === undefined, '접어 둔 필드는 비워진다 (두 번 돌아오지 않는다)');
}

/* ── 3. 전파 차단: room-sync.js 의 serializeDefForNetwork 를 떼어 와 돌린다 ── */
say('── 3. 접어 둔 값은 방으로 안 나간다');
{
  const RS = ['room-sync.js', 'parts/room/room-sync.js', 'app/parts/room/room-sync.js'].map(f => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } }).find(Boolean) || '';
  const grabIn = (src, name) => { const i = src.indexOf('function ' + name + '('); if(i < 0) return null; let k = src.indexOf('{', i), d = 0; for(; k < src.length; k++){ if(src[k] === '{') d++; else if(src[k] === '}' && --d === 0) return src.slice(i, k + 1); } return null; };
  const ser = grabIn(RS, 'serializeDefForNetwork');
  if(!ser || !constHold){ huh('room-sync.js 의 serializeDefForNetwork 또는 hold 상수를 못 찾음'); }
  else{
    const run = (text) => {
      const f = new Function('DESK_LICENSE_HOLD', 'ITEM_LICENSE_HOLD', 'ROOM_FACE_SEND_DATAURL', 'console', text + '\nreturn serializeDefForNetwork;')(
        () => constHold[1], () => constHold[2], false, { warn(){}, log(){}, info(){} });
      const def = { deskCatalogId: null, deskItems: { item_cup: {} }, [constHold[1]]: 'desk_gaming', [constHold[2]]: { item_neon: {} } };
      const before = JSON.stringify(def);
      const out = f(def, { quiet: true });
      return { out, kept: JSON.stringify(def) === before };
    };
    let r = null; try{ r = run(ser); }catch(e){ huh('serializeDefForNetwork 를 못 돌림: ' + e.message); }
    if(r){
      chk(!(constHold[1] in r.out) && !(constHold[2] in r.out), '★ 접어 둔 책상 · 아이템(' + constHold[1] + ' · ' + constHold[2] + ')은 전송 payload 에 없다');
      chk(r.kept && r.out.deskItems && r.out.deskItems.item_cup, '  내 저장값(def)은 그대로 · 무료 아이템은 그대로 나간다');
      const broken = ser.replace(/\n\s*delete out\[DESK_LICENSE_HOLD\(\)\];/, '');
      let rb = null; try{ rb = run(broken); }catch(_){}
      chk(broken !== ser && rb && (constHold[1] in rb.out), '  ↳ mutation test: 책상 hold 를 안 빼면 위 판정이 빨강');
    }
  }
}

/* ── 6. A안 이전 — 전용 책상은 꾸미기창에만, 5단계에는 무료 책상만 ── */
say('── 6. 전용 책상은 생성기 5단계 목록에서 빠진다(관리자는 예외)');
/* (다) 생성기 5단계 — 필터를 떼어 와 돌린다 */
const filtM = /savedDesks\.filter\(rec=>(rec\.id!==DEFAULT_DESK_OVERRIDE_ID[^)]*\))\)\.forEach/.exec(SRC);
if(!filtM){ huh('5단계 책상 목록 필터를 못 찾음'); }
else{
  const f = new Function('rec', 'DEFAULT_DESK_OVERRIDE_ID', 'isAdmin', 'return !!(' + filtM[1] + ');');
  const shown = (lic, admin) => f({ id: 'd1', licenseOnly: lic }, '__default_desk__', admin);
  chk(shown(false, false) === true,  '무료 책상은 5단계에 그대로 있다');
  chk(shown(true,  false) === false, '★ 전용 책상은 5단계 목록에서 빠졌다 (꾸미기창으로 갔다)');
  chk(shown(true,  true)  === true,  '★ 관리자에게는 그대로 보인다 — 등록·검수·순서 재배치 손잡이가 이 카드에만 있다');
  chk(f({ id: '__default_desk__' }, '__default_desk__', false) === false, '기본 책상 오버라이드는 따로 그린다(중복 방지)');
}

say('');
say('통과 ' + pass + ' · 실패 ' + fail + ' · 검사못함 ' + huhs);
process.exit(fail ? 1 : 0);
