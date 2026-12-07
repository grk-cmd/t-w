/* ═══ 🐾 sim-wd-ear.js — 꾸미기 › 머리 › 귀 탭 (wd-ear.js · app.js 배선) (2026-10-08 신설) ═══════════════
   시안 2 확정본 + 2026-10-08 결정(동물 생성기처럼 왼쪽 · 오른쪽 상자를 늘 따로): 조정할 귀 줄(◀ ▶ ⇆ ↺) · 기즈모 · 크기 －/＋ · 미리보기에서 귀 누르기 ·
   초안 → 저장 · 동물은 탭 숨김 · 바탕색 없음(색은 그리기로만 — 2026-10-08 결정).
   ・1절: wd-ear.js 를 가짜 DOM · 실제 three · 실제 human-ear.js 로 돌린다
   ・2절: 저장(commit) · 초안 복사(copyIntoDraft)
   ・1절 끝: ✎ 그리기 대상 · 그림 저장 · 종류를 바꾸면 그림 버림
   (3절 · 3-b~3-d app.js 배선 · 4절 html · smoke 글자 찾기는 #1221 에서 걷었다 · 3-e 는 slotToObj · 캐릭터 코어를 돌린다)
   ・3-f절: 귀 탭은 꾸미기 창이 떠 있고 파츠를 안 골랐을 때만 — 창을 닫은 뒤 다른 곳의 조절이 귀로 가던 것 · mutation test
   [실행] wd-ear.js · human-ear.js · app.js · base-glb.js · ears-glb.js · desk-companion-prototype.html · smoke.js 가 있는 폴더에서.
     three 는 vendor/three/three.min.js 를 쓴다. */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const need = ['wd-ear.js', 'human-ear.js', 'app.js', 'base-glb.js', 'ears-glb.js', 'desk-companion-prototype.html', 'smoke.js'];
const SRC = {};
for(const f of need){ SRC[f] = read(f); if(SRC[f] == null){ say('  ? 원본 못 찾음 — ' + f); process.exit(2); } }
const threePath = ['vendor/three/three.min.js', 'three.min.js'].find(p => fs.existsSync(p));
if(!threePath){ say('  ? 원본 못 찾음 — three.min.js'); process.exit(2); }
const THREE = require(require('path').resolve(threePath));
const win = {};
['base-glb.js', 'ears-glb.js', 'human-ear.js', 'wd-ear.js'].forEach(f => new Function('window', 'module', SRC[f])(win, undefined));
const H = win.HumanEar, W = win.WdEar;
const near = (a, b, e) => Math.abs(a - b) < (e || 1e-6);

/* ── 가짜 DOM — wd-ear.js 가 쓰는 만큼만 ── */
function mkEl(tag){
  const e = { tagName:tag.toUpperCase(), children:[], style:{}, className:'', textContent:'', title:'', type:'', checked:false, disabled:false,
    appendChild(c){ this.children.push(c); return c; },
    get innerHTML(){ return ''; }, set innerHTML(v){ this.children = []; this._html = v; },
    get innerText(){ return all(this).map(x => x.textContent).filter(Boolean).join(' '); } };
  return e;
}
const all = (e) => [e].concat(...e.children.map(all));
const ELS = { wdGizmoBar:mkEl('div'), wdEarAdjRow:mkEl('div') };
ELS.wdGizmoBar.style.display = 'none'; ELS.wdEarAdjRow.style.display = 'none';
const doc = { createElement:mkEl, createTextNode:(t) => ({ textContent:t, children:[] }), getElementById:(id) => ELS[id] || null };
const rowBtns = () => ELS.wdEarAdjRow.children.filter(e => e.tagName === 'BUTTON');

