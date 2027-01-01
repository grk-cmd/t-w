/* outfit-ui.js — 👗 미리보기 아래 [전체 탈의] · [내 옷장]과 옷장 화면 (검사 sim-outfit-ui.js)
   책임: 꾸미기 초안(wardrobe.js wdDraftDef)을 통째로 벗기고 · 되돌리고 · 저장한 옷으로 갈아입힌다. 저장은 꾸미기 창과 같다(닫힐 때 commitWdDraft).
   화면: 옷장은 꾸미기 창(#wardrobePanel) 안의 #wdCloset. 열림은 창의 클래스 wd-closet 하나로 정한다 — 창이 닫히거나 탭을 고르면(selectWdTab) 떨어진다.
     세부조정 줄은 옷장이 열린 동안, 두 버튼은 파츠에 그리는 동안 CSS 가 숨긴다.
   [내 옷장]은 enabled()(서버 기능 표 outfits)가 꺼져 있으면 버튼째 없다. [전체 탈의]는 서버와 상관없다.
   api: outfit-api.js — 실패하면 던진다. 벌 수 상한도 서버 값이다(앱에 3 · 12 를 박지 않는다).
   다른 PC 에서 먼저 바뀌었거나 지워진 옷(STALE_CODES)은 오류 번호 대신 목록을 다시 받는다 — 덮어쓰지 않는다.
   deps: 아래 @param. 만드는 줄은 wardrobeMod 뒤(app.js) — onDrawn · onClassChange 를 만들 때 건다.
   내보냄: window.TwOutfitUi = { createOutfitUi(deps) } → { sync } */
