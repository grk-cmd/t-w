/* ═══ 👗 sim-outfit-ui.js — 꾸미기 [전체 탈의] · [내 옷장] 화면(character/outfit-ui.js) ═══
   가짜 DOM · 가짜 서버 위에서 버튼을 실제로 눌러 본다. 옷 규칙은 진짜 outfit.js.
   ・1절: 전체 탈의 · 다시 입기 · 서버 기능이 꺼져 있으면 [내 옷장] 없음
   ・2절: 옷장 — 불러오는 중 · 실패 · 등록 · 갈아입기 · 모름이면 기다림 · 못 입는 파츠(갈아입기 · 저장 · 견주기) · 가득 참
   ・3절: 이름 바꾸기 · 교체 · 지우기(메뉴 · Delete · ESC)
   ・4절: mutation test
   [실행] 저장소 루트에서 node checks/run.js sim-outfit-ui */
'use strict';
const path = require('path'), fs = require('fs');
let pass = 0, fail = 0;
const chk = (ok, msg) => { ok ? pass++ : fail++; console.log('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const src = (n) => {
  const f = [__dirname, process.cwd()].flatMap(d => [n, 'parts/character/' + n, 'app/parts/character/' + n, 'apps/desktop/app/parts/character/' + n].map(p => path.join(d, p))).find(p => fs.existsSync(p));
  if(!f){ console.log('  ? 원본 못 찾음 — ' + n); process.exit(2); }
  return fs.readFileSync(f, 'utf8');
};
const load = (s) => { const m = { exports: {} }; new Function('module', 'window', s)(m, undefined); return m.exports; };
global.TwSafeHtml = { safeUrl: u => u };   // 진짜는 sim-safe-html.js 가 본다
const UI = src('outfit-ui.js'), RULE = src('outfit.js');

function mkDom(){
  const ids = {}, keys = [];
  class El {
    constructor(tag){ this.tagName = tag.toUpperCase(); this.kids = []; this._t = ''; this.className = ''; this.hidden = false; this.value = ''; this.on = null;
      const self = this; const get = () => new Set(self.className.split(' ').filter(Boolean)), set = (s) => { self.className = [...s].join(' '); if(self.on) self.on(); };
      this.classList = { contains: c => get().has(c), add: c => { const s = get(); s.add(c); set(s); }, remove: c => { const s = get(); s.delete(c); set(s); }, toggle: (c, on) => { const s = get(); on ? s.add(c) : s.delete(c); set(s); } }; }
    set id(v){ this._id = v; ids[v] = this; } get id(){ return this._id; }
    set textContent(v){ this._t = String(v); this.kids = []; } get textContent(){ return this._t + this.kids.map(k => k.textContent).join(''); }
    appendChild(k){ this.kids.push(k); return k; } setAttribute(){} focus(){ dom.active = this; } select(){}
    all(){ return this.kids.flatMap(k => [k, ...k.all()]); }
    querySelector(sel){ return this.all().find(k => k.tagName === sel.toUpperCase()) || null; }
  }
  const dom = { active: null, createElement: t => new El(t), getElementById: i => ids[i] || null, addEventListener: (_, fn) => keys.push(fn),
    key(k, target){ const ev = { key: k, target, stopped: false, preventDefault(){}, stopPropagation(){ this.stopped = true; } }; keys.forEach(fn => fn(ev)); return ev.stopped; } };
  ['wardrobePanel', 'wdUndress', 'wdClosetBtn', 'wdTitle', 'wdCloset'].forEach(i => { new El('div').id = i; });
  return dom;
}
const tick = async () => { for(let i = 0; i < 80; i++) await null; };
const RECS = [{ id: 'h', name: '모자' }, { id: 't', name: '상의' }, { id: 't2', name: '겉옷' }, { id: 'g', name: '왕관', g: 1 }];

function mk(uiSrc, o){
  o = o || {};
  const dom = mkDom(), log = { toast: [], err: [], draws: 0, calls: [], lic: 0 };
  let def = { equippedParts: { hat: { id: 'h' }, top: { id: 't' }, deskitem: { id: 'd' } } }, tab = o.tab || 'hat', drawn = () => {};
  const panel = dom.getElementById('wardrobePanel');
  const st = Object.assign({ recs: RECS, licensed: true, owned: true, server: { items: [], max: 3, premiumMax: 12 }, failNext: null }, o);
  const rules = load(RULE).createOutfit({ entriesForCat: (d, c) => [].concat(d.equippedParts[c] || []), partEntryId: e => e.id, partEntryXf: e => e.xf || { scale: 1 }, isDeskPartCat: i => i.desk, partCatInfo: c => ({ desk: c === 'deskitem' }) });
  const call = (k, r) => async (...a) => { log.calls.push([k, ...a]); if(st.failNext){ const e = st.failNext; st.failNext = null; throw e; } return r(...a); };
  let n = 0;
  const wardrobe = { wdDraftDef: () => def, ensureWdDraft: () => def, setActiveWdAdj(){}, _clearMultiPanelRef(){}, detachWdGizmo(){}, refreshWdPreviewChar: async () => { log.draws++; }, renderWardrobe: () => drawn(),
    currentWdTab: () => tab, earTab: () => 'ear', selectWdTab: t => { tab = t; panel.classList.remove('wd-closet'); }, snapWdPreview: () => 'data:x', setOnDrawn: f => { drawn = f; } };
  load(uiSrc).createOutfitUi({ doc: dom, wardrobe, rules, enabled: () => o.enabled !== false,
    api: { load: call('load', () => JSON.parse(JSON.stringify(st.server))), create: call('create', v => Object.assign({ id: 'n' + (++n) }, v)), update: call('update', ({ id }, p) => Object.assign({}, st.server.items.find(i => i.id === id) || { id, name: '옷 1', parts: {} }, p)), remove: call('remove', () => {}) },
    savedParts: () => st.recs, isGachaPart: r => !!r.g, gachaOwned: () => st.owned, licensed: () => st.licensed, isAdmin: () => !!st.admin,
    isDeskTab: t => t === 'desk', firstTab: () => 'hat', alignParts(){}, putPic: async d => { log.calls.push(['pic', d]); return st.picFail ? null : 'https://i/pic.png'; }, putThumb: async () => { if(st.thumbFail) throw new Error('x'); return 'https://i/x.png'; }, ownParts: async p => p,
    onClassChange: (el, fn) => { el.on = fn; }, toast: m => log.toast.push(m), notifyError: c => log.err.push(c), goLicense: () => { log.lic++; } });
  panel.classList.add('on');
  const box = dom.getElementById('wdCloset');
  const click = (x) => x.onclick({ stopPropagation(){} });
  const find = (t) => box.all().find(k => k.onclick && k.tagName === 'BUTTON' && k.textContent === t);
  return { dom, log, st, box, panel, find, worn: () => Object.keys(def.equippedParts).join(), def: () => def, tab: () => tab,
    undress: dom.getElementById('wdUndress'), closet: dom.getElementById('wdClosetBtn'), title: dom.getElementById('wdTitle'),
    cards: () => box.all().filter(k => k.className.split(' ')[0] === 'wd-of' && !k.className.includes('wd-of-add')),
    press: async (x) => { click(typeof x === 'string' ? (find(x) || { onclick(){ throw new Error('버튼 없음 — ' + x); } }) : x); await tick(); } };
}
const A = { id: 'a', name: '회사옷', parts: { hat: [{ id: 'h' }] }, thumbUrl: null }, B = { id: 'b', name: '왕', parts: { hat: [{ id: 'g' }], top: [{ id: 't' }] }, thumbUrl: null };
const srv = (items, max) => ({ server: { items, max: max || 3, premiumMax: 12 } });

async function judge(s){
  const r = [], t = (ok, msg) => r.push([!!ok, msg]);
  /* 1 */
  let m = mk(s, { enabled: false });
  t(m.closet.hidden && !m.undress.hidden, '서버 기능이 꺼져 있으면 [내 옷장]만 없다');
  await m.press(m.undress);
  t(m.worn() === 'deskitem' && m.undress.textContent === '다시 입기' && m.log.draws === 1, '전체 탈의 — 책상 위 아이템만 남고 버튼이 [다시 입기]');
  await m.press(m.undress);
  t(m.worn() === 'deskitem,hat,top' && m.undress.textContent === '전체 탈의', '다시 입기 — 벗은 옷이 돌아온다');
  await m.press(m.undress); m.def().equippedParts.hat = { id: 'h' }; m.panel.classList.add('x');
  t(m.undress.textContent === '전체 탈의', '벗은 뒤 다른 것을 입으면 되돌리기는 없다');
  delete m.def().equippedParts.hat; await m.press(m.undress);
  m = mk(s); await m.press(m.undress); m.panel.classList.remove('on'); m.panel.classList.add('on');
  t(m.undress.textContent === '전체 탈의', '창을 닫으면 되돌리기는 잊는다');
  await m.press(m.undress); t(m.log.toast.length === 1 && m.log.draws === 1, '벗을 것이 없으면 알려 주고 다시 그리지 않는다');
  /* 2 */
  m = mk(s, Object.assign({ tab: 'ear' }, srv([A, B])));
  m.closet.onclick({}); t(m.box.textContent.includes('불러오는 중') && m.title.textContent === '내 옷장' && m.closet.textContent === '꾸미기로' && m.tab() === 'hat', '여는 동안 «불러오는 중» · 제목 · 버튼 · 귀 탭에서 벗어남');
  await tick();
  t(m.cards().length === 2 && m.box.textContent.includes('2 / 3') && m.find('＋지금 옷 등록하기'), '카드 둘 · 2 / 3 · 등록 칸');
  await m.press(m.cards()[0]);
  t(m.worn() === 'deskitem,hat' && m.cards()[0].textContent.includes('입는 중') && !m.cards()[1].textContent.includes('입는 중'), '카드를 누르면 바로 갈아입고 «입는 중»');
  m.panel.classList.remove('on'); t(!m.panel.classList.contains('wd-closet') && m.title.textContent === '🎨 꾸미기', '창을 닫으면 옷장도 닫힌다');
  for(const [name, o] of [['카탈로그', { recs: [] }], ['라이선스', { licensed: null }], ['보유분', { owned: null }]]){
    m = mk(s, Object.assign(srv([B]), o)); await m.press(m.closet); await m.press(m.cards()[0]);
    t(m.worn() === 'hat,top,deskitem' && m.log.toast.length === 1, name + '를 아직 모르면 벗기지 않고 기다려 달라고 한다');
  }
  m = mk(s, Object.assign(srv([B]), { owned: false })); await m.press(m.closet); await m.press(m.cards()[0]);
  t(m.worn() === 'deskitem,top' && m.log.toast[0].includes('1개') && m.log.toast[0].includes('왕관'), '없는 가챠 파츠는 빼고 입고 이름을 알려 준다');
  m = mk(s, Object.assign(srv([B]), { owned: false, licensed: false, admin: true })); await m.press(m.closet); await m.press(m.cards()[0]);
  t(m.worn() === 'deskitem,hat,top' && !m.log.toast.length, '관리자는 모두 입는다');
  m = mk(s, { failNext: new Error('x') }); await m.press(m.closet);
  t(m.log.err.join() === 'E-CHAR-34' && m.box.textContent.includes('불러오지 못했어요') && !m.find('＋지금 옷 등록하기'), '못 받으면 빈 옷장이 아니라 실패로 보인다');
  await m.press('다시 시도'); t(m.box.textContent.includes('0 / 3'), '다시 시도하면 받는다');
  await m.press('＋지금 옷 등록하기');
  let c = m.log.calls.find(x => x[0] === 'create')[1];
  t(c.name === '옷 1' && Object.keys(c.parts).join() === 'hat,top' && c.thumbUrl && m.cards().length === 1 && m.box.querySelector('input'), '등록 — 옷만 · 자동 이름 · 그림 · 바로 이름 고치기');
  /* 쓸 수 없는 파츠 — 'x' 는 카탈로그에 없다 */
  const ghost = (o) => { const g = mk(s, o); g.def().equippedParts.cape = { id: 'x', xf: { pic: 'data:x' } }; return g; };
  const sent = () => m.log.calls.find(x => x[0] === 'create' || x[0] === 'update');
  m = ghost(); await m.press(m.closet); await m.press('＋지금 옷 등록하기');
  t(Object.keys(sent()[1].parts).join() === 'hat,top' && !m.log.calls.some(x => x[0] === 'pic') && m.def().equippedParts.cape, '등록 — 쓸 수 없는 파츠는 담지 않고 그 그림도 안 올린다 · 캐릭터는 그대로');
  t(m.cards()[0].textContent.includes('입는 중') && m.cards()[0].textContent.includes('파츠 2개'), '등록하자마자 «입는 중» · 개수는 담은 것만');
  await m.press(m.cards()[0]); t(!m.log.toast.length && m.cards()[0].textContent.includes('입는 중'), '그 옷을 입어도 «빼고 입었어요» 가 안 뜬다');
  m = ghost(srv([A])); await m.press(m.closet); await m.press('⋯'); await m.press('지금 옷으로 교체');
  t(Object.keys(sent()[2].parts).join() === 'hat,top', '교체도 쓸 수 없는 파츠를 담지 않는다');
  m = mk(s, Object.assign(srv([B]), { owned: false })); await m.press(m.closet); await m.press(m.cards()[0]);
  t(m.cards()[0].textContent.includes('입는 중'), '못 입는 파츠가 섞인 옷도 입으면 «입는 중»');
  m = mk(s, { licensed: false }); await m.press(m.closet); await m.press('＋지금 옷 등록하기');
  t(!sent() && m.log.toast.length === 1, '쓸 수 있는 파츠가 하나도 없으면 보내지 않는다');
  m = mk(s, Object.assign(srv([{ id: 'z', name: '옛옷', parts: { cape: [{ id: 'x' }] } }]), {})); await m.press(m.undress); await m.press(m.closet);
  t(!m.cards()[0].textContent.includes('입는 중'), '맨몸은 쓸 수 없는 파츠뿐인 옷과 같지 않다');
  for(const [name, o] of [['카탈로그', { recs: [] }], ['라이선스', { licensed: null }]]){
    m = mk(s, Object.assign(srv([{ id: 'w', name: '그대로', parts: { hat: [{ id: 'h' }], top: [{ id: 't' }] } }]), o)); await m.press(m.closet);
    t(m.cards()[0].textContent.includes('입는 중'), name + '를 아직 몰라도 똑같은 옷은 «입는 중»');
    await m.press('＋지금 옷 등록하기'); t(!sent() && m.log.toast.length === 1 && m.log.toast[0].includes('확인하는 중'), name + '를 아직 모르면 저장하지 않고 기다려 달라고 한다');
  }
  m = mk(s, { thumbFail: true }); await m.press(m.closet); await m.press('＋지금 옷 등록하기');
  t(m.cards().length === 1 && m.log.calls[1][1].thumbUrl === null, '그림을 못 올려도 옷은 저장된다');
  m = mk(s); await m.press(m.undress); await m.press(m.closet); await m.press('＋지금 옷 등록하기');
  t(m.log.calls.length === 1 && m.log.toast.length === 1, '입은 것이 없으면 보내지 않는다');
  m = mk(s); await m.press(m.closet); m.st.failNext = Object.assign(new Error('x'), { code: 'OUTFIT_FULL' }); await m.press('＋지금 옷 등록하기');
  t(m.log.err.join() === 'E-CHAR-37' && m.log.calls.filter(x => x[0] === 'load').length === 2, '서버가 가득 찼다고 하면 알리고 목록을 다시 받는다');
  for(const picFail of [false, true]){
    m = mk(s, { picFail }); m.def().equippedParts.top = [{ id: 't', xf: { pic: 'data:그림' } }, { id: 't2', xf: { pic: 'https://i/old.png' } }];
    await m.press(m.closet); await m.press('＋지금 옷 등록하기');
    const cr = m.log.calls.find(x => x[0] === 'create'), pics = m.log.calls.filter(x => x[0] === 'pic').length;
    if(picFail) t(!cr && m.log.err.join() === 'E-CHAR-35', '파츠 그림을 못 올리면 옷을 보내지 않고 실패로 알린다');
    else t(cr && pics === 1 && cr[1].parts.top[0].xf.pic === 'https://i/pic.png' && cr[1].parts.top[1].xf.pic === 'https://i/old.png' && m.def().equippedParts.top[0].xf.pic === 'data:그림', '아직 안 올라간 파츠 그림만 먼저 올리고 · 초안은 그대로');
  }
  for(const code of ['CONCURRENT_UPDATE', 'OUTFIT_NOT_FOUND']){
    const loads = () => m.log.calls.filter(x => x[0] === 'load').length, stale = () => { m.st.failNext = Object.assign(new Error('x'), { code }); m.st.server.items = [B]; };
    m = mk(s, srv([A, B])); await m.press(m.closet); await m.press('⋯'); stale(); await m.press('지금 옷으로 교체');
    t(!m.log.err.length && m.log.toast.length === 1 && loads() === 2 && m.cards().length === 1, code + ' 로 교체가 막히면 오류 대신 목록을 다시 받는다');
    m = mk(s, srv([A, B])); await m.press(m.closet); await m.press('⋯'); await m.press('지우기'); stale(); await m.press('지우기');
    t(!m.log.err.length && loads() === 2 && m.cards().length === 1 && !m.box.textContent.includes('지울까요'), code + ' 로 지우기가 막혀도 목록을 다시 받는다');
  }
  m = mk(s, srv([A, B], 2)); await m.press(m.closet);
  t(!m.find('＋지금 옷 등록하기') && m.box.textContent.includes('프리미엄은 12벌까지'), '가득 차면 프리미엄 안내'); await m.press('라이선스 등록하러 가기'); t(m.log.lic === 1, '라이선스 등록으로 간다');
  m = mk(s, srv([A, B], 12)); m.st.server.items = Array.from({ length: 12 }, (_, i) => Object.assign({}, A, { id: 'x' + i })); await m.press(m.closet);
  t(!m.box.textContent.includes('프리미엄은') && m.box.textContent.includes('12 / 12'), '프리미엄이 가득 차면 안내 상자는 없다');
  /* 3 */
  m = mk(s, srv([A, B])); await m.press(m.closet); await m.press(m.cards()[0]);
  t(m.dom.key('Delete', {}) && m.box.textContent.includes('이 옷을 지울까요?') && !m.log.calls.some(x => x[0] === 'remove'), 'Delete — 고른 옷을 지울지 먼저 묻는다');
  t(m.dom.key('Escape', {}) && !m.box.textContent.includes('지울까요') && !m.dom.key('Escape', {}), 'ESC 는 물음만 접고 · 한 번 더면 창으로 넘긴다');
  t(!m.dom.key('Delete', { tagName: 'INPUT' }), '글자를 고치는 중의 Delete 는 건드리지 않는다');
  m.dom.key('Backspace', {}); m.st.failNext = new Error('x'); await m.press('지우기');
  t(m.log.err.join() === 'E-CHAR-36' && m.cards().length === 2, '못 지우면 알리고 카드가 남는다');
  await m.press('지우기'); t(m.cards().length === 1 && m.log.calls.filter(x => x[0] === 'remove')[1][1].id === 'a' && !m.dom.key('Delete', {}), '지우면 그 카드만 사라지고 고른 것도 풀린다');
  await m.press('⋯'); await m.press('이름 바꾸기'); let inp = m.box.querySelector('input'); inp.value = '  파티  '; inp.onkeydown({ key: 'Enter', stopPropagation(){} }); inp.onblur(); await tick();
  let ups = m.log.calls.filter(x => x[0] === 'update'); t(ups.length === 1 && ups[0][2].name === '파티' && m.box.textContent.includes('파티'), '이름 바꾸기 — 앞뒤 빈칸을 떼고 한 번만 보낸다');
  await m.press('⋯'); await m.press('이름 바꾸기'); inp = m.box.querySelector('input'); inp.value = '딴것'; inp.onkeydown({ key: 'Escape', stopPropagation(){} }); inp.onblur(); await tick();
  t(m.log.calls.filter(x => x[0] === 'update').length === 1, 'ESC 는 이름을 그대로 둔다');
  await m.press('⋯'); await m.press('지금 옷으로 교체'); ups = m.log.calls.filter(x => x[0] === 'update');
  t(ups.length === 2 && Object.keys(ups[1][2].parts).join() === 'hat' && !('name' in ups[1][2]), '교체 — 옷과 그림만 보낸다');
  m = mk(s, srv([A])); t(!m.dom.key('Delete', {}), '옷장이 닫혀 있으면 Delete 를 가로채지 않는다');
  return r;
}
(async () => {
  console.log('── 1~3. 화면'); (await judge(UI)).forEach(x => chk(...x));
  console.log('── 4. mutation test');
  for(const [name, a, b] of [
    ['꺼져 있어도 [내 옷장]을 보임', 'closetBtn.hidden = !enabled();', ''],
    ['되돌리기를 늘 켬', ' && !rules.countOf(rules.partsOf(undo.def))', ''],
    ['창을 닫아도 되돌리기가 남음', 'undo = null;\n    if(panel', 'if(panel'],
    ['클래스를 늘 떼서 sync 가 끝없이 돎', "if(panel.classList.contains('wd-closet')) panel", 'panel'],
    ['모르는 것을 없음으로 봄', 'if(ok === null) return { wait: true };', ''],
    ['카탈로그가 비어도 입힘', 'if(!recs.length) return { wait: true };', ''],
    ['실패를 빈 옷장으로 보임', "load = 'failed'; notifyError", "load = 'ready'; list = { items: [], max: 3, premiumMax: 12 }; notifyError"],
    ['쓸 수 없는 파츠도 저장함', 'const parts = usable(all);', 'const parts = all;'],
    ['모르는데 그대로 저장함', 'if(rules.countOf(all) && j.wait){', 'if(false){'],
    ['입은 옷만 걸러서 견줌', 'rules.same(usable(it.parts), now)', 'rules.same(it.parts, now)'],
    ['저장한 옷만 걸러서 견줌', 'const now = usable(rules.partsOf(def));', 'const now = rules.partsOf(def);'],
    ['맨몸도 입는 중으로 봄', ' if(!rules.countOf(now)) return null;', ''],
    ['그림 실패로 등록을 멈춤', "catch(e){ console.warn('[내 옷장] 그림 올리기', e); }", 'finally{}'],
    ['안 올라간 그림을 그대로 보냄', '  await putPics(parts);\n', ''],
    ['그림을 못 올려도 보냄', "if(!url) throw new Error('파츠 그림을 올리지 못했어요');", ''],
    ['겹친 고치기를 오류로 알림', 'if(isStale(e)) await refetch();\n    else if', 'if'],
    ['겹친 지우기를 오류로 알림', 'if(isStale(e)){ askId = null; await refetch(); } else', ''],
    ['묻지 않고 지움', 'list.items.some(it => it.id === selId)) ask(selId);', 'list.items.some(it => it.id === selId)) remove(list.items.find(it => it.id === selId));'],
    ['글자 칸의 Delete 도 가로챔', "t.tagName === 'INPUT' || ", ''],
    ['ESC 로 그만둔 이름을 포커스가 빠질 때 보냄', 'if(done) return; done = true;', ''],
    ['가득 차도 안내가 없음', 'list.max < list.premiumMax', 'false'],
  ]){
    const U = UI.replace(/\r\n/g, '\n'), m = U.replace(a, b); let hit = m !== U;
    if(hit){ try{ hit = (await judge(m)).some(x => !x[0]); }catch(_){ hit = true; } }
    chk(hit, name + ' → 빨강' + (m === U ? ' (바꿀 글을 못 찾음)' : ''));
  }
  console.log('\n통과 ' + pass + ' · 실패 ' + fail); process.exit(fail ? 1 : 0);
})();