/* 사람 기본 뼈대(본만) — sim-human-ear.js 와 같은 방식 */
function glbTree(b64){
  const buf = Buffer.from(b64, 'base64'), len = buf.readUInt32LE(12);
  const j = JSON.parse(buf.toString('utf8', 20, 20 + len));
  const joints = new Set((j.skins || []).flatMap(s => s.joints));
  const objs = j.nodes.map((n, i) => { const o = joints.has(i) ? new THREE.Bone() : new THREE.Object3D(); o.name = n.name || '';
    if(n.translation) o.position.fromArray(n.translation); if(n.rotation) o.quaternion.fromArray(n.rotation); if(n.scale) o.scale.fromArray(n.scale); return o; });
  j.nodes.forEach((n, i) => (n.children || []).forEach(c => objs[i].add(objs[c])));
  const root = new THREE.Group(); objs.filter(o => !o.parent).forEach(o => root.add(o)); root.updateMatrixWorld(true); return root;
}
const fakeEar = (key) => { const s = key.slice(-1), g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.3), new THREE.MeshBasicMaterial({ side:THREE.DoubleSide }));
  m.position.set(H.ANIMAL_EAR_BONE[s][0], H.ANIMAL_EAR_BONE[s][1] + 0.45, H.ANIMAL_EAR_BONE[s][2]); g.add(m); return g; };
const HE = H.createHumanEar({ THREE, earTypes:() => win.ANIMAL_EAR_TYPES, parseEar:(k, cb) => cb(win.ANIMAL_EARS[k] ? fakeEar(k) : null) });

let decorations = [], drawing = false, synced = 0;
let tab = W.WD_EAR_TAB, draft = { skin:0, top:'#fff' }, root = glbTree(win.BASE_GLB_B64), rerenders = 0, toasts = [];
HE.ensureHolder(root);
const gizmo = { object:null, attach(o){ this.object = o; }, detach(){ this.object = null; } };
const WE = W.createWdEar({ humanEar:HE, HumanEar:H, doc, getTab:() => tab, isPanelOpen:() => true, hasPartSel:() => false, getDraft:() => draft, getPreviewRoot:() => root,
  getGizmo:() => gizmo, setGizmoMode:() => {}, earTypes:() => win.ANIMAL_EAR_TYPES, material:() => new THREE.MeshBasicMaterial(),
  toast:(m) => toasts.push(m), rerender:() => { rerenders++; },
  decorate:(w) => { decorations.push(w.userData.humanEar); }, isDrawing:() => drawing, onSynced:() => { synced++; } });

say('── 1. 귀 탭 (가짜 DOM · 실제 three)');
chk(WE.available({}) && !WE.available({ animal:true }) && !WE.available(null), '동물 캐릭터에는 탭이 없다');
let wrap = mkEl('div'); WE.render(wrap);
const nTypes = win.ANIMAL_EAR_TYPES.length;
/* 동물 생성기 «2 귀» 와 같은 화면 — 왼쪽 · 오른쪽 상자(cr-groupbox) 안에 버튼(skin-sw) */
const boxes = (w) => all(w).filter(e => /\bwd-ear-box\b/.test(e.className));
const swOf = (box) => all(box).filter(e => e.tagName === 'BUTTON' && /\bskin-sw\b/.test(e.className));
const press = (w, side, text) => swOf(boxes(w)[side === 'L' ? 0 : 1]).find(b => b.textContent === text).onclick();
const reRender = () => { wrap = mkEl('div'); WE.render(wrap); };
const bx = boxes(wrap);
chk(bx.length === 2 && /\bcr-groupbox\b/.test(bx[0].className), '왼쪽 · 오른쪽 상자 둘(동물 생성기와 같은 cr-groupbox)');
chk(all(bx[0]).some(e => /cr-groupbox-label/.test(e.className) && e.textContent === '왼쪽 귀') && all(bx[1]).some(e => /cr-groupbox-label/.test(e.className) && e.textContent === '오른쪽 귀'), '상자 이름 — 왼쪽 귀 · 오른쪽 귀');
chk(bx.every(x => swOf(x).length === nTypes + 1), `상자마다 버튼: 없음 + 귀 ${nTypes}종`);
chk(bx.every(x => swOf(x)[0].textContent === '없음' && /\bon\b/.test(swOf(x)[0].className)), '첫 버튼은 «없음» · 귀가 없으면 켜져 있다');
chk(swOf(bx[0]).slice(1).map(b => b.textContent).join() === win.ANIMAL_EAR_TYPES.map(t => t.label).join(), '버튼 이름 = ANIMAL_EAR_TYPES 의 이름(동물 생성기와 같은 목록 · 순서)');
chk(!all(wrap).some(e => e.type === 'checkbox'), '«좌우 같이» 체크칸 없음 — 늘 따로 고른다(2026-10-08 결정)');
chk(!/바탕색|머리카락/.test(all(wrap).map(e => e.textContent).join(' ')), '귀 바탕색 줄 없음 — 색은 그리기로만(2026-10-08 결정)');
press(wrap, 'L', '고양이');
chk(draft.earL === 'cat' && !('earR' in draft) && WE.side() === 'L', '왼쪽만 고양이 — 오른쪽은 그대로 · 조정 대상은 왼쪽');
reRender(); press(wrap, 'R', '고양이');
chk(draft.earL === 'cat' && draft.earR === 'cat' && WE.side() === 'R', '오른쪽도 고양이 — 조정 대상이 오른쪽으로');
chk(!!HE.findWrap(root, 'L') && !!HE.findWrap(root, 'R') && rerenders > 0, '미리보기에 양쪽 귀가 붙고 화면을 다시 그린다');
reRender();
chk(/\bon\b/.test(swOf(boxes(wrap)[0]).find(b => b.textContent === '고양이').className) && !/\bon\b/.test(swOf(boxes(wrap)[0])[0].className), '고른 버튼에 체크 표시(on) · «없음» 은 꺼진다');
chk(!('earColor' in draft) && !('earColorFollow' in draft), '초안에 바탕색 필드를 안 만든다');

