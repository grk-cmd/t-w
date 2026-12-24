/* sim-part-color-entry.js — 🎨 꾸미기창 하단 색상 영역: "색칠 대상 메쉬"와 "저장 대상 entry" 가
   같은 파츠를 가리키는가 (핸드오프 ② 후보 ⓐ)

   실행:  node sim-part-color-entry.js   (app.js · gacha.js · smoke.js 와 같은 폴더에서)
   ※ 🎰 가챠(도감 · 보유분)는 parts/character/gacha.js 로 옮겼다(앱 FSD 8번) — html 처럼 app.js 앞에 먼저 평가한다(도감 규칙 gacha-album.js · 그것이 읽는 쪽 규칙 paging.js 도).
     도감이 보이는지는 그 모듈이 #gachaInvHost(꾸미기 창 «도감» 탭이 만드는 자리)가 있는지로 판정하므로 그 자리를 있게 · 없게 한다.

   ★ 무엇을 보는가
     refreshWdPreviewColorSection 은 두 값을 **서로 다른 근거로** 고른다.
       저장 대상 entry  = activeWdAdj 의 id  또는  firstEntryForCat(카테고리의 첫 entry)
       색칠 대상 wrapper = stackedPartObjs[activeWdAdj.id]  또는  equippedPartObjs[cat](non-stackable 메인)
     우클릭을 안 한 상태(activeWdAdj=null)에서는 앞은 "첫 entry", 뒤는 "메인 wrapper" 라
     **카테고리에 파츠가 둘 이상 있으면 어긋난다.** 어긋나면 화면에서는 A 가 물들고
     저장은 B 에 붙는다 = "바꿀 때는 되는데 저장하면 초기화".

   ★ 왜 유저마다 다른가 — 어긋남의 조건이 **착용 조합과 착용 순서**다. 카테고리에 파츠가
     하나뿐이면 항상 일치하므로 개발자 화면에서는 멀쩡하다.

   ⚠ smoke.js 의 스텁을 빌려 쓴다 — smoke.js 와 같은 폴더에 있어야 한다.
   ⚠ 렌더링·머티리얼은 확인하지 않는다. 이 검증기가 보는 것은 "짝이 맞는가" 하나다. */
'use strict';
const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const fs = require('fs'), vm = require('vm');
/* mutation test 용 — TW_PCE_MUT 가 있으면 wardrobe.js 글 하나를 바꿔 읽는다(아래 «mutation test» 가 자식 프로세스로 돌린다) */
const PCE_MUTS = {
  '보유분을 모르는데 gachaCount 그대로(0/4)': ['const have = gachaMod().ownedKnown() ? gachaMod().gachaCount(_colId) : null;', 'const have = gachaMod().gachaCount(_colId);'],
  '모를 때 «불러오는 중» 줄을 뺌': ['if(have == null){ gp.textContent = gachaMod().ownedUnknownText(); container.appendChild(gp); _finish(); return; }', ''],
  '시즌 밖 파츠에 «n월 시즌에 다시 나와요» 줄을 뺌': ['    if(later){\n', '    if(false){\n'],
  '시즌 밖 판정을 꾸미기 창에서 따로(덜 모음을 안 봄)': ["const later = gachaMod().laterNote(_colId);", "const later = gachaMod().isGachaPart(_colRec) && _colRec.season === 'autumn' ? '지금은 가챠에 안 나와요. 9월 시즌에 다시 나와요' : '';"],
  '색 없는 파츠에도 «n/4 · 더 모으면 색상 변경» 을 보임(옛 빈틈)': ["    if(_colRec.noColor){ gp.textContent = '색상 변경이 없는 파츠예요'; container.appendChild(gp); _finish(); return; }", ""],
};
if(process.env.TW_PCE_MUT){
  const [from, to] = PCE_MUTS[process.env.TW_PCE_MUT];
  const read0 = fs.readFileSync;
  fs.readFileSync = function(p, ...a){ const t = read0.call(fs, p, ...a); if(!/wardrobe\.js$/.test(String(p)) || typeof t !== 'string') return t; if(!t.includes(from)){ process.stdout.write('  ? 바꿀 글을 못 찾음\n'); process.exit(3); } return t.replace(from, to); };
}

