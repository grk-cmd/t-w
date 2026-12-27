/* sim-gpu-compat.js — 🖥️ 호환 그리기 방식(OpenGL · B-1220-5): 설정 파일 → 켤 때 스위치 · 설정 창 토글 · 다시 켜기
   ・1절: gpu-compat.js — 저장값 읽기(없음 · 깨짐 · 켜짐) · 윈도우에서만 · 바로가기 스위치를 덮지 않음 · 다시 켜야 하는지 · 진단 줄
   ・2절: main.js — 켤 때 읽는 자리(userData 를 정한 뒤 · app ready 전) · 설정 파일에 함께 저장 · IPC(저장 실패면 값을 되돌림)
   ・3절: 설정 창(program-settings.js) — 처음 값을 받기 전 · 못 받음 · 윈도우 아님이면 숨김 · 켜짐 / 꺼짐 · 다시 켜기 단추 · 바로가기 안내 · 저장 실패 E-SYS-11
   ・4절: mutation test
   [실행] node checks/run.js sim-gpu-compat */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const DIRS = ['.', '..', 'app', path.join('app', 'parts'), path.join('app', 'parts', 'launcher'), 'parts', path.join('parts', 'launcher'), 'launcher',
  path.join('..', 'apps', 'desktop'), path.join('..', 'apps', 'desktop', 'app', 'parts', 'launcher')];
const find = (f) => { for(const d of DIRS){ const p = path.join(__dirname, d, f); if(fs.existsSync(p)) return p; } return null; };
const read = (f) => { const p = find(f); return p ? fs.readFileSync(p, 'utf8') : null; };
const MOD = read('gpu-compat.js'), MAIN = read('main.js'), PS = read('program-settings.js'), HTML = read('desk-companion-prototype.html'), PKG = read('package.json');
for(const [n, v] of [['gpu-compat.js', MOD], ['main.js', MAIN], ['program-settings.js', PS], ['desk-companion-prototype.html', HTML]]){
  if(!v){ say('  ? 원본 못 찾음 — ' + n); process.exit(2); }
}
const load = (src) => { const m = { exports: {} }; new Function('module', 'require', src)(m, require); return m.exports; };

/* 가짜 app.commandLine · 설정 파일 */
function rig(src, o){
  const sw = Object.assign({}, o.argv || {});
  const appended = [];
  const G = load(src);
  const c = G.createGpuCompat({
    platform: o.platform || 'win32',
    readFile: () => { if(o.file === undefined) throw new Error('ENOENT'); return o.file; },
    file: 'tw-settings.json',
    hasSwitch: (k) => k in sw, switchValue: (k) => sw[k] || '',
    appendSwitch: (k, v) => { appended.push([k, v]); sw[k] = v; },
  });
  return { c, appended };
}