WE.setSide('L'); WE.syncGizmo();
chk(ELS.wdGizmoBar.style.display === 'flex' && ELS.wdEarAdjRow.style.display === 'flex', '귀가 있으면 기즈모 바 · 조정할 귀 줄이 보인다');
chk(rowBtns().map(b => b.textContent).join('|') === '◀ 왼쪽|오른쪽 ▶|⇆|↺', '조정할 귀 줄 — ◀ 왼쪽 · 오른쪽 ▶ · ⇆ · ↺');
chk(gizmo.object === HE.findWrap(root, 'L'), '핸들은 조정할 쪽 귀에');
chk(decorations.join() === 'L,R', '미리보기에 붙은 귀마다 그림을 입힌다(decorate)');
chk(synced > 0, '귀가 붙은 뒤 연필 버튼을 다시 맞춘다(onSynced)');
drawing = true; WE.syncGizmo();
chk(gizmo.object === null && ELS.wdEarAdjRow.style.display === 'flex', '그리는 동안은 핸들을 안 붙인다(좌클릭은 붓) · 줄은 남는다');
drawing = false; WE.syncGizmo();

// 좌우 다르게
press(wrap, 'R', '곰');
chk(draft.earL === 'cat' && draft.earR === 'bear', '오른쪽만 곰으로');
chk(WE.side() === 'R', '방금 바꾼 쪽이 조정 대상이 된다');
reRender(); press(wrap, 'L', '없음');
chk(!('earL' in draft) && draft.earR === 'bear', '왼쪽 «없음» → earL 필드가 사라진다');
WE.syncGizmo();
chk(rowBtns()[0].disabled === true && rowBtns()[2].disabled === true, '귀가 없는 쪽 버튼 · ⇆ 는 잠긴다');
WE.setSide('L');
chk(WE.side() === 'R', '귀가 없는 쪽으로는 안 바뀐다');
WE.mirror();
chk(/반대쪽에 귀가 없어요/.test(toasts.join()), '반대쪽이 비었으면 ⇆ 는 안내만');