let smokeSrc = fs.readFileSync('smoke.js', 'utf8');
smokeSrc = smokeSrc.slice(0, smokeSrc.indexOf('/* ── 실행'))
  .split('\n').filter(l => !/require\(|const FILE =|if \(!FILE\)|process\.exit/.test(l)).join('\n');
vm.runInThisContext(smokeSrc, { filename: 'smoke-stubs.js' });

const probe = `
;(function(){ const gid = document.getElementById.bind(document);
  document.getElementById = (id)=> {
    if(id === 'gachaInvHost' && !globalThis.__gachaHostOn) return null;
    const el = gid(id);
    /* 색상 영역 — 그 안에 붙인 줄의 글을 적는다(스텁 appendChild 는 아무것도 안 남긴다) */
    if(id === 'wdPreviewColorSection' && !el.__rec){ el.__rec = true; el.appendChild = (c)=>{ (globalThis.__colorKids = globalThis.__colorKids || []).push(c); return c; }; }
    return el;
  }; })();
globalThis.__P = {
  refresh: ()=>refreshWdPreviewColorSection(),
  setSaved: v=>{ savedParts = v; },
  setPreview: v=>{ wdPreviewBase = v; },
  setTab: v=>{ currentWdTab = v; },
  setAdj: v=>{ activeWdAdj = v; },
  setGachaOpen: fn=>{ globalThis.__gachaHostOn = !!fn(); },
  setPremium: v=>{ isPremium = v; },
  setGachaSel: v=>{ gachaMod.state.setSelId(v); },
  setOwned: v=>{ gachaMod.state.setOwned(v); },
  setLoad: v=>{ gachaMod.state.setLoad(v); },
  setUnlocked: v=>{ gachaMod.state.setUnlocked(v); },
  setSeason: v=>{ gachaMod.state.setSeason(v); },
  wrapBuildColorRows: fn=>{ const o = buildColorRows; buildColorRows = (...a)=>{ fn(...a); return o(...a); }; },
};`;

const say = console.log; console.log = () => {}; console.warn = () => {};
/* 프리미엄을 서버가 확인했나(account-state.js premiumKnown) — 이 검사는 계정 모듈을 싣지 않으니 여기서 둔다. 기본은 «확인됨» */
let _premiumKnown = true; globalThis.premiumKnown = () => _premiumKnown;
if (!fs.existsSync('gacha.js') || !fs.existsSync('gacha-album.js') || !fs.existsSync('paging.js')) { say('  ? 원본 못 찾음 — gacha.js · gacha-album.js · paging.js'); process.exit(2); }
try { vm.runInThisContext(fs.readFileSync('paging.js', 'utf8'), { filename: 'paging.js' }); vm.runInThisContext(fs.readFileSync('gacha-album.js', 'utf8'), { filename: 'gacha-album.js' }); vm.runInThisContext(fs.readFileSync('gacha.js', 'utf8'), { filename: 'gacha.js' }); vm.runInThisContext(_joinRenderer(fs.readFileSync('app.js', 'utf8')) + probe, { filename: 'app.js' }); }
catch (e) { console.log = say; say('✗ app.js 평가 실패: ' + (e && e.stack || e)); process.exit(1); }
console.log = say;

const P = globalThis.__P;
let fail = 0;
const chk = (c, m) => { say((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };

/* ── 관측: buildColorRows 가 받은 (xf, wrapper) 를 기록한다 ────────────── */
let seen = null;
P.wrapBuildColorRows((cat, xf, wrapper) => {
  seen = { cat, xfOwner: xf && xf.__owner, wrapperOwner: wrapper && wrapper.userData && wrapper.userData.partId };
});

/* ── 가짜 파츠 · 가짜 wrapper ─────────────────────────────────────────── */
const mesh = () => ({ material: { color: { set(){} }, userData: {} }, userData: { origColor: 'ffffff' } });
const wrap = id => ({ userData: { partId: id, cat: 'hat', colorGroups: { col1: [mesh()] } } });
const entry = id => ({ id, xf: { scale: 1, pos: [0,0,0], rot: [0,0,0], color: {}, __owner: id } });

P.setPremium(true);   // 카테고리 탭의 색상 영역은 라이선스가 있을 때만 열린다(꾸미기 «도감» 탭 말고) — 아래 마지막 절이 반대 경우
/* rec 목록 — 귀 파츠는 🔗 stackable, 평범한 모자는 일반 */
P.setSaved([
  { id: 'ear',  cat: 'hat', name: '귀',   stackable: true  },
  { id: 'cap',  cat: 'hat', name: '모자', stackable: false },
]);

function scene({ entries, main, stacked }) {
  seen = null;
  P.setPreview({
    charDef: { equippedParts: { hat: entries } },
    equippedPartObjs: main ? { hat: wrap(main) } : {},
    stackedPartObjs: stacked ? { hat: Object.fromEntries(stacked.map(id => [id, wrap(id)])) } : {},
  });
  P.setTab('hat'); P.setAdj(null); P.setGachaOpen(() => false);
  P.refresh();
  return seen;
}

say('\n=== 1. 귀 파츠만 착용 (카테고리에 하나) ===');
{
  const r = scene({ entries: entry('ear'), main: null, stacked: ['ear'] });
  chk(!!r, '색상 영역이 뜬다');
  if (r) chk(r.xfOwner === r.wrapperOwner, '저장 대상(' + r.xfOwner + ') = 색칠 대상(' + r.wrapperOwner + ')');
}

say('\n=== 2. 평범한 모자만 착용 ===');
{
  const r = scene({ entries: entry('cap'), main: 'cap', stacked: null });
  chk(!!r, '색상 영역이 뜬다');
  if (r) chk(r.xfOwner === r.wrapperOwner, '저장 대상(' + r.xfOwner + ') = 색칠 대상(' + r.wrapperOwner + ')');
}

say('\n=== 3. 귀 파츠를 먼저 쓰고 모자를 덧썼다 (entry 순서 [귀, 모자]) ===');
{
  const r = scene({ entries: [entry('ear'), entry('cap')], main: 'cap', stacked: ['ear'] });
  chk(!!r, '색상 영역이 뜬다');
  if (r) chk(r.xfOwner === r.wrapperOwner,
    '저장 대상(' + r.xfOwner + ') = 색칠 대상(' + r.wrapperOwner + ')');
}

say('\n=== 4. 모자를 먼저 쓰고 귀 파츠를 덧썼다 (entry 순서 [모자, 귀]) ===');
{
  const r = scene({ entries: [entry('cap'), entry('ear')], main: 'cap', stacked: ['ear'] });
  chk(!!r, '색상 영역이 뜬다');
  if (r) chk(r.xfOwner === r.wrapperOwner,
    '저장 대상(' + r.xfOwner + ') = 색칠 대상(' + r.wrapperOwner + ')');
}

say('\n=== 4-2. 입은 뒤 카테고리가 바뀐 파츠를 조정 중 — 보는 탭은 모자 · 입혀 있는 곳은 안경 ===');
{
  seen = null;
  P.setPreview({ charDef: { equippedParts: { hat: entry('cap'), glasses: entry('ear') } }, equippedPartObjs: { hat: wrap('cap') }, stackedPartObjs: { glasses: { ear: wrap('ear') } } });
  P.setTab('hat'); P.setGachaOpen(() => false); P.setAdj({ cat: 'glasses', id: 'ear' });
  P.refresh(); P.setAdj(null);
  chk(seen && seen.xfOwner === 'ear' && seen.wrapperOwner === 'ear' && seen.cat === 'glasses', '조정 중인 파츠의 색을 연다(탭에 입은 다른 모자가 아니라) — ' + JSON.stringify(seen));
}

say('\n=== 5. 🎰 📚 도감에서 귀 파츠를 고른 상태 — 모자도 같이 착용 중 ===');
{
  seen = null;
  P.setSaved([
    { id: 'ear', cat: 'hat', name: '귀', stackable: true, gacha: true },
    { id: 'cap', cat: 'hat', name: '모자', stackable: false },
  ]);
  P.setPreview({
    charDef: { equippedParts: { hat: [entry('cap'), entry('ear')] } },
    equippedPartObjs: { hat: wrap('cap') },
    stackedPartObjs: { hat: { ear: wrap('ear') } },
  });
  P.setTab('hat'); P.setAdj(null);
  P.setOwned({ ear: 99 }); P.setUnlocked({ ear: true });   // 색상 게이트(서버가 센 해금)는 통과시킨다 — 여기서 보려는 건 게이트가 아니다
  P.setGachaOpen(() => true); P.setGachaSel('ear');
  try { P.refresh(); } catch (e) { say('  (refresh 예외: ' + e.message + ')'); }
  const r = seen;
  if (!r) { chk(false, '색상 영역이 뜬다 (색상 게이트에 막혔으면 이 검사 자체가 무의미하다)'); }
  else chk(r.xfOwner === r.wrapperOwner,
    '저장 대상(' + r.xfOwner + ') = 색칠 대상(' + r.wrapperOwner + ')');
}

say('\n=== 6. 🎰 가챠 파츠 색 잠김 — 보유분을 모르면 0/4 가 아니라 «불러오는 중 · 못 불러왔어요» ===');
const lockedText = (load) => {
  P.setSaved([{ id: 'ear', cat: 'hat', name: '귀', stackable: true, gacha: true }]);
  P.setOwned(load === 'ready' ? { ear: 1 } : {}); P.setUnlocked({}); P.setLoad(load);
  globalThis.__colorKids = [];
  const r = scene({ entries: entry('ear'), main: null, stacked: ['ear'] });
  return { open: !!r, text: globalThis.__colorKids.map(c => String(c.textContent || '')).join(' | ') };
};
{
  const a = lockedText('loading'), b = lockedText('failed'), c = lockedText('ready');
  chk(!a.open && /불러오는 중/.test(a.text) && !/\d\/4|[●○]/.test(a.text), '  받는 중 — «불러오는 중» · 0/4 · ●○ 없음 · 색 변경 안 열림 (' + a.text + ')');
  chk(!b.open && /못 불러왔어요/.test(b.text) && !/\d\/4|[●○]/.test(b.text), '  못 받음 — «못 불러왔어요» · 0/4 없음 · 색 변경 안 열림 (' + b.text + ')');
  chk(!c.open && /1\/4/.test(c.text) && /●○○○/.test(c.text), '  받음(1개) — «●○○○ 1/4» · 색 변경 잠금 그대로 (' + c.text + ')');
  /* 시즌 밖 파츠(가을 · 지금 겨울) 3/4 — 지금 풀에 없어 더 모을 수 없다는 것을 같이 보인다. 지금 시즌이면 그 줄이 없다 */
  const offText = (season, id) => {
    id = id || 'boo';
    P.setSaved([{ id: 'boo', cat: 'hat', name: '유령옷', stackable: true, gacha: true, season: 'autumn' }, { id: 'nc', cat: 'hat', name: '박쥐핀', stackable: true, gacha: true, season: 'autumn', noColor: true }]);
    P.setOwned({ boo: 3, nc: 1 }); P.setUnlocked({}); P.setLoad('ready'); P.setSeason(season);
    globalThis.__colorKids = [];
    const r = scene({ entries: entry(id), main: null, stacked: [id] });
    return { open: !!r, text: globalThis.__colorKids.map(k => String(k.textContent || '')).join(' | ') };
  };
  const w = offText('winter'), f = offText('autumn'), u = offText(null);
  chk(!w.open && /3\/4/.test(w.text) && /지금은 가챠에 안 나와요. 9월 시즌에 다시 나와요/.test(w.text), '  시즌 밖(가을 파츠 · 지금 겨울) 3/4 — «9월 시즌에 다시 나와요» (' + w.text + ')');
  chk(!f.open && /3\/4/.test(f.text) && !/다시 나와요/.test(f.text), '  시즌 밖 — 지금이 그 시즌이면 그 줄 없음 (' + f.text + ')');
  chk(!u.open && !/다시 나와요/.test(u.text), '  시즌 밖 — 지금 시즌을 모르면 말하지 않는다 (' + u.text + ')');
  const n = offText('winter', 'nc');
  chk(!n.open && !/다시 나와요/.test(n.text) && /색상 변경이 없는 파츠예요/.test(n.text) && !/\d\/4|더 모으면/.test(n.text), '  시즌 밖 — 색 없는 파츠 1/1(다 모음)은 «다시 나와요» 없음 · «색상 변경이 없는 파츠예요»(1/4 · 더 모으면 없음) (' + n.text + ')');
  P.setSeason(null);
  P.setLoad('idle'); P.setOwned({});
  P.setSaved([{ id: 'ear', cat: 'hat', name: '귀', stackable: true }, { id: 'cap', cat: 'hat', name: '모자', stackable: false }]);
}

say('\n=== 라이선스 없음 — 카테고리 탭은 잠금 안내뿐 ===');
{
  P.setPremium(false);
  const r = scene({ entries: entry('cap'), main: 'cap', stacked: null });
  chk(!r, '착용해 둔 꾸미기 파츠의 색상 영역을 열지 않는다(닫으면 저장되는 길을 막는다)');
  _premiumKnown = false;
  chk(!scene({ entries: entry('cap'), main: 'cap', stacked: null }), '  라이선스를 아직 모를 때(확인 전)도 열지 않는다 — «있음» 으로 짐작하지 않는다');
  _premiumKnown = true;
  P.setPremium(true);
  chk(!!scene({ entries: entry('cap'), main: 'cap', stacked: null }), '  라이선스가 있으면 그대로 열린다');
}

if(!process.env.TW_PCE_MUT){
  say('\n=== mutation test — 색상 영역을 일부러 바꾸면 6절이 빨강 ===');
  const cp = require('child_process');
  for(const name of Object.keys(PCE_MUTS)){
    const r = cp.spawnSync(process.execPath, [__filename], { cwd: process.cwd(), env: Object.assign({}, process.env, { TW_PCE_MUT: name }), encoding: 'utf8' });
    chk(r.status === 1 && /✗ {3}(받는 중|못 받음|시즌 밖)/.test(r.stdout || ''), '  ' + name + (r.status === 3 ? ' — 바꿀 글을 못 찾음' : ''));
  }
}

say('');
/* ⚠️ 마지막 줄은 러너가 읽는다 — run.js 의 FAIL_LINE 은 **줄 전체가 그 말일 때만**,
     PASS_LINE 은 `전부 통과` 라는 말로 가른다. 설명은 윗줄에 두고 판정만 마지막에 남긴다.
     옛 판은 설명과 숫자를 한 줄에 붙여 놔서 둘 다 안 걸렸고 종료코드로만 갈렸다. */
say(fail ? '  저장 대상과 색칠 대상이 어긋나는 착용 조합이 있다'
         : '  모든 착용 조합에서 저장 대상과 색칠 대상이 같은 파츠를 가리킨다');
if (fail){ say('✗ 실패 ' + fail + '건'); process.exit(1); }
say('전부 통과 ✅');