function judgeModule(src){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  { const { c, appended } = rig(src, { file: JSON.stringify({ gpuCompatGl: true, uiZoom: 1 }) }); c.boot();
    t(appended.length === 1 && appended[0][0] === 'use-angle' && appended[0][1] === 'gl', '저장값이 켜짐이면 켤 때 use-angle=gl 을 붙인다');
    const st = c.state(); t(st.on && st.active && !st.restart && st.supported, '그때 상태: 켜짐 · 이번 실행이 OpenGL · 다시 켤 필요 없음');
    c.boot(); t(appended.length === 1, '두 번 불러도 한 번만 붙인다');
    t(/켜짐 → use-angle=gl/.test(c.bootLine()), '진단 줄: 켜짐 → use-angle=gl'); }
  for(const [file, why] of [[undefined, '설정 파일이 없음'], ['{깨짐', '깨진 파일'], [JSON.stringify({ gpuCompatGl: 'true' }), '참이 아닌 값("true" 글자)'], [JSON.stringify({}), '필드 없음']]){
    const { c, appended } = rig(src, { file }); c.boot();
    t(appended.length === 0 && c.state().on === false, why + ' → 꺼짐 · 스위치 안 붙임');
  }
  { const { c, appended } = rig(src, { file: JSON.stringify({ gpuCompatGl: false }) }); c.boot();
    const a = c.setSaved(true);
    t(a.on && !a.active && a.restart && appended.length === 0, '켜기로 바꾸면 저장값만 켜짐 · 이번 실행은 그대로 · 다시 켜야 함(바로 붙이지 않는다)');
    const b = c.setSaved(false); t(!b.on && !b.restart, '도로 끄면 다시 켤 필요 없음');
    t(c.setSaved('yes').on === false, '참(true)이 아닌 값은 꺼짐'); }
  { const { c } = rig(src, { file: JSON.stringify({ gpuCompatGl: true }) }); c.boot();
    const st = c.setSaved(false); t(!st.on && st.active && st.restart, '켜진 채 켠 뒤 끄면: 이번 실행은 OpenGL · 다시 켜야 꺼짐'); }
  { const { c, appended } = rig(src, { file: JSON.stringify({ gpuCompatGl: true }), argv: { 'use-angle': 'd3d11' } }); c.boot();
    const st = c.state();
    t(appended.length === 0 && st.shortcut === 'd3d11' && !st.active && !st.restart, '바로가기에 --use-angle 이 있으면 덮지 않는다(그 값으로 · 다시 켜기 안내 없음)');
    t(/바로가기 스위치 use-angle=d3d11/.test(c.bootLine()), '진단 줄에 바로가기 값을 적는다'); }
  { const { c } = rig(src, { file: JSON.stringify({}), argv: { 'use-angle': 'gl' } }); c.boot();
    t(c.state().active && c.state().shortcut === 'gl', '바로가기 gl 이면 이번 실행은 OpenGL(설정은 꺼짐이라도)'); }
  { const { c, appended } = rig(src, { platform: 'darwin', file: JSON.stringify({ gpuCompatGl: true }) }); c.boot();
    t(appended.length === 0 && c.state().supported === false && c.setSaved(true).on === false, '맥은 쓰지 않는다 — 스위치 안 붙이고 켜기도 안 받음(칸을 숨긴다)'); }
  return r;
}

/* ── 2절 main.js — 오린 조각을 실제로 돌린다 ── */
function cutBalanced(src, startKey, open, close){
  const i = src.indexOf(startKey); if(i < 0) return null;
  const o = src.indexOf(open, i);
  let d = 0;
  for(let j = o; j < src.length; j++){
    if(src[j] === open) d++;
    else if(src[j] === close && --d === 0) return src.slice(i, j + 1);
  }
  return null;
}
function judgeMain(main, mod){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  const iUser = main.indexOf("app.setPath('userData'");
  const iReq = main.indexOf("require('./gpu-compat')");
  const iBoot = main.indexOf('gpuCompat.boot();');
  const iReady = main.indexOf('app.whenReady()');
  t(iUser > 0 && iReq > iUser && iBoot > iReq && iReady > iBoot, '켤 때 읽는 자리: dev userData 를 정한 뒤 · app.whenReady 전');
  /* 만드는 줄 그대로 돌려 본다 — 설정 파일 자리 · 스위치 통로 */
  const make = cutBalanced(main, 'const gpuCompat = createGpuCompat(', '(', ')');
  if(!make){ t(false, '만드는 줄을 못 찾음'); return r; }
  const appended = [];
  const ctx = { createGpuCompat: load(mod).createGpuCompat, process: { platform: 'win32' },
    fs: { readFileSync: (f) => { if(f !== path.join('/ud', 'tw-settings.json')) throw new Error('다른 파일 ' + f); return '{"gpuCompatGl":true}'; } }, path,
    app: { getPath: (k) => (k === 'userData' ? '/ud' : '/x'), commandLine: { hasSwitch: () => false, getSwitchValue: () => '', appendSwitch: (k, v) => appended.push(k + '=' + v) } } };
  vm.createContext(ctx);
  vm.runInContext(make.replace('const gpuCompat', 'globalThis.gpuCompat') + ';\ngpuCompat.boot();', ctx);
  t(appended.join() === 'use-angle=gl', 'userData 의 tw-settings.json 을 읽어 스위치를 붙인다');
  /* saveSettings 가 같이 적는다 */
  const save = cutBalanced(main, 'function saveSettings(){', '{', '}');
  if(!save){ t(false, 'saveSettings 를 못 찾음'); return r; }
  const written = {};
  const sctx = { SETTINGS_PATH: '/ud/tw-settings.json', SETTINGS_VER: 1, runDisplayId: 1, runDisplayKey: '', runDisplayWasPrimary: true, runDisplayName: '', runDisplayNameUnique: false,
    overlay: { gap: () => 12, GAP_VER: 1, alpha: () => 0 }, _labVideoAsked: false, _macMoveAsked: false, savedPos: {}, uiZoom: 1, _launcherPosSaved: null, _saveFailLogged: false,
    _diagLog(){}, gpuCompat: ctx.gpuCompat, path, JSON, fs: { mkdirSync(){}, writeFileSync: (f, v) => { written[f] = v; } } };
  vm.createContext(sctx);
  vm.runInContext(save.replace('function saveSettings(){', 'globalThis.saveSettings = function(){') + ';', sctx);
  sctx.saveSettings();
  let saved = {}; try{ saved = JSON.parse(written['/ud/tw-settings.json'] || '{}'); }catch(_){}
  t(saved.gpuCompatGl === true, '설정 파일을 쓸 때 gpuCompatGl 도 적는다(다른 설정을 저장해도 지워지지 않게)');
  /* IPC — 저장 실패면 되돌린다 */
  const ipcSet = cutBalanced(main, "ipcMain.handle('companion:setGpuCompat'", '(', ')');
  const ipcGet = cutBalanced(main, "ipcMain.handle('companion:getGpuCompat'", '(', ')');
  if(!ipcSet || !ipcGet){ t(false, 'IPC 두 통로를 못 찾음'); return r; }
  const h = {};
  const ictx = { gpuCompat: ctx.gpuCompat, saveOk: true, logs: [], ipcMain: { handle: (ch, fn) => { h[ch] = fn; } } };
  ictx.saveSettings = () => ictx.saveOk; ictx._diagLog = (m) => ictx.logs.push(m);
  vm.createContext(ictx);
  vm.runInContext(ipcGet + ';\n' + ipcSet + ';', ictx);
  const a = h['companion:setGpuCompat']({}, false);
  t(a.ok === true && a.on === false && a.restart === true && ictx.gpuCompat.saved() === false && ictx.logs.length === 1, '끄기: 저장 · 다시 켜야 함 · 진단 줄');
  ictx.saveOk = false;
  const b = h['companion:setGpuCompat']({}, true);
  t(b.ok === false && b.on === false && ictx.gpuCompat.saved() === false, '저장 실패: ok:false · 값은 그대로(되돌림)');
  t(h['companion:getGpuCompat']().on === false, '읽기 통로는 지금 상태');
  ictx.saveOk = true;
  t(h['companion:setGpuCompat']({}, 'true').on === false, '참(true)이 아닌 값으로는 켜지 않는다');
  t(/"gpu-compat\.js"/.test(PKG || ''), '설치 파일에 gpu-compat.js 를 넣는다(package.json build.files)');
  return r;
}