// 조정 · 대칭 · 초기화 · 크기
reRender(); press(wrap, 'L', '고양이');
WE.setSide('R'); WE.syncGizmo();
const wR = HE.findWrap(root, 'R');
wR.position.x += 0.2; wR.rotation.z += 0.3; wR.rotation.y -= 0.1; WE.onGizmoChange();
chk(near(draft.earAdj.R.px, 0.2) && near(draft.earAdj.R.rot, 0.3) && near(draft.earAdj.R.ry, -0.1), '기즈모로 움직이면 초안 조정값에 적힌다');
WE.mirror();
const mL = draft.earAdj.L;
chk(near(mL.px, -0.2) && near(mL.rot, -0.3) && near(mL.ry, 0.1), '⇆ — 반대쪽에 x 위치 · Y·Z 회전 부호를 뒤집어 복사');
chk(near(HE.findWrap(root, 'L').position.x, HE.findWrap(root, 'L').userData.pivot.x - 0.2), '⇆ — 미리보기 귀에도 바로 반영');
draft.earAdj.R = Object.assign(H.newAdj(), { scx:1, scy:2, scz:1, sc:1 });
for(let i = 0; i < 100; i++) WE.scaleStep(1, true);
const aR = draft.earAdj.R;
chk(near(aR.sc, 2.5) && near(aR.scy / aR.scx, 2), '크기 ＋ — 2.5 에서 멈추고 축별 비율은 유지');
for(let i = 0; i < 200; i++) WE.scaleStep(-1, true);
chk(near(draft.earAdj.R.sc, 0.3), '크기 － — 0.3 에서 멈춘다');
WE.reset();
chk(JSON.stringify(draft.earAdj.R) === JSON.stringify(H.newAdj()) && near(draft.earAdj.L.px, -0.2), '↺ — 그 귀만 처음으로');

// 미리보기에서 귀 누르기
root.updateMatrixWorld(true);
const target = HE.findWrap(root, 'L').children[0].children[0].getWorldPosition(new THREE.Vector3());
const rc = new THREE.Raycaster(new THREE.Vector3(target.x, target.y, 10), new THREE.Vector3(0, 0, -1));
chk(WE.pickAt(rc) === true && WE.side() === 'L' && gizmo.object === HE.findWrap(root, 'L'), '미리보기에서 왼쪽 귀를 누르면 왼쪽이 조정 대상');
const miss = new THREE.Raycaster(new THREE.Vector3(50, 50, 10), new THREE.Vector3(0, 0, -1));
chk(WE.pickAt(miss) === false && WE.side() === 'L', '빈 곳을 누르면 그대로');

// 탭을 떠나면
tab = 'hat';
chk(WE.isActive() === false, '다른 탭이면 isActive 거짓');
chk(WE.hideRow() === true && ELS.wdEarAdjRow.style.display === 'none' && WE.hideRow() === false, 'hideRow — 보이던 줄이면 true(구도 되돌리기 신호) · 두 번째는 false');
tab = W.WD_EAR_TAB;
draft = { earL:'cat' }; root = glbTree(win.BASE_GLB_B64); HE.ensureHolder(root);
draft.earL = null; delete draft.earL;
WE.syncGizmo();
chk(ELS.wdGizmoBar.style.display === 'none' && ELS.wdEarAdjRow.style.display === 'none' && gizmo.object === null, '귀가 하나도 없으면 바 · 줄 · 핸들 모두 숨김');

// 🖍️ 그리기 대상 · 그림 저장
tab = W.WD_EAR_TAB; draft = { earL:'cat', earR:'cat' }; root = glbTree(win.BASE_GLB_B64); HE.ensureHolder(root);
HE.attachFromDef(root, draft, {});
let pt = WE.picTarget();
chk(pt && pt.ear && pt.targets.map(t => t.side).join() === 'L,R' && pt.symOk === true, '그리기 대상 — 좌·우 귀 둘 · 같은 종류면 대칭 가능');
chk(pt.targets.every(t => t.wrapper === HE.findWrap(root, t.side)), '대상은 지금 미리보기에 붙은 귀');
draft.earR = 'bear'; HE.attachFromDef(root, draft, {});
chk(WE.picTarget().symOk === false, '좌우 종류가 다르면 대칭 잠금(정점 짝이 안 맞는다)');
delete draft.earR; HE.attachFromDef(root, draft, {});
chk(WE.picTarget().targets.length === 1 && WE.picTarget().symOk === false, '한쪽만 있으면 대상 하나 · 대칭 없음');
tab = 'hat'; chk(WE.picTarget() === null, '귀 탭이 아니면 대상 없음(파츠 그리기로 간다)'); tab = W.WD_EAR_TAB;
WE.setPic('L', 'https://x/pic_a.png'); chk(draft.earPicL === 'https://x/pic_a.png', '그림 저장 — 초안 earPicL');
WE.setPic('L', null); chk(!('earPicL' in draft), '다 지우고 완료하면 필드가 사라진다');
draft = { earL:'cat', earR:'cat', earPicL:'u1', earPicR:'u2' }; root = glbTree(win.BASE_GLB_B64); HE.ensureHolder(root);
reRender(); press(wrap, 'L', '곰');
chk(!('earPicL' in draft) && draft.earPicR === 'u2', '귀 종류를 바꾸면 그 쪽 그림만 버린다(UV 배치가 달라서)');
draft.earPicL = 'u3'; reRender(); press(wrap, 'L', '곰');
chk(draft.earPicL === 'u3', '같은 종류를 다시 고르면 그림은 그대로');

