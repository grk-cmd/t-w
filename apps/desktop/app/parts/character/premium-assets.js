/* premium-assets.js — 🎀 캐릭터 꾸미기 파츠(프리미엄) · 🪑 라이선스 전용 책상(꾸미기 «책상» 탭) · 라이선스 없는 기기의 전용 자산 접기
   app.js «캐릭터 꾸미기 파츠 (프리미엄)» · «라이선스 전용 책상을 꾸미기창 «책상» 탭으로» · «라이선스 없는 기기에 남은 전용 자산을 접어 둔다» 세 구역 본문을 그대로 옮긴 모듈이다(앱 FSD 37번 — docs/APP_FSD_MAP.md).
   동작은 옮기기 전과 같다.
   ★ 아래 본문은 app.js 에 있던 글 그대로다(들여쓰기도 · 덩이 3개를 원래 차례로 · 사이에 빈 줄 하나). 바뀐 줄은 18줄 —
     DESK_SCALE_DEFAULT · DESK_SCALE_MAX · DESK_SCALE_MIN · Presence · cBase · isAdmin · isPremium · savedDesks · savedItems · slots 를 이름() 으로 읽는다(모듈을 만드는 줄보다 뒤에 선언되거나 app.js 가 다시 대입하는 값이라 읽는 함수로 받는다).
     받을 이름 · 바꿀 자리는 파서(typescript)로 골랐다 — 주석 · 글자 · 속성 이름은 그대로.
   ★ app.js 함수 16개는 화살표로 받는다(나중에 선언된 함수도 부를 때 찾는다).
   ★ 밖에서 부르는 이름: loadLocal · resetLocal · DESK_LICENSE_HOLD · ITEM_LICENSE_HOLD · MAX_GACHA_PARTS_PER_CAT · MAX_PARTS_PER_CAT · PART_CATS · PART_GROUPS · WD_DESK_TAB · _licenseLockedDeskId · _normPartRec · _wdLicenseDesks · addEntryToCat · addPartEntryInstance · catEquippedIds · customPartCats · defaultPartXf · entriesForCat · findEntryById · firstEntryForCat · getRecHides · groupOfCat · isDeskPartCat · isGachaPart · loadSavedParts · partAttachTarget · partCatInfo · partCatLimit · partCatOverrides · partEntryId · partEntryInstanceCount · partEntryInstances · partEntryXf · partsInCat · partsInCatFor · partsInGroup · persistSavedParts · pruneUnownedLicenseAssets · alignPartCats · clothHidesOf · rebuildPartCats · removeEntryFromCat · removePartEntryInstance · reorderSavedPart · restoreLicenseHeldAssets · savedParts · setPartEntryInstanceXf · toHidesForSave — app.js 는 premiumMod.이름 으로 부른다.
   ⚠️ document · window · firebaseAPI · localStorage 등 브라우저 · 다른 모듈 전역은 예전처럼 전역 이름으로 쓴다(app.js 앞에 싣는 classic script).
   ⚠️ 전역 이름은 TwPremiumAssets — 크로미움 내장 전역과 겹치지 않게 Tw 접두사(#103).
   검사: checks/sim-premium-assets.js */