(function(){
'use strict';

const NAME_MAX = 12;
const FULL_CODE = 'OUTFIT_FULL';   // 서버가 정한 벌 수를 넘음
const STALE_CODES = ['CONCURRENT_UPDATE', 'OUTFIT_NOT_FOUND'];

/** @param {{
 *   doc: Document, wardrobe: any, rules: any, api: any, enabled: () => boolean,
 *   savedParts: () => any[], isGachaPart: (rec: any) => boolean, gachaOwned: (id: string) => (boolean|null), licensed: () => (boolean|null), isAdmin: () => boolean,
 *   isDeskTab: (tab: string) => boolean, firstTab: () => string, alignParts: (def: any) => void,
 *   putThumb: (dataUrl: string) => Promise<string|null>, putPic: (dataUrl: string) => Promise<string|null>, ownParts: (parts: any) => Promise<any>,
 *   onClassChange: (el: Element, fn: () => void) => any, toast: (msg: string) => void, notifyError: (code: string, err: any) => void, goLicense: () => void }} deps
 *   gachaOwned · licensed 의 null 은 «아직 모름» */
function createOutfitUi(deps){
const doc = deps.doc;
const wardrobe = deps.wardrobe;
const rules = deps.rules;
const api = deps.api;
const enabled = deps.enabled;
const toast = deps.toast;
const notifyError = deps.notifyError;
const el = (id) => doc.getElementById(id);
const panel = el('wardrobePanel');
const undressBtn = el('wdUndress'), closetBtn = el('wdClosetBtn');

let undo = null;          // { def, parts } — [전체 탈의]로 벗은 옷. 그 초안이 아직 맨몸일 때만 되돌린다
let busy = false;         // 갈아입기 · 서버 쓰기는 한 번에 하나
let load = 'idle';        // idle · loading · ready · failed
let list = null;          // { items, max, premiumMax } — 서버가 준 것
let selId = null, menuId = null, askId = null, nameId = null;
let loadNo = 0;

const isOpen = () => panel.classList.contains('on') && panel.classList.contains('wd-closet');
const canRedress = () => !!undo && undo.def === wardrobe.wdDraftDef() && !rules.countOf(rules.partsOf(undo.def));

function sync(){
  if(!panel.classList.contains('on')){
    undo = null;
    if(panel.classList.contains('wd-closet')) panel.classList.remove('wd-closet');   // ⚠️ 없는 클래스를 떼도 class 변화 알림이 온다 — 늘 떼면 sync 가 끝없이 돈다
  }
  const open = isOpen();
  undressBtn.textContent = canRedress() ? '다시 입기' : '전체 탈의';
  closetBtn.hidden = !enabled();
  closetBtn.textContent = open ? '꾸미기로' : '내 옷장';
  el('wdTitle').textContent = open ? '내 옷장' : '🎨 꾸미기';
}

/* 한 번에 하나 — 앞 일이 도는 동안 누른 것은 버린다(미리보기를 두 번 겹쳐 다시 그리지 않게) */
async function once(fn){
  if(busy) return;
  busy = true;
  try{ await fn(); }finally{ busy = false; sync(); if(isOpen()) render(); }
}
async function redraw(){
  wardrobe.setActiveWdAdj(null);
  wardrobe._clearMultiPanelRef();
  wardrobe.detachWdGizmo();
  await wardrobe.refreshWdPreviewChar();
  wardrobe.renderWardrobe();
}
function draft(){
  const def = wardrobe.ensureWdDraft();
  if(!def) toast('먼저 캐릭터를 만들어 주세요');
  return def;
}

undressBtn.onclick = () => once(async () => {
  const def = draft(); if(!def) return;
  if(canRedress()){ const parts = undo.parts; undo = null; rules.putOn(def, parts, () => true); }
  else{
    const parts = rules.takeOff(def);
    if(!rules.countOf(parts)){ toast('벗을 파츠가 없어요'); return; }
    undo = { def, parts };
  }
  await redraw();
});

closetBtn.onclick = () => {
  if(busy) return;
  if(isOpen()){ panel.classList.remove('wd-closet'); wardrobe.renderWardrobe(); sync(); return; }
  /* 귀 · 책상 탭은 미리보기에 손잡이 · 책상을 띄운다 — 옷장에서는 첫 탭으로 옮겨 둔다 */
  const tab = wardrobe.currentWdTab();
  if(tab === wardrobe.earTab() || deps.isDeskTab(tab)) wardrobe.selectWdTab(deps.firstTab());
  wardrobe.setActiveWdAdj(null); wardrobe._clearMultiPanelRef(); wardrobe.detachWdGizmo();   // 손잡이가 카드 사진에 찍히지 않게
  wardrobe.renderWardrobe();
  panel.classList.add('wd-closet');
  selId = menuId = askId = nameId = null;
  sync();
  reload();
};

async function reload(){
  const no = ++loadNo;
  load = 'loading'; list = null; render();
  try{
    const got = await api.load();
    if(no !== loadNo) return;
    list = got; load = 'ready';
    const worn = wornId(); if(selId === null) selId = worn;
  }catch(e){
    if(no !== loadNo) return;
    load = 'failed'; notifyError('E-CHAR-34', e);
  }
  if(isOpen()) render();
}
function wornId(){
  const def = wardrobe.wdDraftDef(); if(!def || !list) return null;
  const now = usable(rules.partsOf(def)); if(!rules.countOf(now)) return null;
  const hit = list.items.find(it => rules.same(usable(it.parts), now));
  return hit ? hit.id : null;
}

/* 지금 입을 수 있는가 — 카탈로그 · 라이선스 · 보유분을 아직 모르면 «없음» 으로 빼지 않고 기다려 달라고 한다 */
function judge(parts){
  const recs = deps.savedParts(), ids = Object.keys(parts).flatMap(cat => parts[cat].map(e => e.id));
  if(!recs.length) return { wait: true };
  const no = new Set();
  for(const id of ids){
    const rec = recs.find(p => p.id === id);
    if(!rec){ no.add(id); continue; }
    if(deps.isAdmin()) continue;
    const ok = deps.isGachaPart(rec) ? deps.gachaOwned(id) : deps.licensed();
    if(ok === null) return { wait: true };
    if(!ok) no.add(id);
  }
  return { wait: false, no };
}
/* 견줄 때 쓰는 모양 — 쓸 수 없는 파츠는 갈아입을 때 빠지므로 견줄 때도 뺀다. 아직 모르면 있는 그대로 */
function usable(parts){
  const j = judge(parts);
  return j.wait ? parts : rules.keep(parts, (id) => !j.no.has(id)).parts;
}
const wear = (it) => once(async () => {
  selId = it.id; menuId = askId = null;
  const def = draft(); if(!def) return;
  const j = judge(it.parts);
  if(j.wait){ toast('입을 수 있는 파츠를 확인하는 중이에요. 잠시 후 다시 눌러 주세요'); return; }
  const left = rules.putOn(def, it.parts, (id) => !j.no.has(id));
  undo = null;
  deps.alignParts(def);
  await redraw();
  if(left.length){
    const names = left.map(id => deps.savedParts().find(p => p.id === id)).filter(r => r && r.name).map(r => r.name);
    toast('지금 쓸 수 없는 파츠 ' + left.length + '개는 빼고 입었어요' + (names.length ? ': ' + names.join(', ') : ''));
  }
});

/* 아직 안 올라간 파츠 그림(data:)을 올려 주소로 바꾼다 — parts 는 partsOf 의 사본이라 초안은 그대로다. 못 올리면 던진다(빼고 저장하면 그린 그림이 사라진다) */
async function putPics(v){
  if(!v || typeof v !== 'object') return;
  for(const k of Object.keys(v)){
    if(k === 'pic' && typeof v.pic === 'string' && v.pic.startsWith('data:')){
      const url = await deps.putPic(v.pic);
      if(!url) throw new Error('파츠 그림을 올리지 못했어요');
      v.pic = url;
    } else await putPics(v[k]);
  }
}
/* 지금 옷 → 서버에 보낼 모양. 카드 그림을 못 올려도 옷은 저장한다(그림 없는 카드) · 파츠 그림을 못 올리거나 남의 경로 그림을 못 옮기면 던진다 */
async function current(){
  const def = draft(); if(!def) return null;
  const all = rules.partsOf(def), j = judge(all);
  if(rules.countOf(all) && j.wait){ toast('저장할 수 있는 파츠를 확인하는 중이에요. 잠시 후 다시 눌러 주세요'); return null; }
  const parts = usable(all);   // 캐릭터에 기록만 남고 보이지 않는 파츠(카탈로그에서 빠짐 등)는 담지 않는다
  if(!rules.countOf(parts)){ toast('입고 있는 파츠가 없어요. 먼저 파츠를 입어 주세요'); return null; }
  const shot = wardrobe.snapWdPreview();
  let thumbUrl = null;
  if(shot){ try{ thumbUrl = await deps.putThumb(shot); }catch(e){ console.warn('[내 옷장] 그림 올리기', e); } }
  await putPics(parts);
  return { parts: await deps.ownParts(parts), thumbUrl };
}
function newName(){
  const used = new Set(list.items.map(it => it.name));
  let n = 1; while(used.has('옷 ' + n)) n++;
  return '옷 ' + n;
}
const isStale = (e) => !!e && STALE_CODES.includes(e.code);
async function refetch(){ toast('다른 곳에서 바뀐 옷이라 옷장을 다시 불러왔어요'); await reload(); }
const save = (fn) => once(async () => {
  try{ await fn(); }
  catch(e){
    if(isStale(e)) await refetch();
    else if(e && e.code === FULL_CODE){ notifyError('E-CHAR-37', e); await reload(); }
    else notifyError('E-CHAR-35', e);
  }
});
const swap = (it) => { list.items = list.items.map(x => x.id === it.id ? it : x); };
const register = () => save(async () => {
  const now = await current(); if(!now) return;
  const it = await api.create({ name: newName(), parts: now.parts, thumbUrl: now.thumbUrl });
  list.items = list.items.concat([it]); selId = nameId = it.id;   // 바로 이름을 고칠 수 있게
});
const replace = (it) => save(async () => {
  menuId = null;
  const now = await current(); if(!now) return;
  swap(await api.update(it, now)); selId = it.id;
});
const rename = (it, raw) => {
  nameId = null;
  const name = raw.trim().slice(0, NAME_MAX);
  if(!name || name === it.name){ render(); return; }
  save(async () => { swap(await api.update(it, { name })); });
};
const remove = (it) => once(async () => {
  try{ await api.remove(it); }
  catch(e){
    if(isStale(e)){ askId = null; await refetch(); } else notifyError('E-CHAR-36', e);
    return;
  }
  list.items = list.items.filter(x => x.id !== it.id);
  askId = null; if(selId === it.id) selId = null;
});

/* ── 그리기 ── */
function mk(tag, cls, text){ const e = doc.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; if(tag === 'button') e.type = 'button'; return e; }
function btn(cls, text, fn){ const b = mk('button', cls, text); b.onclick = (ev) => { ev.stopPropagation(); if(!busy) fn(); }; return b; }

function card(it, worn){
  const c = mk('div', 'wd-of' + (it.id === selId ? ' on' : ''));
  c.onclick = () => { if(nameId !== it.id && askId !== it.id) wear(it); };
  if(it.id === worn) c.appendChild(mk('span', 'wd-of-worn', '입는 중'));
  const pic = mk('div', 'wd-of-pic');
  const url = it.thumbUrl ? TwSafeHtml.safeUrl(it.thumbUrl, 'image') : '';
  if(url){ const im = mk('img'); im.src = url; im.alt = ''; pic.appendChild(im); }
  c.appendChild(pic);
  if(nameId === it.id){
    const inp = mk('input', 'wd-of-name win98sunken'); inp.value = it.name; inp.maxLength = NAME_MAX; inp.setAttribute('aria-label', '옷 이름');
    let done = false;
    const end = (v) => { if(done) return; done = true; rename(it, v); };
    inp.onclick = (ev) => ev.stopPropagation();
    inp.onkeydown = (ev) => { ev.stopPropagation(); if(ev.isComposing) return; if(ev.key === 'Enter') end(inp.value); else if(ev.key === 'Escape') end(it.name); };
    inp.onblur = () => end(inp.value);
    c.appendChild(inp);
  } else c.appendChild(mk('b', null, it.name));
  c.appendChild(mk('small', null, '파츠 ' + rules.countOf(it.parts) + '개'));
  const more = btn('wd-of-more', '⋯', () => { menuId = menuId === it.id ? null : it.id; askId = null; render(); });
  more.title = '이름 바꾸기 · 교체 · 지우기'; more.setAttribute('aria-label', it.name + ' 메뉴');
  c.appendChild(more);
  if(menuId === it.id){
    const m = mk('div', 'wd-of-menu');
    m.appendChild(btn(null, '이름 바꾸기', () => { menuId = null; nameId = it.id; render(); }));
    m.appendChild(btn(null, '지금 옷으로 교체', () => replace(it)));
    m.appendChild(btn(null, '지우기', () => ask(it.id)));
    c.appendChild(m);
  }
  if(askId === it.id){
    const a = mk('div', 'wd-of-ask'); a.appendChild(mk('span', null, '이 옷을 지울까요?'));
    const yes = btn('wd-gizmo-btn', '지우기', () => remove(it)); yes.id = 'wdOfYes';
    a.appendChild(yes); a.appendChild(btn('wd-gizmo-btn', '취소', () => { askId = null; render(); }));
    a.onclick = (ev) => ev.stopPropagation();
    c.appendChild(a);
  }
  return c;
}
function ask(id){ menuId = null; askId = id; render(); const y = el('wdOfYes'); if(y) y.focus(); }

function render(){
  const box = el('wdCloset'); box.textContent = '';
  if(load !== 'ready'){
    const w = mk('div', 'wd-empty', load === 'failed' ? '옷장을 불러오지 못했어요.' : '옷장을 불러오는 중이에요…');
    if(load === 'failed'){ w.appendChild(mk('br')); w.appendChild(btn('wd-locked-go', '다시 시도', reload)); }
    box.appendChild(w); return;
  }
  const n = list.items.length, worn = wornId();
  box.appendChild(mk('div', 'wd-of-count', n + ' / ' + list.max));
  const grid = mk('div', 'wd-of-grid');
  list.items.forEach(it => grid.appendChild(card(it, worn)));
  if(n < list.max){
    const add = btn('wd-of wd-of-add', null, register);
    add.appendChild(mk('span', null, '＋')); add.appendChild(mk('b', null, '지금 옷 등록하기'));
    grid.appendChild(add);
  } else if(list.max < list.premiumMax){
    const f = mk('div', 'wd-of-full', '프리미엄은 ' + list.premiumMax + '벌까지 저장할 수 있어요'); f.appendChild(mk('br'));
    f.appendChild(btn('wd-locked-go', '라이선스 등록하러 가기', deps.goLicense));
    grid.appendChild(f);
  }
  box.appendChild(grid);
  box.classList.toggle('busy', busy);
  const inp = box.querySelector('input'); if(inp && !busy){ inp.focus(); inp.select(); }
}

/* Delete — 고른 옷 지우기(맥 키보드의 delete 는 Backspace 로 온다) · ESC — 펼친 메뉴 · 물음만 접는다(없으면 꾸미기 창이 닫힌다) */
doc.addEventListener('keydown', (ev) => {
  if(!isOpen()) return;
  const t = ev.target;
  if(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
  if(ev.key === 'Escape' && (menuId !== null || askId !== null)){ menuId = askId = null; render(); }
  else if((ev.key === 'Delete' || ev.key === 'Backspace') && !busy && load === 'ready' && askId === null && list.items.some(it => it.id === selId)) ask(selId);
  else return;
  ev.preventDefault(); ev.stopPropagation();
}, true);

wardrobe.setOnDrawn(sync);
deps.onClassChange(panel, sync);
sync();
return { sync };
}

const api = { createOutfitUi };
if(typeof window !== 'undefined') window.TwOutfitUi = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