say('── 2. 저장 · 초안 복사');
const src = { earL:'cat', earR:'rabbit', earAdj:{ L:{ px:0.1 }, R:{ py:0.2 } } };
const dr = Object.assign({}, src); WE.copyIntoDraft(dr, src);
dr.earAdj.L.px = 9;
chk(src.earAdj.L.px === 0.1, '초안 조정값은 깊은 복사 — 저장 전에는 캐릭터에 안 샌다');
const def1 = {};
chk(WE.commit(def1, dr) === true && def1.earL === 'cat' && def1.earR === 'rabbit' && def1.earAdj.L.px === 9, '저장 — 귀 종류 · 조정값이 def 로 · 바뀌었으면 true');
chk(WE.commit(def1, dr) === false, '같은 값이면 false(좌석 귀를 다시 안 붙인다)');
const dr2 = { earR:'rabbit', earAdj:{ L:{ px:3 }, R:{ py:0.2 } } };
WE.commit(def1, dr2);
chk(!('earL' in def1) && def1.earR === 'rabbit' && !('L' in def1.earAdj), '없는 쪽은 종류도 조정값도 안 남긴다');
WE.commit(def1, {});
chk(!('earL' in def1) && !('earR' in def1) && !('earAdj' in def1), '귀를 다 빼면 필드가 전부 사라진다(옛 def 와 같은 모양)');
WE.commit(def1, { earL:'evil', earR:'cat' });
chk(!('earL' in def1) && def1.earR === 'cat', '모르는 귀 종류는 저장하지 않는다');
const def2 = {};
chk(WE.commit(def2, { earL:'cat', earR:'cat', earPicL:'https://x/L.png', earPicR:'https://x/R.png' }) === true && def2.earPicL === 'https://x/L.png' && def2.earPicR === 'https://x/R.png', '저장 — 귀 그림도 def 로');
chk(WE.commit(def2, { earL:'cat', earR:'cat', earPicL:'https://x/L2.png', earPicR:'https://x/R.png' }) === true, '그림만 바뀌어도 true(좌석 귀를 다시 칠한다)');
WE.commit(def2, { earR:'cat', earPicL:'https://x/L2.png', earPicR:'https://x/R.png' });
chk(!('earPicL' in def2) && def2.earPicR === 'https://x/R.png', '귀가 없는 쪽 그림은 안 남긴다');
const dr3 = {}; WE.copyIntoDraft(dr3, {});
chk(!('earAdj' in dr3), '조정값이 없는 def 의 초안에는 earAdj 를 안 만든다');

const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const APP = _joinRenderer(SRC['app.js']);
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"])\/\/[^\n]*/g, '$1 ');
const A = strip(APP);
const grab = (src, name) => { const i = src.indexOf('function ' + name + '('); if(i < 0) return ''; let k = src.indexOf('{', i), d = 0;
  for(; k < src.length; k++){ if(src[k] === '{') d++; else if(src[k] === '}' && --d === 0) return src.slice(i, k + 1); } return ''; };