(function(){

function createPremiumAssets(deps){
const DEFAULT_DESK_OVERRIDE_ID = deps.DEFAULT_DESK_OVERRIDE_ID;
const Presence = deps.Presence;   // 읽는 함수
const accountStore = deps.accountStore;   // 🗂️ 계정별 칸(shared/account-store.js) — 코드로 추가한 파츠는 이 계정 몫
const applyDeskCatalogRefToSeat = deps.applyDeskCatalogRefToSeat;
const cBase = deps.cBase;   // 읽는 함수
const deskItemDef = deps.deskItemDef;
const deskPartAnchorOf = deps.deskPartAnchorOf;
const equipDeskItem = deps.equipDeskItem;
const findMySeat = deps.findMySeat;
const isAdmin = deps.isAdmin;   // 읽는 함수
const isPremium = deps.isPremium;   // 읽는 함수
const licenseAssetBlocked = deps.licenseAssetBlocked;   // 전용 자산을 지금 막아야 하나(account-state.js — 판단 한 곳)
const savedDesks = deps.savedDesks;   // 읽는 함수
const savedItems = deps.savedItems;   // 읽는 함수
const seats = deps.seats;
const slots = deps.slots;   // 읽는 함수
const toast = deps.toast;
const notifyError = deps.notifyError;
const catalogAdmin = deps.catalogAdmin;   // 카탈로그 쓰기 서버 경로(admin/catalog-admin-api.js) — 진열 순서
const WD_DESK_TAB = '__desk_model__';
function _wdLicenseDesks(){
  let list = null; try{ list = savedDesks(); }catch(_){ return []; }
  if(!list || !list.length) return [];
  return list.filter(d => d && d.licenseOnly && d.id !== DEFAULT_DESK_OVERRIDE_ID);
}
const DESK_LICENSE_HOLD = 'deskLicenseHold';
const ITEM_LICENSE_HOLD = 'deskItemsLicenseHold';
/* 카탈로그 조회 — savedDesks·savedItems 는 이 줄보다 아래에서 let 으로 선언된다(TDZ).
   부팅 중 initLicense 가 _setPremium 을 부르는 순간에는 아직 그 줄에 닿지 않았을 수 있으므로
   typeof 가 아니라 try 로 감싼다(TDZ 의 let 에 typeof 를 쓰면 그대로 ReferenceError 다). */
function _licenseLockedDeskId(id){
  if(!id) return false;
  let list = null; try{ list = savedDesks(); }catch(_){ return false; }
  if(!list || !list.length) return false;
  const rec = list.find(d => d.id === id);
  return !!(rec && rec.locked === true);
}
function _licenseLockedItemId(id){
  if(!id) return false;
  let list = null; try{ list = savedItems(); }catch(_){ return false; }
  if(!list || !list.length) return false;
  const rec = list.find(s => s.id === id);
  return !!(rec && rec.locked === true);
}
function pruneUnownedLicenseAssets(){
  /* ★ 전제 검사는 **호출부가 아니라 여기** 있어야 한다 — pruneUnownedGachaParts 와 같은 이유다.
     호출 지점이 여럿이고(라이선스 변경 · 카탈로그 도착 · 코드 불러오기 · 슬롯 복원 · 프리셋),
     그때마다 같은 조건을 복사하면 언젠가 하나를 빠뜨린다.
     ★ «막아야 하나» 는 레코드의 서버 locked(licenseAssetBlocked 와 같은 값) — 레코드가 아직 없으면(받기 전 · 받기 실패) 접을 것도 없다.
       서버가 확인해 주기 전에 접으면 프리미엄 사용자의 책상이 켤 때마다 잠깐 기본으로 떨어지므로, 접기는 카탈로그가 locked 와 함께 온 뒤에 돈다. */
  let _desks = null; try{ _desks = savedDesks(); }catch(_){ return 0; }
  let _items = null; try{ _items = savedItems(); }catch(_){ return 0; }
  if(!(_desks && _desks.length) && !(_items && _items.length)) return 0;   // 카탈로그 미도착 = 판정 불가
  /* def 에서만 옮긴다. 화면 정리는 좌석을 아는 아래 순회가 반환값을 받아서 한다. */
  const _holdDef = def => {
    const hit = { desk:false, items:[] };
    if(!def) return hit;
    if(def.deskCatalogId && _licenseLockedDeskId(def.deskCatalogId)){
      def[DESK_LICENSE_HOLD] = def.deskCatalogId;
      def.deskCatalogId = null;
      hit.desk = true;
    }
    if(def.deskItems){
      Object.keys(def.deskItems).forEach(id => {
        if(!_licenseLockedItemId(id)) return;
        if(!def[ITEM_LICENSE_HOLD]) def[ITEM_LICENSE_HOLD] = {};
        def[ITEM_LICENSE_HOLD][id] = def.deskItems[id];
        delete def.deskItems[id];
        hit.items.push(id);
      });
      // 전부 빠졌으면 null — collectDeskItems 가 「아무것도 없음」을 null 로 적는 것과 같은 모양
      if(!Object.keys(def.deskItems).length) def.deskItems = null;
    }
    return hit;
  };
  let n = 0;
  /* 1) 내 좌석 — def 를 접고 그 자리에서 화면도 기본으로 되돌린다.
        ⚠️ 남의 좌석(remote)은 건드리지 않는다. 되돌리면 「보유자 친구의 책상이 내 화면에서만
           기본으로 보인다」는 옛 제보가 되살아난다. */
  try{
    seats.forEach(s => {
      if(!s || s.remote || !s.charDef) return;
      const hit = _holdDef(s.charDef);
      if(!hit.desk && !hit.items.length) return;
      n += (hit.desk ? 1 : 0) + hit.items.length;
      if(hit.desk){
        applyDeskCatalogRefToSeat(s, s.charDef);   // 접은 뒤 def 그대로 — 기본 책상(교체본)은 deskBodyPlan 이 고른다
      }
      hit.items.forEach(id => {
        const d = deskItemDef(id);
        if(d) equipDeskItem(s, d, false);
      });
    });
  }catch(e){ console.warn('[라이선스] 좌석 정리 실패', e); }
  /* 2) 저장 슬롯 — 지금 앉아 있지 않은 캐릭터는 위 순회가 못 본다.
        앉아 있는 캐릭터는 seat.charDef === slots[i] 로 같은 객체지만 _holdDef 는 멱등이라 안전하다. */
  try{ slots().forEach(d => { const h = _holdDef(d); n += (h.desk?1:0) + h.items.length; }); }
  catch(e){ console.warn('[라이선스] 슬롯 정리 실패', e); }
  // 3) 생성기가 열려 있으면 그 초안도 — 안 그러면 완료를 누를 때 crDone 이 되살린다
  if(typeof cBase() !== 'undefined' && cBase() && cBase().charDef){ const h = _holdDef(cBase().charDef); n += (h.desk?1:0) + h.items.length; }
  if(!n) return 0;
  /* 저장하지 않는다 — 접기는 이 PC 의 화면 · 방 전송만이다. 계정의 캐릭터는 여러 PC 가 같이 쓰므로, 접은 모양을 저장하면
     라이선스 없는 PC 가 공용 캐릭터에서 책상을 지우고 라이선스 있는 PC 가 되돌리기를 되풀이한다. 저장 모양은 withHeldAssets 가 되돌려 만든다. */
  // 방에 있으면 즉시 다시 내보낸다 — 이 한 줄이 친구 화면에서 사라지게 하는 자리다
  try{
    const me = findMySeat();
    if(me && typeof Presence() !== 'undefined' && Presence().active()) Presence().updateDef(me.charDef);
  }catch(_){}
  console.warn('[라이선스] 전용 자산 ' + n + '개를 접어 뒀습니다 — 라이선스를 등록하면 그대로 돌아옵니다');
  return n;
}
/* 접어 뒀던 것을 되돌린다 — 레코드의 서버 locked 가 풀린 것만(라이선스가 바뀌면 서버가 locked 를 바꿔 주고 카탈로그를 다시 받은 뒤 catalog-sync 가 부른다). 아직 잠긴 것은 접힌 채 둔다. */
function restoreLicenseHeldAssets(){
  const _restoreDef = def => {
    let k = 0;
    if(!def) return 0;
    if(def[DESK_LICENSE_HOLD] && !_licenseLockedDeskId(def[DESK_LICENSE_HOLD])){ def.deskCatalogId = def[DESK_LICENSE_HOLD]; delete def[DESK_LICENSE_HOLD]; k++; }
    if(def[ITEM_LICENSE_HOLD]){
      const held = def[ITEM_LICENSE_HOLD];
      Object.keys(held).forEach(id => {
        if(_licenseLockedItemId(id)) return;
        if(!def.deskItems) def.deskItems = {};
        def.deskItems[id] = held[id]; delete held[id]; k++;
      });
      if(!Object.keys(held).length) delete def[ITEM_LICENSE_HOLD];
    }
    return k;
  };
  let n = 0;
  try{ seats.forEach(s => { if(s && !s.remote && s.charDef) n += _restoreDef(s.charDef); }); }catch(_){}
  try{ slots().forEach(d => { n += _restoreDef(d); }); }catch(_){}
  try{ if(typeof cBase() !== 'undefined' && cBase() && cBase().charDef) n += _restoreDef(cBase().charDef); }catch(_){}
  if(!n) return 0;   // 저장하지 않는다 — 저장 모양은 접기 전과 같다(withHeldAssets)
  console.warn('[라이선스] 접어 뒀던 전용 자산 ' + n + '개를 되돌렸습니다');
  return n;
}

/* 저장 모양(slotToObj 결과 o)에 접어 둔 것을 되돌려 싣는다 — 접기는 화면에만, 서버 캐릭터에는 늘 사람이 고른 그대로.
   책상은 그사이 다른 책상을 골랐으면(deskCatalogId 가 있음) 고른 것이 이긴다. 아이템은 접어 둔 것을 지금 것 위에 합친다. */
function withHeldAssets(o, def){
  if(!o || !def) return o;
  const heldDesk = def[DESK_LICENSE_HOLD], heldItems = def[ITEM_LICENSE_HOLD];
  if(!heldDesk && !(heldItems && Object.keys(heldItems).length)) return o;
  const out = Object.assign({}, o);
  if(heldDesk && !out.deskCatalogId) out.deskCatalogId = heldDesk;
  if(heldItems && Object.keys(heldItems).length) out.deskItems = Object.assign({}, heldItems, out.deskItems || {});
  return out;
}

const SAVED_PARTS_KEY='tw.savedParts';
/* 카테고리당 꾸미기 파츠 상한 — 진열은 3열 그리드지만 #wardrobeContent가 overflow:auto라
   칸이 넘치면 스크롤된다. 즉 이 숫자는 레이아웃 제약이 아니라 순수한 정책값이라 자유롭게 올린다.
   ⚠️ 다만 "+ 코드로 추가"(커미션 파츠)는 GLB를 **localStorage에 base64로 통째로** 넣는다(파츠당 최대 1.3MB).
     관리자 등록분은 Storage에 올라가고 로컬엔 URL만 남아 무해하지만, 코드로 받은 파츠를 이 상한까지
     꽉 채우면 localStorage(약 10MB)가 먼저 터진다 — persistSavedParts 가 쓰기를 못 하면 E-CHAR-24 로 알린다 — 그 신호다. */
const MAX_PARTS_PER_CAT=30;
/* 🎰 가챠 파츠는 꾸미기 창의 진열 칸을 안 쓴다(보관함 스크롤 목록에만 뜬다) — 그래서 상한이 따로다.
   시즌이 4개라 시즌당 10개꼴. ⚠️ 뽑기 풀이 커지면 특정 파츠가 나올 확률이 그만큼 낮아진다 —
   숫자를 올릴 때는 GACHA_DUPES_FOR_COLOR(색상 해금까지 4개)를 모으는 체감 시간을 같이 볼 것. */
const MAX_GACHA_PARTS_PER_CAT=40;
/* 카테고리 정의: 부착 본 + 라벨 + 폴백 아이콘 */
// ★ Phase 2: 상위 그룹(group) — 4가지 대분류로 서브 카테고리를 묶어서 꾸미기 창을 정리.
//   group: 'head' (모자·탈·안경) / 'cloth' (상의·하의·한벌옷·망토) / 'deco' (날개) / 'hand' (왼손·오른손)
const PART_GROUPS = [
  { group:'head',  label:'머리', icon:'👤' },
  { group:'cloth', label:'옷',   icon:'👕' },
  { group:'deco',  label:'장식', icon:'🪽' },
  { group:'hand',  label:'손',   icon:'✋' },
  /* 🪑 책상 위 — 캐릭터가 아니라 **책상**에 붙는 파츠. 다른 그룹과 결정적으로 다른 점은
     부착 대상이 본이 아니라 seat.deskAnchor 라는 것 하나뿐이고, 나머지(등록·가챠·색상·
     애니메이션·상세조정 기즈모)는 전부 기존 파츠 배관을 그대로 탄다. */
  { group:'desk',  label:'책상', icon:'🪑' },
];
// PART_CATS는 Phase 3에서 BUILTIN_PART_CATS + customPartCats(Firebase)의 병합 결과로 만들어짐 → 아래 참조.
// ★ Phase 3: 관리자가 커스텀 서브카테고리를 추가할 수 있게 하려고 기본 목록을 별도로 두고,
//   런타임에 customPartCats(Firebase에서 동기화)와 병합해서 최종 PART_CATS를 만듦.
//   기본은 built-in 표시(builtin:true) — UI에서 삭제 불가로 처리.
const BUILTIN_PART_CATS = [
  {cat:'hat',     label:'모자',   bone:'head',  icon:'🎩', group:'head',  builtin:true},
  {cat:'mask',    label:'탈',     bone:'head',  icon:'🎭', group:'head',  builtin:true},
  {cat:'glasses', label:'안경',   bone:'head',  icon:'👓', group:'head',  builtin:true},
  {cat:'top',     label:'상의',   bone:'spine', icon:'👕', cloth:'top',       group:'cloth', builtin:true},
  {cat:'bottom',  label:'하의',   bone:'spine', icon:'👖', cloth:'bottom',    group:'cloth', builtin:true},
  {cat:'onepiece',label:'한벌옷', bone:'spine', icon:'👗', cloth:'onepiece',  group:'cloth', builtin:true},
  {cat:'cape',    label:'망토',   bone:'spine', icon:'🧣',                    group:'cloth', builtin:true},
  {cat:'wing',    label:'날개',   bone:'spine', icon:'🪽',                    group:'deco',  builtin:true},
  {cat:'handL',   label:'왼손',   bone:'handL', icon:'🤚',                    group:'hand',  builtin:true},
  {cat:'handR',   label:'오른손', bone:'handR', icon:'✋',                    group:'hand',  builtin:true},
  /* 🪑 책상 위 아이템 — bone:'desk' 가 표식이다(진짜 본 이름이 아니라 예약어).
     partAttachTarget() 이 이 값을 보고 seat.bones 대신 seat.deskAnchor 를 돌려준다.
     [왜 필요했나] "책상처럼 고정돼서 캐릭터를 드래그해도 안 따라오는" 물건 요청인데,
       파츠는 예외 없이 seat.bones[…] 에 붙어서 캐릭터를 따라간다. 좌석 구조상 desk 와 rig 는
       group 아래 형제라, 붙는 자리만 deskAnchor 로 바꾸면 그것만으로 캐릭터와 독립이 된다. */
  {cat:'deskitem', label:'책상 위', bone:'desk', icon:'🪑',                  group:'desk',  builtin:true},
];
// 그룹별 부착 본 매핑 — 커스텀 카테고리 추가 시 group만 선택해도 bone이 자동 결정됨
const GROUP_TO_BONE = { head:'head', cloth:'spine', deco:'spine', hand:'head', desk:'desk' };   // hand의 경우 UI에서 handL/handR 중 선택
// 커스텀 카테고리 (서버 카탈로그의 categories 에서 받아 여기 채워짐 — catalog-sync.js)
let customPartCats = [];   // [{cat, label, icon, group, bone}]
// 기본(내장) 카테고리 이름/아이콘 덮어쓰기 — 서버 카탈로그의 categories 에서 받는다. { cat: {label, icon} }
//   예: 관리자가 '망토'를 '겉옷'으로 바꾸면 모든 사용자에게 그 이름으로 보임. cat 식별자와 동작은 그대로.
let partCatOverrides = {};
// 실제 사용될 통합 목록 — BUILTIN + custom 병합.
let PART_CATS = BUILTIN_PART_CATS.slice();
function rebuildPartCats(){
  const _ov = c=>{
    const o = partCatOverrides && partCatOverrides[c.cat];
    if(!o) return c;
    return Object.assign({}, c, {
      label: (o.label!=null && String(o.label).trim()) ? String(o.label) : c.label,
      icon:  (o.icon!=null  && String(o.icon).trim())  ? String(o.icon)  : c.icon,
      renamed: true,
    });
  };
  PART_CATS = BUILTIN_PART_CATS.map(_ov).concat(customPartCats.map(c=>({
    cat: c.cat, label: c.label, icon: c.icon || '🏷️',
    bone: c.bone || GROUP_TO_BONE[c.group] || 'head',
    group: c.group || 'head',
    custom: true,
  })));
}
function partCatInfo(cat){ return PART_CATS.find(c=>c.cat===cat)||null; }
/* 🪑 이 카테고리가 '책상 위'인가 — bone:'desk' 는 본 이름이 아니라 예약어다.
   ⚠️ 캐릭터에 'desk' 라는 본이 생기면 그 본과 여기가 충돌한다. 그럴 일은 없다고 보지만,
      혹시 GLB 에 그런 이름이 들어오면 이 예약어부터 바꿀 것. */
function isDeskPartCat(info){ return !!(info && info.bone === 'desk'); }
/* 파츠 wrapper 를 붙일 자리. 책상 카테고리만 본이 아니라 deskAnchor 로 간다.
   ★ 좌석·생성기 미리보기·꾸미기 미리보기가 전부 deskAnchor 를 갖고 있어야 한다 —
     하나라도 빠지면 그 화면에서만 '부착 본 없음' 으로 조용히 사라진다. */
function partAttachTarget(seat, info){
  if(!seat || !info) return null;
  /* 📌 deskAnchor 자체가 아니라 그 안의 핀에 붙는다 — 핀은 책상 위치 오프셋만 상쇄한다
     (deskPartAnchorOf 주석). 배율·X 스트레치 상쇄는 앵커에서 그대로 물려받으므로
     파츠의 크기와 월드 배율은 예전과 같다. */
  if(isDeskPartCat(info)) return deskPartAnchorOf(seat) || seat.deskAnchor || null;
  return (seat.bones && seat.bones[info.bone]) || null;
}
function partsInGroup(group){ return PART_CATS.filter(c=>c.group===group && !c.animalOnly); }   // 🐾 동물 전용 제외
// 활성 서브카테고리에서 활성 그룹 찾기 (URL 라우팅 없이 상태 유지용)
function groupOfCat(cat){ const info=partCatInfo(cat); return info && info.group; }
/* 파츠 엔트리 — 구버전(문자열 id) ↔ 신버전({id, xf}) 호환 헬퍼 */
function defaultPartXf(){ return {scale:1, pos:[0,0,0], rot:[0,0,0], color:{}}; }
function partEntryId(e){ return (e && typeof e==='object') ? e.id : e; }
// ★ 버그 수정: 예전엔 e.xf가 없으면 매번 새 defaultPartXf 객체를 반환했는데, 그 임시 객체에 색상을
//   저장해도 entry엔 안 붙어서 저장 후 로드 시 색상이 사라졌음. e.xf가 없으면 새로 만들어 e에 붙이는
//   lazy init 방식으로 변경 — 반환된 xf에 값을 넣으면 그대로 entry에 저장됨.
/* ★ 버그 수정(모자 크기 버튼 무반응 + 꾸미기창 재진입 시 크기 리셋):
   equippedParts[cat]은 "entry 하나"일 수도, "entry 여러 개를 담은 컨테이너"(🔗 stackable 배열,
   또는 Firebase가 배열을 저장하며 만든 {0:..,1:..} 숫자키 맵)일 수도 있다.
   호출부가 실수로 컨테이너를 넘겼을 때 아래 lazy init이 컨테이너에 유령 .xf를 만들어 붙였고,
   그 결과 (1) 크기 조절이 아무 파츠에도 반영되지 않고 (2) 숫자키 맵의 경우 entriesForCat의
   "키가 전부 숫자인가" 판정이 깨져 파츠 목록 자체가 무효화 → 다음 진입 때 크기가 초기화됐다.
   컨테이너면 절대 오염시키지 않고 임시 기본값만 돌려준다. */
function isPartEntryContainer(e){
  if(Array.isArray(e)) return true;
  if(!e || typeof e!=='object' || e.id) return false;
  const ks = Object.keys(e).filter(k => k!=='xf' && k!=='instances');
  return ks.length>0 && ks.every(k => /^\d+$/.test(k));
}
function partEntryXf(e){
  if(!e || typeof e!=='object') return defaultPartXf();
  if(isPartEntryContainer(e)) return defaultPartXf();   // ★ 컨테이너엔 xf를 붙이지 않는다
  if(!e.xf) e.xf = defaultPartXf();
  return e.xf;
}
// ★ 런처9: 다중 파츠 인스턴스 지원.
//   entry.instances = [xf1, xf2, ...] (추가 인스턴스만; 인덱스 0은 entry.xf가 담당).
//   partEntryInstances(entry) → [xf0, xf1, ...] 전체 목록 반환 (인덱스 0 포함).
//   ★ 인스턴스 배열의 빈 요소도 lazy init — 위와 같은 이유(임시 객체 저장 방지).
// ★ 버그 수정(다중 파츠가 적용 안 되던 문제):
//   entry.instances는 배열인데, Firebase Realtime DB를 왕복하면 {0:xf, 1:xf} 숫자키 객체로 돌아온다.
//   아래 헬퍼들이 전부 Array.isArray로만 판정해서, 그 순간 인스턴스 개수가 0으로 보이고
//   extra wrapper가 아예 생성되지 않았다(= 개수를 늘려도 기즈모가 붙을 대상이 없음).
//   읽기 전에 한 번 정규화해서 진짜 배열로 되돌린다(in-place라 이후 저장에도 배열로 유지됨).
function normalizePartEntryInstances(e){
  if(!e || typeof e!=='object' || Array.isArray(e)) return null;
  const ins = e.instances;
  if(!ins) return null;
  if(Array.isArray(ins)) return ins;
  if(typeof ins === 'object'){
    const keys = Object.keys(ins).filter(k => /^\d+$/.test(k));
    if(keys.length){
      e.instances = keys.sort((a,b)=>+a-+b).map(k => ins[k]).filter(Boolean);
      return e.instances;
    }
  }
  delete e.instances;   // 알 수 없는 형태는 버림(하위호환)
  return null;
}
function partEntryInstances(e){
  const xf0 = partEntryXf(e);
  if(!e || typeof e!=='object') return [xf0];
  const ins = normalizePartEntryInstances(e);
  if(!ins) return [xf0];
  return [xf0, ...ins.map((x, i)=>{
    if(!x){ e.instances[i] = defaultPartXf(); return e.instances[i]; }
    return x;
  })];
}
function partEntryInstanceCount(e){
  const ins = normalizePartEntryInstances(e);
  return ins ? (1 + ins.length) : 1;
}

// ────────────────────────────────────────────────────────────────────
// 🔗 stackable: 같은 카테고리에 여러 파츠 공존 (rec.stackable=true인 파츠는 다른 파츠와 함께 착용 가능)
//   스키마: def.equippedParts[cat]가 객체 하나(기존) OR 배열(신규 다중)로 둘 다 허용.
//   접근 지점을 이 헬퍼로 감싸서 호출자는 항상 배열로 다룰 수 있음. 하위 호환 안전.
// ────────────────────────────────────────────────────────────────────
function entriesForCat(def, cat){
  if(!def || !def.equippedParts) return [];
  const e = def.equippedParts[cat];
  if(!e) return [];
  if(Array.isArray(e)) return e;
  // 🔗 Firebase Realtime DB는 sparse 배열이나 배열 저장 시 종종 {0:..., 1:...} 객체로 저장.
  //   숫자 키가 있고 id 필드가 없으면 배열이었던 것으로 간주해 복원.
  // ★ 예전엔 every(숫자)를 요구해서, 어딘가 실수로 붙은 xf 키 하나 때문에 판정이 깨지면
  //   파츠 목록 전체가 무효(entry 하나로 오인)가 됐다 — 이미 오염된 저장본도 살아나도록
  //   "숫자 키가 하나라도 있으면" 복원하고 나머지 키는 무시한다(자가 치유).
  if(typeof e === 'object' && !e.id){
    const numKeys = Object.keys(e).filter(k => /^\d+$/.test(k));
    if(numKeys.length){
      return numKeys.sort((a,b)=>+a-+b).map(k => e[k]).filter(v => v && v.id);
    }
  }
  return [e];
}
// 특정 카테고리 첫 번째 entry (기존 단일 파츠 로직 대체용)
function firstEntryForCat(def, cat){ return entriesForCat(def, cat)[0] || null; }
// id로 entry 찾기
function findEntryById(def, cat, id){ return entriesForCat(def, cat).find(e => partEntryId(e) === id) || null; }
// 카테고리에 착용 중인 id 목록
function catEquippedIds(def, cat){ return entriesForCat(def, cat).map(e => partEntryId(e)).filter(Boolean); }

// ────────────────────────────────────────────────────────────────────
// hides 정규화 — Firebase Realtime DB가 빈 배열을 자동 삭제하고, 배열을 종종 {0:x, 1:y} 객체로 저장하는
//   특성 때문에 rec.hides의 원본 형태가 어긋날 수 있음. 이걸 견고하게 처리하는 헬퍼.
//   - 관리자가 명시적으로 빈 hides로 등록한 파츠 vs 옛날 hides 필드가 없던 파츠를 구분해야 함.
//   - 저장 시 빈 배열은 ['__none__'] sentinel로 대체 → Firebase에서도 유지됨.
//   - 로드 시 이 헬퍼가 정규화된 배열을 반환하거나, null(옛 파츠)을 반환.
const HIDES_NONE_SENTINEL = '__none__';
function toHidesForSave(hides){
  return (Array.isArray(hides) && hides.length) ? hides : [HIDES_NONE_SENTINEL];
}
function getRecHides(rec){
  if(!rec) return null;
  let raw = rec.hides;
  // Firebase에서 배열이 {0:x, 1:y}로 저장된 경우 배열로 복원
  if(raw && typeof raw === 'object' && !Array.isArray(raw)){
    const keys = Object.keys(raw);
    if(keys.length && keys.every(k => /^\d+$/.test(k))){
      raw = keys.sort((a,b)=>+a-+b).map(k => raw[k]);
    }
  }
  if(!Array.isArray(raw)) return null;   // 옛 파츠 (hides 필드 자체 없음 → 하위호환 fallback으로 감)
  if(raw.length === 1 && raw[0] === HIDES_NONE_SENTINEL) return [];   // 명시적 "아무것도 안 숨김"
  // 혹시 섞여 있을 경우 sentinel 필터
  return raw.filter(h => h !== HIDES_NONE_SENTINEL);
}
/* 옷 파츠가 차지하는 부위 — 관리자가 정한 hides, 없는 옛 파츠는 카테고리 관례. 부위가 하나라도 겹치는 두 옷은 같이 못 입는다(장착 · alignPartCats 가 같이 쓴다) */
function clothHidesOf(rec, cat){
  const explicit = getRecHides(rec);
  if(explicit !== null) return explicit;
  return cat==='onepiece' ? ['top','bottom','onepiece'] : cat==='cape' ? [] : [cat];
}
const CLOTH_CATS = ['top','bottom','onepiece','cape'];
// entry 추가 (stackable) — 이미 있으면 무시(중복 방지)
/* 🧩 {0:..,1:..} 숫자키 맵(Firebase 가 배열을 저장하며 만든 모양)을 진짜 배열로 펴 둔다.
   [왜] 아래 둘은 «배열 아니면 entry 하나» 로만 갈랐다. 숫자키 맵이 오면 add 는 그 맵을 entry 하나로 여겨
     [맵, 새 entry] 로 싸 버리고(맵 안의 모자·리본이 id 없는 덩어리가 되어 안 보인다), remove 는 맵의 .id 가
     없어 **아무것도 안 뺀다.** entriesForCat 은 이미 이 모양을 읽을 줄 안다 — 쓰는 쪽도 같은 눈으로 본다. */
function _flattenCatContainer(def, cat){
  const cur = def && def.equippedParts && def.equippedParts[cat];
  if(cur && !Array.isArray(cur) && isPartEntryContainer(cur)){
    const arr = entriesForCat(def, cat).slice();
    if(arr.length === 0) delete def.equippedParts[cat];
    else def.equippedParts[cat] = (arr.length === 1) ? arr[0] : arr;
  }
}
function addEntryToCat(def, cat, entry){
  def.equippedParts = def.equippedParts || {};
  _flattenCatContainer(def, cat);
  const cur = def.equippedParts[cat];
  const newId = partEntryId(entry);
  if(!cur){ def.equippedParts[cat] = entry; return; }
  if(Array.isArray(cur)){
    if(!cur.find(e => partEntryId(e) === newId)) cur.push(entry);
    return;
  }
  // 기존 단일 → 배열로 승격
  if(partEntryId(cur) !== newId) def.equippedParts[cat] = [cur, entry];
}
// entry 제거 by id
function removeEntryFromCat(def, cat, id){
  if(!def || !def.equippedParts) return;
  _flattenCatContainer(def, cat);
  const cur = def.equippedParts[cat];
  if(!cur) return;
  if(Array.isArray(cur)){
    const idx = cur.findIndex(e => partEntryId(e) === id);
    if(idx >= 0) cur.splice(idx, 1);
    if(cur.length === 0) delete def.equippedParts[cat];
    else if(cur.length === 1) def.equippedParts[cat] = cur[0];   // 하나만 남으면 단일로 축소
    return;
  }
  if(partEntryId(cur) === id) delete def.equippedParts[cat];
}
/* 카탈로그에서 카테고리가 바뀐 파츠를 def 의 새 카테고리로 옮긴다 — def 의 카테고리와 카탈로그가 어긋나면 장착 · 꾸미기 창 · 벗기가 저마다 다르게 판정한다.
   읽는 곳마다 맞추지 말고 def 가 들어오는 자리(옷장 받기 · 카탈로그 도착 · 캐릭터 코드)에서 이것을 부른다.
   이미 보이는 파츠가 이긴다 — 새 카테고리에 같은 파츠 · 다른 일반 파츠 · 부위가 겹치는 옷이 있으면 옮기지 않고 뺀다.
   파츠나 새 카테고리 정보를 모르면 손대지 않는다. 저장은 하지 않는다 — 다음 saveSlots 가 달라진 것으로 보고 싣는다. @return {{moved:string[], dropped:string[]}} */
function alignDefPartCats(def){
  const out = { moved:[], dropped:[] };
  if(!def || !def.equippedParts) return out;
  const recIn = (id, cat)=>savedParts.find(p=>p.id===id && p.cat===cat);
  const movedRec = (id, cat)=>{ const rec = recIn(id, cat) ? null : savedParts.find(p=>p.id===id); return rec && partCatInfo(rec.cat) ? rec : null; };
  if(!Object.keys(def.equippedParts).some(cat=>catEquippedIds(def, cat).some(id=>movedRec(id, cat)))) return out;
  // 사본을 고친다 — 직전 저장 모양(slot-save.js lastOut)이 같은 객체를 들고 있어, 그대로 고치면 «못 올린 고침» 으로 보여 다른 PC 의 새 캐릭터를 덮는다
  def.equippedParts = JSON.parse(JSON.stringify(def.equippedParts));
  def.partXfMemory = JSON.parse(JSON.stringify(def.partXfMemory || {}));
  Object.keys(def.equippedParts).forEach(cat=>{
    entriesForCat(def, cat).slice().forEach(entry=>{
      const id = partEntryId(entry), rec = movedRec(id, cat);
      if(!rec) return;
      const info = partCatInfo(rec.cat);
      const worn = c=>entriesForCat(def, c).map(e=>recIn(partEntryId(e), c)).filter(Boolean);   // 그 카테고리에서 지금 보이는 파츠
      const clash = !!findEntryById(def, rec.cat, id)
        || (!rec.stackable && worn(rec.cat).some(r=>!r.stackable))
        || (info.group==='cloth' && CLOTH_CATS.some(c=>c!==rec.cat && worn(c).some(r=>clothHidesOf(r, c).some(h=>clothHidesOf(rec, rec.cat).includes(h)))));
      removeEntryFromCat(def, cat, id);
      const from = partCatInfo(cat);
      // 붙는 본이 다르면 맞춰 둔 자리 · 크기 · 각도는 맞지 않는다 — 등록된 기본값으로 두고 색 · 그림은 가져간다
      const { scale, pos, rot } = Object.assign(defaultPartXf(), JSON.parse(JSON.stringify(rec.defaultXf || {})));
      const kept = (from && from.bone===info.bone) ? entry : { id, xf: Object.assign({}, partEntryXf(entry), { scale, pos, rot }) };
      const memKey = rec.cat + ':' + id;
      if(!clash) addEntryToCat(def, rec.cat, kept);
      else if(!def.partXfMemory[memKey]) def.partXfMemory[memKey] = partEntryXf(kept);   // 벗은 것과 같다 — 다시 입으면 맞춰 둔 그대로
      (clash ? out.dropped : out.moved).push(id + ' ' + cat + '→' + rec.cat);
    });
  });
  return out;
}
/* 이 PC 의 캐릭터 전부(내 좌석 · 슬롯 · 생성기 · extraDefs = 열린 꾸미기 초안)를 맞춘다. 남의 좌석은 그 사람 앱이 정한다. 좌석에 붙은 것은 부르는 쪽이 다시 맞춘다. @return 바뀐 파츠 수 */
function alignPartCats(extraDefs){
  const defs = new Set(seats.filter(s=>s && !s.remote).map(s=>s.charDef).concat(slots(), extraDefs || [], cBase() ? cBase().charDef : null));
  const moved = [], dropped = [], me = findMySeat();
  let mine = false;   // 내 좌석 캐릭터가 바뀌었나
  defs.forEach(def=>{
    const r = alignDefPartCats(def);
    moved.push(...r.moved); dropped.push(...r.dropped);
    if(me && def===me.charDef && r.moved.length + r.dropped.length) mine = true;
  });
  const n = moved.length + dropped.length;
  if(!n) return 0;
  console.warn('[파츠] 카탈로그에서 카테고리가 바뀐 파츠를 맞췄습니다 — 옮김: ' + ([...new Set(moved)].join(', ') || '없음') + ' / 뺌: ' + ([...new Set(dropped)].join(', ') || '없음'));
  if(mine && Presence() && Presence().active()) Presence().updateDef(me.charDef);   // 방에 있으면 친구 화면에도
  return n;
}
// 인덱스 idx의 xf를 새 값으로 치환 (idx 0 = entry.xf, idx>=1 = entry.instances[idx-1])
function setPartEntryInstanceXf(e, idx, xf){
  if(!e || typeof e!=='object' || isPartEntryContainer(e)) return;
  if(idx===0){ e.xf = xf; return; }
  normalizePartEntryInstances(e);
  e.instances = Array.isArray(e.instances) ? e.instances : [];
  while(e.instances.length < idx) e.instances.push(defaultPartXf());
  e.instances[idx-1] = xf;
}
function addPartEntryInstance(e){
  if(!e || typeof e!=='object' || isPartEntryContainer(e)) return;
  normalizePartEntryInstances(e);
  e.instances = Array.isArray(e.instances) ? e.instances : [];
  e.instances.push(defaultPartXf());
}
function removePartEntryInstance(e, idx){
  if(!e || typeof e!=='object' || isPartEntryContainer(e)) return;
  const ins = normalizePartEntryInstances(e);
  if(idx===0){
    // 첫 인스턴스는 지울 수 없음 — 대신 두 번째 인스턴스를 첫 자리로 승격
    if(ins && ins.length){ e.xf = ins.shift(); }
    return;
  }
  if(ins && idx-1 < ins.length){ ins.splice(idx-1, 1); }
}
let savedParts=[];   // [{id, cat, name, icon, glb(base64)}]
/* 🗂️ 카탈로그 몫(fromCatalog · 서버가 원본 · 카탈로그 동기화가 채운다)과 이 계정 몫(코드로 추가한 파츠 — 계정 칸)을 가른다(commission.js 와 같은 규칙).
   ★ 로그인 때 읽은 값으로 카탈로그 몫을 덮지 않는다 — 카탈로그에 같은 id 가 없는 계정 몫만 더한다. */
function loadLocal(){
  const raw = accountStore.get(SAVED_PARTS_KEY);   // 비어 있으면 null(저장한 적 없음). 깨진 값이면 JSON.parse 가 던진다 — 숨기지 않는다(user-local 이 경고)
  const a = raw === null ? [] : JSON.parse(raw).filter(p=>!p.fromCatalog);   // 옛 PC 칸에 섞여 있던 카탈로그 사본은 읽지 않는다
  const have = new Set(savedParts.map(p=>p.id));
  savedParts = savedParts.concat(a.filter(p=>!have.has(p.id)).map(_normPartRec));
}
function resetLocal(){ savedParts = savedParts.filter(p=>p.fromCatalog); }
/* 🎰 가챠 파츠는 **항상** 겹쳐 입는다(stackable) — 들어오는 입구 두 곳(로컬 캐시 · 카탈로그)에서 못박는다.
   [제보 2026-09-23] "보관함 모자를 끼웠다 뺐더니 원래 쓰던 기본 모자까지 같이 빠졌다."
   [원인] 등록(신규·수정)은 가챠면 stackable 을 강제한다(파츠 등록 핸들러 주석). 그런데 **그 규칙이 생기기
     전에 올라간 가챠 파츠**는 카탈로그에 stackable:false 로 남아 있고, 여기까지 그대로 들어왔다.
     그러면 toggleEquip 이 그 파츠를 «일반 파츠»로 보고 **같은 칸의 기존 일반 모자를 def 에서 빼고 갈아 끼운다.**
     가챠 모자가 기본 모자를 덮고 있어서 끼울 때는 티가 안 나고, 뺄 때 둘 다 없어진 것으로 보인다.
   ★ 읽는 자리(rec.stackable 을 보는 곳이 열 군데가 넘는다)를 고치지 않고 들어오는 입구에서 값을 맞춘다 —
     등록이 이미 지키는 약속과 같은 값이므로 새 규칙이 아니다. 확인 뒤 userLocal 칸(savedParts)이 좌석을 세우기 **전에** 부른다(loadLocal).
   ⚠️ 관리자가 그 파츠를 한 번 다시 저장하면 카탈로그 값도 true 로 고쳐진다(catalog-admin-api.js partBody). */
function _normPartRec(p){ if(p && p.gacha && !p.stackable) p.stackable = true; return p; }
function persistSavedParts(){
  // 이 계정 몫(fromCatalog 아닌 것 — base64 glb 포함)만 계정 칸에 쓴다. 카탈로그 몫은 서버가 원본이고 catalog-api.js 가 서버 한 벌로 채운다.
  if(!accountStore.setQuiet(SAVED_PARTS_KEY, JSON.stringify(savedParts.filter(p=>!p.fromCatalog)))){ console.warn('[파츠] 계정 칸에 쓰지 못했어요'); notifyError('E-CHAR-24'); }
}
function partsInCat(cat){ return savedParts.filter(p=>p.cat===cat); }
/* 🎰 카테고리 상한은 "꾸미기 창에 진열되는 파츠"의 상한이다.
   [증상] 가챠 파츠를 등록하려는데 "이 카테고리는 최대 12개까지예요"로 막힌다(제보).
   [원인] 상한을 partsInCat(=그 카테고리 전부)으로 셌다. 그런데 가챠 파츠는 renderWardrobe에서
          카테고리 칸이 아니라 도감(꾸미기 창 «도감» 탭)에 진열된다(카테고리 칸에는 뽑은 것만 🎰 로 덧붙는다)
          — 진열 칸을 하나도 안 쓰는데 칸 수에는 같이 세어졌다. 그래서 모자처럼 꾸미기 파츠가
          이미 찬 카테고리에서는 가챠 파츠를 한 개도 등록할 수 없었고, 반대로 가챠를 몇 개 등록해두면
          그만큼 꾸미기 칸이 줄었다.
   [대응] 두 통을 따로 센다. 세는 기준은 "지금 등록하려는 것이 가챠인가"이므로, 상한 검사보다
          🎰 체크박스를 먼저 읽어야 한다(등록 핸들러 참고).
   ⚠️ order(진열 순서)는 일부러 카테고리 전체 기준 그대로 둔다 — 두 목록 다 order 오름차순으로만
     정렬하므로 값이 계속 커지기만 하면 새 파츠는 자기 통의 맨 끝에 선다. 통마다 따로 매기면
     기존 파츠들과 번호가 겹쳐 순서가 흔들린다. */
function isGachaPart(rec){ return !!(rec && rec.gacha); }   // 가챠 파츠인가 — 카탈로그 항목의 깃발(가챠 · 꾸미기가 같이 읽는다)
function partsInCatFor(cat, gacha){ return partsInCat(cat).filter(p=>!!isGachaPart(p) === !!gacha); }
function partCatLimit(gacha){ return gacha ? MAX_GACHA_PARTS_PER_CAT : MAX_PARTS_PER_CAT; }
/* 관리자 — 같은 카테고리 안에서 드래그로 파츠 진열 순서 변경(화면은 바로 · 서버 진열대에도 쓴다) */
async function reorderSavedPart(draggedId, targetId, cat){
  const catItems = savedParts.filter(p=>p.cat===cat);
  const draggedIdx = catItems.findIndex(p=>p.id===draggedId);
  const targetIdx = catItems.findIndex(p=>p.id===targetId);
  if(draggedIdx<0 || targetIdx<0) return false;
  const [item] = catItems.splice(draggedIdx,1);
  catItems.splice(targetIdx,0,item);
  /* 서버 진열대(CATEGORY:{코드})에 순서 전체를 먼저 보낸다 — 서버 카탈로그에 있는 파츠만(로컬 전용은 서버가 모르는 물건이다).
     서버가 받은 뒤에야 이 PC 순서를 바꾼다 — 못 쓰면 번호로 알리고(catalogAdmin) 화면 순서는 그대로 둔다. */
  const ids = catItems.filter(p=>p.fromCatalog).map(p=>p.id);
  if(ids.length && !(await catalogAdmin.saveShelfOrReport('CATEGORY:'+cat, ids))) return false;
  // 기다리는 사이 목록이 바뀌었을 수 있어 다시 읽고 같은 자리에 끼운다
  const fresh = savedParts.filter(p=>p.cat===cat);
  const others = savedParts.filter(p=>p.cat!==cat);
  const dI = fresh.findIndex(p=>p.id===draggedId), tI = fresh.findIndex(p=>p.id===targetId);
  if(dI<0 || tI<0) return false;
  const [it2] = fresh.splice(dI,1);
  fresh.splice(tI,0,it2);
  savedParts = [...others, ...fresh];
  // 새 순서를 각 항목의 order 필드로 기록(로컬)
  fresh.forEach((p,i)=>{ p.order=i; });
  persistSavedParts();
  return true;   // 바꿨다 — 꾸미기 창은 부르는 쪽(wardrobe.js)이 다시 그린다
}

return {
  DESK_LICENSE_HOLD,
  ITEM_LICENSE_HOLD,
  MAX_GACHA_PARTS_PER_CAT,
  MAX_PARTS_PER_CAT,
  PART_CATS: ()=>PART_CATS,   // 읽는 함수
  PART_GROUPS,
  WD_DESK_TAB,
  _licenseLockedDeskId,
  _normPartRec,
  _wdLicenseDesks,
  addEntryToCat,
  alignPartCats,
  addPartEntryInstance,
  catEquippedIds,
  clothHidesOf,
  customPartCats: ()=>customPartCats,   // 읽는 함수
  setCustomPartCats: (v)=>{ customPartCats = v; },   // 쓰는 함수 — app.js 가 비운다
  defaultPartXf,
  entriesForCat,
  findEntryById,
  firstEntryForCat,
  getRecHides,
  groupOfCat,
  isDeskPartCat,
  isGachaPart,
  loadLocal,    // 🗂️ 확인 뒤 계정 칸에서 읽는다(launcher/user-local.js)
  resetLocal,   // 세션이 끝날 때 이 계정 몫을 비운다
  partAttachTarget,
  partCatInfo,
  partCatLimit,
  partCatOverrides: ()=>partCatOverrides,   // 읽는 함수
  setPartCatOverrides: (v)=>{ partCatOverrides = v; },   // 쓰는 함수 — app.js 가 비운다
  partEntryId,
  partEntryInstanceCount,
  partEntryInstances,
  partEntryXf,
  partsInCat,
  partsInCatFor,
  partsInGroup,
  persistSavedParts,
  pruneUnownedLicenseAssets,
  rebuildPartCats,
  removeEntryFromCat,
  removePartEntryInstance,
  reorderSavedPart,
  restoreLicenseHeldAssets,
  savedParts: ()=>savedParts,   // 읽는 함수
  setSavedParts: (v)=>{ savedParts = v; },   // 쓰는 함수 — app.js 가 비운다
  setPartEntryInstanceXf,
  withHeldAssets,
  toHidesForSave,
};
}

const api = { createPremiumAssets };
if(typeof window !== 'undefined') window.TwPremiumAssets = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