/* ── 3절 설정 창 ── */
const FN_DEPS = ['_applyChatSfxUI', '_focusShowPush', '_lsSet', 'openLicenseUI', 'refreshOfficeChipUI', 'refreshThemeUI', 'toast', 'applyRunPixelRatio', 'openSettings', 'closeSettings', 'onOfficeModeChanged',
  'figureMode', 'focusGateSleep', 'officeMode', 'renderQuality', 'FIGURE_MODE_KEY', 'OFFICE_MODE_KEY', 'setFigureMode', 'setFocusGateSleep', 'setOfficeMode', 'setRenderQuality'];
function anything(){
  const f = function(){ return P; };
  const P = new Proxy(f, { get: (tg, k) => k === Symbol.toPrimitive ? (() => '') : k === 'then' ? undefined : k === 'length' ? 0 : P, apply: () => P, construct: () => P, set: () => true, has: () => true });
  return P;
}
async function judgeUi(src){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  const any = anything();
  const ids = ['progGpuCompatRow', 'progGpuCompatToggle', 'progGpuCompatHint', 'progGpuCompatNote', 'progGpuCompatRestart'];
  async function make(comp){
    const els = {};
    const mk = (id) => ({ id, style: { display: 'none' }, textContent: '', _on: false, onclick: null,
      classList: { toggle(c, v){ if(c === 'on') this.o._on = !!v; }, contains: () => false } });
    const doc = { getElementById: (id) => { if(!els[id]){ els[id] = mk(id); els[id].classList.o = els[id]; } return els[id]; }, querySelectorAll: () => [], addEventListener(){} };
    ids.forEach(id => doc.getElementById(id));
    const deps = {}; FN_DEPS.forEach(n => { deps[n] = () => any; });
    ['chatUiMod', 'purikuraUi', 'tricksMod', 'twNav', 'renderAntialias', 'renderShadows'].forEach(n => { deps[n] = any; });
    let shown = null; deps.onTabShown = (fn) => { shown = fn; };
    const notes = [];
    const api = new Function('window', 'document', 'localStorage', 'companion', 'setTimeout', 'FrameBudget', 'TwErrorCodes', 'module',
      src + '\nreturn window.TwProgramSettings;')({}, doc, any, comp, () => 0, any, { notify: (c, e) => notes.push(c) }, undefined).createProgramSettings(deps);
    return { els, shown, notes, api };
  }
  const flush = () => new Promise(res => setImmediate(res));
  const vis = (e) => e.style.display !== 'none';
  { let release; const comp = { getGpuCompat: () => new Promise(res => { release = res; }) };
    const u = await make(comp);
    u.shown('display');
    t(!vis(u.els.progGpuCompatRow), '처음 값을 받기 전에는 칸이 숨어 있다(꺼짐으로 짐작해 보이지 않는다)');
    release({ supported: true, on: false, active: false, restart: false, shortcut: '' }); await flush();
    t(vis(u.els.progGpuCompatRow) && vis(u.els.progGpuCompatHint) && u.els.progGpuCompatToggle.textContent === '꺼짐' && !u.els.progGpuCompatToggle._on, '받으면 칸이 보이고 «꺼짐»');
    t(!vis(u.els.progGpuCompatRestart) && !vis(u.els.progGpuCompatNote), '다시 켤 필요가 없으면 다시 켜기 단추 · 안내 없음'); }
  { const sent = []; let relaunched = 0;
    const comp = { getGpuCompat: async () => ({ supported: true, on: false, active: false, restart: false, shortcut: '' }),
      setGpuCompat: async (on) => { sent.push(on); return { ok: true, supported: true, on, active: false, restart: on, shortcut: '' }; },
      relaunchApp: () => { relaunched++; } };
    const u = await make(comp);
    u.shown('display'); await flush();
    await u.els.progGpuCompatToggle.onclick(); await flush();
    t(sent.join() === 'true' && u.els.progGpuCompatToggle.textContent === '켜짐' && u.els.progGpuCompatToggle._on, '누르면 켜기를 보내고 «켜짐»');
    t(vis(u.els.progGpuCompatRestart) && u.els.progGpuCompatNote.textContent === '앱을 다시 켜면 적용돼요.', '다시 켜야 하면 «앱을 다시 켜면 적용돼요.» + [지금 다시 켜기]');
    u.els.progGpuCompatRestart.onclick();
    t(relaunched === 1, '[지금 다시 켜기] 는 앱 다시 켜기(relaunchApp)');
    await u.els.progGpuCompatToggle.onclick(); await flush();
    t(sent.join() === 'true,false' && !vis(u.els.progGpuCompatRestart), '한 번 더 누르면 끄기 · 다시 켤 필요 없으면 단추가 사라진다'); }
  { const comp = { getGpuCompat: async () => ({ supported: true, on: false, active: false, restart: false, shortcut: '' }),
      setGpuCompat: async () => ({ ok: false, supported: true, on: false, active: false, restart: false, shortcut: '' }) };
    const u = await make(comp); u.shown('display'); await flush();
    await u.els.progGpuCompatToggle.onclick(); await flush();
    t(u.notes.join() === 'E-SYS-11' && u.els.progGpuCompatToggle.textContent === '꺼짐', '저장 실패: E-SYS-11 · 표시는 main 이 준 값(꺼짐) 그대로');
    const v = await make({ getGpuCompat: async () => ({ supported: true, on: false }), setGpuCompat: async () => { throw new Error('ipc'); } });
    v.shown('display'); await flush(); await v.els.progGpuCompatToggle.onclick(); await flush();
    t(v.notes.join() === 'E-SYS-11', '통로가 던져도 E-SYS-11'); }
  { const u = await make({ getGpuCompat: async () => { throw new Error('ipc'); } }); u.shown('display'); await flush();
    t(!vis(u.els.progGpuCompatRow), '읽기 실패면 칸을 숨긴다');
    const m = await make({ getGpuCompat: async () => ({ supported: false, on: false }) }); m.shown('display'); await flush();
    t(!vis(m.els.progGpuCompatRow) && !vis(m.els.progGpuCompatHint), '윈도우가 아니면 숨긴다');
    const s = await make({ getGpuCompat: async () => ({ supported: true, on: false, active: true, restart: false, shortcut: 'gl' }) }); s.shown('display'); await flush();
    t(/--use-angle=gl/.test(s.els.progGpuCompatNote.textContent) && vis(s.els.progGpuCompatNote) && !vis(s.els.progGpuCompatRestart), '바로가기로 켜져 있으면 그 안내(다시 켜기 단추 없음)');
    const n = await make({ getGpuCompat: async () => ({ supported: true, on: false }) });
    let threw = false; try{ await n.els.progGpuCompatToggle.onclick(); }catch(_){ threw = true; }
    t(!threw, '처음 값을 받기 전에 눌러도 아무것도 안 보낸다'); }
  t(ids.every(id => HTML.indexOf('id="' + id + '"') >= 0), '화면 칸 다섯이 html 에 있다');
  return r;
}

