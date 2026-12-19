/* ═══ 🛠️ sim-admin-part-register.js — 파츠 · 책상 · 아이템 등록 창 모듈 (2026-10-14 신설 · 관리자 코드 admin 폴더 4번) ═══════════
   app.js «🗂️ 카탈로그 파츠 페이로드 · 파츠 삭제(관리자)» · «🛠️ 파츠 · 책상 · 아이템 등록 모달(관리자)» 를 parts/admin/admin-part-register.js 로
   옮겼다. D11-4 로 등록 · 고치기 · 삭제는 서버 카탈로그에 쓴다(catalogAdmin) — 서버 본문 칸은 sim-catalog-admin-api.js · sim-publish-fields.js 가 본다.
   ・1절: 만들 때 — 책상 · 아이템 등록 버튼 둘을 건다 · 내놓는 이름(넷) · 서버 안 부름
   ・2-B절: 📝 초안 공개 창 — 열면 초안 목록을 받아 그린다 · 고른 것만 공개 · 안 된 줄 표시 · 공개 뒤 목록 다시 받기 · 요청째 실패면 그대로 · 못 받음 · 늦은 답 버림 · 세션 끝에 닫힘
   ・2절: 파츠 삭제 — 서버 카탈로그의 파츠면 먼저 단종(못 하면 목록 그대로) · 지금 목록(다시 대입된 뒤)을 읽고 setSavedParts 로 바꿔 끼움 · 캐시 비움 · 입은 좌석에서 벗김 · 꾸미기 다시 그림
   (3절 값 붙잡기 · 상한 글자 · 4절 app.js 연결 글자 줄은 #1221 에서 걷었다 · 싣는 순서는 smoke.js 가 본다)
   ・5절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] admin-part-register.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ['admin-part-register.js', 'parts/admin/admin-part-register.js', 'app/parts/admin/admin-part-register.js'].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — admin-part-register.js'); process.exit(2); }
/* 🎨 꾸미기 창은 wardrobe.js 로 옮겼다(앱 FSD 29번) — 꾸미기의 «＋ 파츠 등록» 부르는 곳은 그 파일에 있다(adminPartReg 를 읽는 함수로 받아 adminPartReg().이름) */

const VALUES = [
  'PART_CATS', 'gachaMod', 'partSceneCache', 'savedDesks', 'savedItems', 'savedParts', 'wdGizmo', 'wdPreviewBase'];
const FNS = ['_b64', 'applyClothVisibility', 'catEquippedIds', 'equipPartOnSeat', 'findEntryById', 'generatePartThumbnail', 'getPartScene',
  'getRecHides', 'parseGlbBytes', 'partCatInfo', 'partEntryXf', 'persistSavedParts', 'refitSeatAfterParts', 'removeEntryFromCat',
  'renderCrItems', 'renderWardrobe', 'resolveCatalogGlb', 'saveSlots', 'syncWdGizmoToXf', 'toast', 'unequipPartFromSeat', 'unequipStackablePart'];
const EXPORTS = ['openPartRegister', 'openDeskRegister', 'deletePart', 'syncPartRegGachaLock'];

/* 가짜 DOM · 가짜 deps 위에서 모듈을 만든다 */
function build(src, st){
  const calls = [];
  const els = {};
  const mk = (id) => ({ id, style: {}, value: '', checked: false, disabled: false, textContent: '', innerHTML: '', children: [], _on: {}, onclick: null, onchange: null,
    classList: { _s: new Set(), add(c){ this._s.add(c); }, remove(c){ this._s.delete(c); }, contains(c){ return this._s.has(c); }, toggle(){} },
    appendChild(c){ this.children.push(c); return c; }, replaceChildren(...c){ this.children = c; }, addEventListener(t, f){ (this._on[t] = this._on[t] || []).push(f); }, focus(){}, querySelectorAll(){ return []; } });
  const document = { addEventListener(t, f){ (this._h = this._h || {})[t] = ((this._h[t]) || []).concat(f); }, dispatchEvent(e){ ((this._h || {})[e.type] || []).forEach(f => f(e)); }, getElementById: (id) => els[id] || (els[id] = mk(id)), createElement: () => mk(''), querySelectorAll: () => [] };
  const fb = {};
  const win = { firebaseAPI: fb };
  const catalogAdmin = { archive: async (kind, id) => { calls.push(['archive', kind, id]); if(st.archiveFail) throw Object.assign(new Error('x'), { code: 'CONCURRENT_UPDATE' }); },
    savePart: async (id, f, o) => { calls.push(['savePart', id, !!(o && o.create)]); },
    notifyLocalOnly: () => { calls.push(['notifyLocalOnly']); },
    reportFail: async (e, site) => { calls.push(['reportFail', site]); return 'refetch'; },
    listDrafts: async () => { calls.push(['listDrafts']); const d = st.draftQ && st.draftQ.length ? st.draftQ.shift() : st.drafts; const v = await d; if(v instanceof Error) throw v; return v; },
    publishOrReport: async (items) => { calls.push(['publishOrReport', items.map(r => r.id).join()]); return st.pubResult; } };
  const fn = (name) => (...a) => { calls.push([name, ...a]); return name === 'catEquippedIds' ? (st.equipped[a[1]] || []) : undefined; };
  const deps = { catalogAdmin, setSavedParts: (v) => { calls.push(['setSavedParts', v.map(p => p.id).join()]); st.parts = v; }, seats: st.seats,
    setAdminPartActions: (a) => { calls.push(['setAdminPartActions', Object.keys(a).sort().join()]); } };
  FNS.forEach(n => { deps[n] = fn(n); });
  VALUES.forEach(n => { deps[n] = () => st[n] !== undefined ? st[n] : (n === 'savedParts' ? st.parts : n === 'partSceneCache' ? st.cache : null); });
  const api = new Function('window', 'document', 'firebaseAPI', 'confirm', 'module', 'var TwNav = { ADMIN_EXIT_EVENT: "tw-admin-exit" };\n' + src + '\nreturn window.TwAdminPartRegister;')(win, document, fb, () => true, undefined);
  const out = api.createAdminPartRegister(deps);
  return { out, calls, els, st, doc: document };
}