say('── 3-e. 저장 · 불러오기 — 껐다 켜도 귀가 남는다 (제보: 귀를 고르고 재부팅하면 초기화)');
{
  /* slotToObj 를 떼어 실제로 돌린다 — 귀 다섯 칸이 실리는지, 귀가 없는 칸은 예전과 한 글자도 같은지(옛 칸 ts 가 일제히 오르면 안 된다) */
  const grabFn = (name) => { const i = APP.indexOf('function ' + name + '('); if(i < 0) return null; const j = APP.indexOf('\n}', i); const k = APP.indexOf(':null;}', i); const end = (k > 0 && (j < 0 || k < j)) ? k + 7 : j + 2; return APP.slice(i, end); };
  const s2o = grabFn('slotToObj'), img = grabFn('_slotImgToDataUrl');
  let F = null;
  try{ F = new Function(img + '\n' + s2o + '\nreturn slotToObj;')(); }catch(e){ chk(false, 'slotToObj 를 떼어 오지 못함 — ' + e.message); }
  if(F){
    const base = { skin: 1, top: 2, bot: 3, face: 'data:image/png;base64,AA', blink: 'data:image/png;base64,BB' };
    const noEar = F(base);
    chk(!['earL', 'earR', 'earAdj', 'earPicL', 'earPicR'].some(k => k in noEar), '★ 귀가 없는 칸은 귀 칸을 아예 안 싣는다(옛 저장본과 같은 글자 — 첫 저장이 «달라짐» 이 되지 않는다)');
    const withEar = F(Object.assign({}, base, { earL: 'cat', earR: 'fox', earAdj: { L: { s: 1.2 }, R: { s: 1 } }, earPicL: 'https://fb/l.png', earPicR: 'data:image/png;base64,EE' }));
    chk(withEar.earL === 'cat' && withEar.earR === 'fox' && withEar.earAdj.L.s === 1.2 && withEar.earPicL === 'https://fb/l.png' && withEar.earPicR === 'data:image/png;base64,EE',
      '★ slotToObj 가 귀 종류 · 조정값 · 그림(올리기 전 dataURL 포함)을 싣는다 — 로컬 저장은 그림이 사라지지 않게');
  }
  /* 서버로 올릴 때 dataURL 귀 그림을 빼는 것은 character/slot-codec.js 로 옮겼다 — sim-slot-codec 1절이 실제로 돌려 본다. */
  /* 캐릭터 코드(DCC1)의 칸 싣기 · 되살리기는 캐릭터 코어로 옮겼다(#433) — 빌드 사본을 돌려 본다. 내보내기 쪽 귀 칸은 코어 시험(clone-code.test.ts)이 본다. */
  const CORE = ['vendor/char-core/char-core.iife.js', 'app/vendor/char-core/char-core.iife.js'].map(read).find(Boolean);
  let earBack = false;
  if(CORE){
    const g = {}; new Function('self', CORE + '\n;self.C = TwCharCore;')(g);
    const ears = { earL: 'cat', earR: 'fox', earAdj: { L: { s: 1.2 } }, earPicL: 'https://fb/l.png', earPicR: 'https://fb/r.png' };
    const human = g.C.defFromPayload(Object.assign({ t: 'creator', skin: 1, face: 'F', blink: 'B' }, ears));
    const animal = g.C.defFromPayload(Object.assign({ t: 'creator', face: 'F', blink: 'B', animal: true }, ears));
    earBack = Object.keys(ears).every(k => JSON.stringify(human[k]) === JSON.stringify(ears[k])) && !Object.keys(ears).some(k => k in animal);
  }
  chk(earBack, '  캐릭터 코드 가져오기에도 귀(동물이면 사람 귀 칸은 안 되살린다 — 코어 빌드 사본으로 돌려 봄)');
}