/* mutation test 로 망가뜨린 화면 글이 약속 안에서 던지면 처리 안 된 거절이 된다 — 판정은 화면 칸으로 하므로 여기서는 삼킨다 */
process.on('unhandledRejection', () => {});
(async () => {
  say('── 1. gpu-compat.js'); judgeModule(MOD).forEach(([ok, m]) => chk(ok, m));
  say('── 2. main.js'); judgeMain(MAIN, MOD).forEach(([ok, m]) => chk(ok, m));
  say('── 3. 설정 창'); (await judgeUi(PS)).forEach(([ok, m]) => chk(ok, m));
  say('── 4. mutation test — 하나라도 못 잡으면 빨강');
  const breaks = [
    ['참이 아닌 값도 켬', 'mod', s => s.replace('[KEY] === true;', '[KEY];')],
    ['바로가기 값을 덮음', 'mod', s => s.replace("if(o.hasSwitch(SWITCH)){ fromShortcut = String(o.switchValue(SWITCH) || '(값 없음)'); return; }", '')],
    ['맥에도 붙임', 'mod', s => s.replace('if(!supported) return;\n    saved', 'saved')],
    ['바꾸면 바로 붙임', 'mod', s => s.replace('function setSaved(on){ if(supported) saved = on === true; return state(); }', 'function setSaved(on){ if(supported) saved = on === true; if(saved){ o.appendSwitch(SWITCH, VALUE); applied = true; } return state(); }')],
    ['저장 안 함', 'main', s => s.replace("      gpuCompatGl: gpuCompat.saved(),", '')],
    ['실패해도 안 되돌림', 'main', s => s.replace('if(!saveSettings()){ gpuCompat.setSaved(prev); return', 'if(!saveSettings()){ return')],
    ['app ready 뒤에 읽음', 'main', s => s.replace('gpuCompat.boot();\n', '').replace("    loadSettings();   // ★ 이전에 선택해둔 모니터 등 복원\n", "    loadSettings();   // ★ 이전에 선택해둔 모니터 등 복원\n    gpuCompat.boot();\n")],
    ['받기 전에도 보임', 'ui', s => s.replace("  const show = !!(st && st.supported);", '  const show = true;')],
    ['실패를 안 알림', 'ui', s => s.replace("if(!r || !r.ok){ TwErrorCodes.notify('E-SYS-11', new Error('설정 파일에 쓰지 못함')); }", '')],
    ['다시 켜기 단추 안 보임', 'ui', s => s.replace("if(again) again.style.display = (!st.shortcut && st.restart) ? '' : 'none';", "if(again) again.style.display = 'none';")],
  ];
  for(const [name, where, fn] of breaks){
    const src = where === 'mod' ? MOD : where === 'main' ? MAIN : PS;
    const m2 = fn(src);
    if(m2 === src){ chk(false, name + ' — 바꿀 글을 못 찾음'); continue; }
    let rows;
    try{
      rows = where === 'mod' ? judgeModule(m2).concat(judgeMain(MAIN, m2)) : where === 'main' ? judgeMain(m2, MOD) : await judgeUi(m2);
    }catch(_){ rows = [[false, '던짐']]; }
    chk(rows.some(([ok]) => !ok), name);
  }
  say(fail ? `✗ 통과 ${pass} · 실패 ${fail}` : `✓ 전부 통과 (${pass}항목)`);
  process.exit(fail ? 1 : 0);
})();