const document_exit = (B) => B.doc.dispatchEvent({ type: 'tw-admin-exit' });
async function judgeAll(src){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  /* 1. 만들 때 */
  const st = { parts: [{ id: 'p1' }, { id: 'p2' }], cache: new Map([['p1', 1], ['p2', 2]]), seats: [], equipped: {} };
  let B = null;
  try{ B = build(src, st); }catch(e){ t(false, '모듈을 만들 수 없다 — ' + e.message); }
  if(B){
    t(typeof B.els.deskRegBtn.onclick === 'function' && typeof B.els.itemRegBtn.onclick === 'function', '만들 때 책상 · 아이템 등록 버튼 둘을 건다');
    t(EXPORTS.every(n => typeof B.out[n] === 'function') && Object.keys(B.out).length === 4,
      '내놓는 이름 — 넷(등록 창 · 책상 창 · 삭제 · 가챠 잠금)');
    t(B.calls.filter(c => c[0] !== 'setAdminPartActions').length === 0, '만들 때는 서버 · app.js 함수를 안 부른다(꾸미기에 거는 것만)');
    /* 서버에 없는(이 PC 에만 있는) 파츠를 고치려 하면 서버를 부르지 않고 번호로 알린다 */
    st.parts = [{ id: 'loc1', name: '로컬', cat: 'hat' }, { id: 'srv1', name: '서버', cat: 'hat', fromCatalog: true }]; const nLoc = B.calls.length;
    st.PART_CATS = []; B.els.partRegFile = Object.assign(B.els.partRegFile || {}, { files: [] }); B.out.openPartRegister('hat', st.parts[0]);
    await B.els.partRegGo.onclick();
    t(B.calls.slice(nLoc).map(c => c[0]).filter(n => /^(notifyLocalOnly|savePart|reportFail)$/.test(n)).join() === 'notifyLocalOnly' && !B.els.partRegGo.disabled, '★ 서버 카탈로그에 없는 파츠 고치기 — 서버를 안 부르고 번호로 알린다(고치는 척하지 않는다)');
    /* 2-B. 📝 초안 공개 창 */
    const tick = () => new Promise(r => setImmediate(r));
    const rowsText = () => B.els.cdList.children.map(c => (c.children[1] && c.children[1].textContent) || c.textContent);
    const n = (name) => B.calls.filter(c => c[0] === name).length;
    st.drafts = [{ kind: 'part', id: 'p9', name: '모자', icon: '🎩', version: 1 }, { kind: 'desk', id: 'd9', name: '책상', icon: '', version: 0 }];
    t(typeof B.els.lcCatalogDraft.onclick === 'function' && typeof B.els.cdPublish.onclick === 'function' && typeof B.els.cdReload.onclick === 'function', '만들 때 런처 [📝 초안 공개] · [선택한 것 공개] · [새로 고침] 을 건다');
    B.els.lcCatalogDraft.onclick(); await tick();
    t(B.els.catalogDraftOverlay.classList.contains('on') && B.els.catalogDraftOverlay.style.display === 'flex' && n('listDrafts') === 1
      && rowsText().join('|') === '파츠 · 🎩 모자|책상 · 책상' && !B.els.cdPublish.disabled, '★ 열면 서버에서 초안 목록을 받아 줄마다 그린다(종류 · 아이콘 · 이름) · 공개 단추를 켠다');
    await B.els.cdPublish.onclick();
    t(n('publishOrReport') === 0 && B.calls.some(c => c[0] === 'toast' && c[1] === '공개할 것을 골라 주세요'), '  아무것도 안 고르고 누르면 서버를 부르지 않고 «골라 주세요»');
    const box0 = B.els.cdList.children[0].children[0]; box0.checked = true; box0.onchange();
    const boxD = B.els.cdList.children[1].children[0]; boxD.checked = true; boxD.onchange(); boxD.checked = false; boxD.onchange(); boxD.checked = true; boxD.onchange();
    st.pubResult = [{ kind: 'desk', id: 'd9', ok: false, code: 'X' }];
    st.drafts = [{ kind: 'desk', id: 'd9', name: '책상', icon: '', version: 0 }];
    await B.els.cdPublish.onclick(); await tick();
    t(B.calls.some(c => c[0] === 'publishOrReport' && c[1] === 'p9,d9'), '★ 고른 줄을 공개한다(catalogAdmin.publishOrReport — 실패 알림은 그쪽이 번호로 · 골랐다 푼 것은 다시 고르기 전엔 빠진다)');
    t(n('listDrafts') === 2 && rowsText().join('|') === '책상 · 책상 · 공개 못 했어요' && B.calls.some(c => c[0] === 'toast' && c[1] === '1개를 공개했어요'), '★ 공개 뒤 목록을 다시 받고, 안 된 줄은 «공개 못 했어요» 를 남긴다 · 된 수를 알린다');
    const box1 = B.els.cdList.children[0].children[0]; box1.checked = true; box1.onchange(); st.pubResult = null; const l0 = n('listDrafts');
    await B.els.cdPublish.onclick(); await tick();
    t(n('listDrafts') === l0 && !B.els.cdPublish.disabled && B.els.cdList.children[0].children[0].checked === true, '  요청째 실패(null — 번호는 publishOrReport 가 알림)면 목록 · 고른 것을 그대로 둔다');
    st.drafts = Object.assign(new Error('x'), { code: 'NETWORK' }); B.els.cdReload.onclick(); await tick();
    t(B.els.cdPublish.disabled && rowsText().join() === '못 불러왔어요. [새로 고침]을 눌러 다시 받아 주세요' && B.calls.some(c => c[0] === 'reportFail' && c[1] === 'draftList'), '★ 못 받으면 «못 불러왔어요» · 공개 단추를 끄고 · 번호로 알린다(draftList — 빈 목록으로 보이지 않는다)');
    let rel1; st.draftQ = [new Promise(r => { rel1 = r; }), [{ kind: 'deskProp', id: 'i2', name: '새것', icon: '', version: 1 }]];
    B.els.cdReload.onclick(); B.els.cdReload.onclick(); await tick(); rel1([{ kind: 'part', id: 'old', name: '옛것', icon: '', version: 1 }]); await tick();
    t(rowsText().join() === '아이템 · 새것', '  [새로 고침]을 두 번 누르면 늦게 온 앞 답은 버린다');
    document_exit(B);
    t(!B.els.catalogDraftOverlay.classList.contains('on') && B.els.catalogDraftOverlay.style.display === 'none', '세션이 끝나면(tw-admin-exit) 초안 창도 닫힌다');
    /* 2. 파츠 삭제 — app.js 가 목록을 다시 대입한 뒤 */
    const seat = { charDef: { equippedParts: { hat: 'p9' } }, stackedPartObjs: {} };
    st.parts = [{ id: 'p8' }, { id: 'p9', fromCatalog: true }]; st.cache = new Map([['p9', 1]]); st.seats.push(seat); st.equipped = { hat: ['p9'] };
    await B.out.deletePart('p9');
    const names = B.calls.map(c => c[0]);
    t(B.calls.some(c => c[0] === 'setAdminPartActions' && c[1] === 'deletePart,openPartRegister'), '만들 때 꾸미기 창에 등록 · 삭제를 건다(setAdminPartActions — 꾸미기는 관리자 모듈을 부르지 않는다)');
    t(B.calls.some(c => c[0] === 'setSavedParts' && c[1] === 'p8'), '파츠 삭제 — 다시 대입된 뒤의 목록을 읽고 setSavedParts 로 바꿔 끼운다');
    t(!st.cache.has('p9') && names.includes('persistSavedParts'), '파츠 삭제 — 파싱 캐시를 비우고 저장한다');
    t(names.includes('removeEntryFromCat') && names.includes('applyClothVisibility'), '파츠 삭제 — 입은 좌석에서 벗긴다');
    t(B.calls.some(c => c[0] === 'archive' && c[1] === 'part' && c[2] === 'p9') && names.indexOf('archive') < names.indexOf('setSavedParts') && names[names.length - 1] === 'renderWardrobe', '★ 파츠 삭제 — 서버 카탈로그의 파츠는 먼저 단종하고(서버가 받은 뒤에야 목록을 바꾼다) 꾸미기를 다시 그린다');
    /* 서버가 거절하면 이 PC 목록도 그대로 */
    st.parts = [{ id: 'q1', fromCatalog: true }]; st.archiveFail = true; const nF = B.calls.length;
    await B.out.deletePart('q1');
    const after = B.calls.slice(nF).map(c => c[0]);
    t(after.join() === 'archive,reportFail' && st.parts.length === 1, '★ 서버가 단종을 거절하면 번호로 알리고 이 PC 목록도 그대로 둔다(서버와 어긋나지 않게)');
    st.archiveFail = false; st.parts = [{ id: 'l1' }]; const nL = B.calls.length;
    await B.out.deletePart('l1');
    t(!B.calls.slice(nL).some(c => c[0] === 'archive') && st.parts.length === 0, '  서버 카탈로그에 없던(로컬 전용) 파츠는 서버를 부르지 않고 이 PC 에서만 지운다');
    const n0 = B.calls.length; B.out.deletePart('없는id');
    t(B.calls.length === n0, '없는 파츠는 아무것도 안 한다');
  }
  return r;
}