say('── 3-f. 귀 탭은 꾸미기 창이 떠 있을 때만 (제보: 귀를 조절한 뒤 다른 파츠가 귀에 잡힘)');
{
  /* 실제 wd-ear.js 를 새로 만들어 돌린다 — 창 열림 · 파츠 선택을 바꿔 가며 기즈모 · 크기 · 그리기 대상이 어디로 가는지 */
  function run(src){
    const w2 = {};
    ['base-glb.js', 'ears-glb.js', 'human-ear.js'].forEach(f => new Function('window', 'module', SRC[f])(w2, undefined));
    new Function('window', 'module', src)(w2, undefined);
    const st = { open:true, sel:false };
    const r2 = glbTree(w2.BASE_GLB_B64);
    const he2 = w2.HumanEar.createHumanEar({ THREE, earTypes:() => w2.ANIMAL_EAR_TYPES, parseEar:(k, cb) => cb(w2.ANIMAL_EARS[k] ? fakeEar(k) : null) });
    he2.ensureHolder(r2);
    const gz = { object:null, attach(o){ this.object = o; }, detach(){ this.object = null; } };
    const d2 = { skin:0, top:'#fff' };
    const we = w2.WdEar.createWdEar({ humanEar:he2, HumanEar:w2.HumanEar, doc, getTab:() => w2.WdEar.WD_EAR_TAB,
      isPanelOpen:() => st.open, hasPartSel:() => st.sel, getDraft:() => d2, getPreviewRoot:() => r2,
      getGizmo:() => gz, setGizmoMode:() => {}, earTypes:() => w2.ANIMAL_EAR_TYPES, material:() => new THREE.MeshBasicMaterial(),
      toast:() => {}, rerender:() => {}, decorate:() => {}, isDrawing:() => false, onSynced:() => {} });
    const k = w2.ANIMAL_EAR_TYPES[0].key;
    const pickSide = (wrapEl) => { const b = all(wrapEl).filter(e => e.tagName === 'BUTTON' && e.textContent === (w2.ANIMAL_EAR_TYPES[0].label || k)); b[0].onclick(); };
    const wr = mkEl('div'); we.render(wr); pickSide(wr);
    const out = {};
    out.openActive = we.isActive();
    we.syncGizmo(); out.openGizmoOnEar = !!gz.object;
    st.open = false;
    out.closedActive = we.isActive();
    out.closedPic = we.picTarget();
    gz.object = null; we.onEarAttached(r2); out.closedReattach = !!gz.object;
    st.open = true; st.sel = true;
    out.selActive = we.isActive();
    st.sel = false;
    out.backActive = we.isActive();
    return out;
  }
  const rows = (o) => [
    [o.openActive && o.openGizmoOnEar, '꾸미기 창이 떠 있고 귀 탭 — 귀가 조정 대상 · 핸들이 귀에'],
    [o.closedActive === false, '★ 꾸미기 창을 닫으면(탭 이름은 남아도) 귀 탭이 아니다 — 다른 곳의 기즈모 · 크기 －/＋ · 미리보기 누르기가 귀로 안 간다'],
    [o.closedPic === null, '★ 창을 닫은 뒤 ✎ 그리기 대상도 귀가 아니다'],
    [o.closedReattach === false, '  창을 닫은 뒤 귀가 늦게 붙어도 핸들을 귀에 다시 붙이지 않는다'],
    [o.selActive === false, '★ 파츠를 골랐으면 그 파츠가 임자'],
    [o.backActive === true, '  선택이 풀리면(귀 탭을 다시 누름) 다시 귀'],
  ];
  let o = null;
  try{ o = run(SRC['wd-ear.js']); }catch(e){ chk(false, '돌려 보다 던짐 — ' + String(e.message || e).slice(0, 100)); }
  if(o) rows(o).forEach(([ok, msg]) => chk(ok, msg));
  /* mutation test — 예전 판정(탭 이름만)으로 되돌리면 빨강 */
  const OLD = 'const isActive = ()=>deps.getTab() === WD_EAR_TAB;';
  const NEW = /const isActive = \(\)=>deps\.getTab\(\) === WD_EAR_TAB && deps\.isPanelOpen\(\) && !deps\.hasPartSel\(\);/;
  const breaks = [
    ['탭 이름만 본다(예전)', OLD],
    ['창 열림을 안 본다', 'const isActive = ()=>deps.getTab() === WD_EAR_TAB && !deps.hasPartSel();'],
    ['파츠 선택을 안 본다', 'const isActive = ()=>deps.getTab() === WD_EAR_TAB && deps.isPanelOpen();'],
  ];
  for(const [name, rep] of breaks){
    const m2 = SRC['wd-ear.js'].replace(NEW, rep);
    let red = false;
    if(m2 !== SRC['wd-ear.js']){ try{ red = rows(run(m2)).some(([ok]) => !ok); }catch(_){ red = true; } }
    chk(m2 !== SRC['wd-ear.js'] && red, 'mutation test — ' + name + ' → 빨강' + (m2 !== SRC['wd-ear.js'] ? '' : ' (바꿀 글을 못 찾음)'));
  }
}

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