(async () => {
  const rows = await judgeAll(MOD);
  const heads = { 0: '── 1 · 2. 만들 때 · 파츠 삭제' };
  rows.forEach(([ok, msg], i) => { if(heads[i]) say(heads[i]); chk(ok, msg); });

  say('── 5. mutation test — 하나라도 못 잡으면 빨강');
  const breaks = [
    ['목록을 값으로 붙잡음', { mod: s => s.replace('const rec=savedParts().find(p=>p.id===id); if(!rec)return;', 'const rec=savedParts.find(p=>p.id===id); if(!rec)return;') }],
    ['삭제가 목록을 안 바꿔 끼움', { mod: s => s.replace('  setSavedParts(savedParts().filter(p=>p.id!==id));\n', '') }],
    ['캐시를 안 비움', { mod: s => s.replace('  partSceneCache().delete(id);\n  // 모든 좌석에서', '  // 모든 좌석에서') }],
    ['카탈로그에서 안 내림', { mod: s => s.replace("try{ await catalogAdmin.archive('part', id); }", 'try{ }') }],
    ['서버에 없는 파츠도 서버로 보냄', { mod: s => s.replace('if(editing && _oldRec && !_oldRec.fromCatalog){ catalogAdmin.notifyLocalOnly(); return; }', '') }],
    ['서버가 거절해도 목록을 지움', { mod: s => s.replace("catch(e){ await catalogAdmin.reportFail(e, 'item'); return; }", 'catch(e){ }') }],
    ['초안 창 버튼 안 걺', { mod: s => s.replace("document.getElementById('lcCatalogDraft').onclick=openDraftPublish;", '') }],
    ['고른 것 말고 전부 공개', { mod: s => s.replace('const items=_drafts.filter(r=>_draftPick.has(_draftKey(r)));', 'const items=_drafts.slice();') }],
    ['공개 뒤 목록 안 다시 받음', { mod: s => s.replace('  await loadDrafts();\n}\nfunction openDraftPublish', '}\nfunction openDraftPublish') }],
    ['안 된 줄 표시 안 함', { mod: s => s.replace("(_draftBad.has(_draftKey(r)) ? ' · 공개 못 했어요' : '')", "''") }],
    ['늦은 답을 버리지 않음', { mod: s => s.replace('  if(g!==_draftGen) return;\n  _drafts=rows;', '  _drafts=rows;') }],
    ['못 받음을 빈 목록으로', { mod: s => s.replace("_drafts=[]; _draftState='failed';", "_drafts=[]; _draftState='ready';") }],
    ['세션 끝에 초안 창 안 닫음', { mod: s => s.replace('  document.addEventListener(TwNav.ADMIN_EXIT_EVENT, closeDraftPublish);', '') }],
    ['책상 등록 버튼 안 걺', { mod: s => s.replace("document.getElementById('deskRegBtn').onclick=", "document.getElementById('deskRegBtnX').onclick=") }],
  ];
  for(const [name, f] of breaks){
    const s2 = f.mod(MOD);
    const changed = s2 !== MOD;
    let rows2; try{ rows2 = await judgeAll(s2); }catch(_){ rows2 = [[false, '던짐']]; }
    chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
  }
  say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
