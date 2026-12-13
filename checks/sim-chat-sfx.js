/* ═══ 🔔 sim-chat-sfx.js — 채팅 알림음 · 글자 크기 ▶ 서브메뉴 (2026-09-17 · 시안 확정) ═══════════════════
   [요청] 대화창 [설정]에 «알림음» 켜짐/꺼짐. 켜짐이면 소리 3종 중 하나를 고르는 줄이 나타나고(▷ 미리듣기),
     꺼짐이면 사라진다. «글자 크기» 는 «글자 크기 ▶» 로 바꾸고 마우스를 올리면 옆으로 4단이 펼쳐진다.
     대화창이 열려 있으면(최소화 포함) 울리지 않는다. 회사원 모드면 소리 없음(보는 사람 기준).
   ・1절: 상태·저장·게이트를 가짜 DOM 위에서 **실제로 돌린다** — 기본값 · 꺼짐 · 창 열림 · 간격 · 고른 소리.
   ・3-2절: 워킹룸 받은 이모티콘 소리를 실제로 돌린다.
   ・4절: HTML: 서브메뉴 · 소리 목록이 #chatWindow 안(클릭 통과).
   [실행] app.js · chat-window.js · desk-companion-prototype.html 이 있는 폴더에서(chat-notify-*.mp3 는 있으면 본다). */
'use strict';
const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const fs = require('fs');
/* 💬 대화창 배선(🔔 알림음 메뉴 연결 · 저장값 반영)은 parts/chat/chat-window.js 로 옮겼다(앱 FSD 14번) — 렌더러 쪽 한 벌 = app.js + 그 파일.
   ⚠️ 그 파일이 없으면 «못 찾음» 으로 멈춘다 — app.js 만 보고 빨개지거나 초록인 척하지 않게. */
let CW = null; try{ CW = fs.readFileSync('chat-window.js', 'utf8'); }catch(_){ console.log('  ? 원본 못 찾음 — chat-window.js'); process.exit(2); }
const SRC  = _joinRenderer(fs.readFileSync('app.js', 'utf8')) + '\n' + CW;
const HTML = fs.readFileSync('desk-companion-prototype.html', 'utf8');

let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const grabFn = (name) => { const i = SRC.indexOf('function ' + name + '('); if(i < 0) return ''; let k = SRC.indexOf('{', i), d = 0; for(; k < SRC.length; k++){ if(SRC[k] === '{') d++; else if(SRC[k] === '}' && --d === 0) return SRC.slice(i, k + 1); } return ''; };
const grabConst = (name) => { const m = new RegExp('const ' + name + '\\s*=\\s*[^;]*;').exec(SRC); return m ? m[0] : ''; };

say('── 1. 상태 · 게이트 (실행)');
{
  const listM = /const CHAT_SFX_LIST = \[[\s\S]*?\];/.exec(SRC);
  const consts = ['CHAT_SFX_ON_KEY','CHAT_SFX_ID_KEY','CHAT_SFX_DEFAULT_ON','CHAT_SFX_DEFAULT_ID','CHAT_SFX_GAP_MS'].map(grabConst);
  const fns = ['_chatSfxOfficeLock','_chatSfxOn','_chatSfxId','_setChatSfxOn','_setChatSfxId','_applyChatSfxUI','_chatSfxPreview','_chatWinOpen','_chatNotifyIncoming'].map(grabFn);
  chk(!!listM && consts.every(Boolean) && fns.every(Boolean), '상수·함수가 전부 있다');
  if(!(listM && consts.every(Boolean) && fns.every(Boolean))){ say('  · 함수가 없어 실행 판정을 건너뜀'); }
  else {
  const env = { store:{}, played:[], focus:true, open:true, active:'input', now:1000,
    items:[1,2,3].map(n => ({ dataset:{ sfx:String(n) }, k:{ textContent:'' } })), tgChk:{ textContent:'' }, note:{ textContent:'' }, office:false, list:{ style:{ display:'' } } };
  const run = new Function('env', `
    const localStorage = { getItem:k => (k in env.store ? env.store[k] : null), setItem:(k,v)=>{ env.store[k]=String(v); } };
    const Date = { now:()=>env.now };
    env.tg = { title:'', cls:new Set(), classList:{ toggle:(c,v)=> v ? env.tg.cls.add(c) : env.tg.cls.delete(c) },
               querySelector:q => q === '.chk' ? env.tgChk : env.note };
    const _og = { get officeMode(){ return env.office; } };
    const ov = { style:{ display: '' }, contains:a => a === 'input' };
    const document = {
      hasFocus:()=>env.focus, get activeElement(){ return env.active; }, body:'body',
      getElementById:id => id==='chatOverlay' ? (ov.style.display = env.open ? 'block' : 'none', ov)
                        : id==='chatSfxToggle' ? env.tg
                        : id==='chatSfxList' ? env.list : null,
      querySelectorAll:()=>env.items.map(it => ({ dataset:it.dataset, querySelector:()=>it.k }))
    };
    ${listM ? listM[0].replace(/srcs:\[[^\]]*\]/g, 'srcs:[]') : ''}
    ${consts.join('\n')}
    let _chatSfxLast = 0;
    const _chatSfxPools = {}; CHAT_SFX_LIST.forEach(x=>{ _chatSfxPools[x.id] = { play:()=>env.played.push(x.id) }; });
    ${fns.join('\n').replace(/!!officeMode/, '!!_og.officeMode')}
    return { _chatSfxOn, _chatSfxId, _setChatSfxOn, _setChatSfxId, _applyChatSfxUI, _chatNotifyIncoming };`);
  const A = run(env);
  chk(A._chatSfxOn() === true && A._chatSfxId() === 1, '처음 쓰는 사람: 켜짐 · 알림음 1');
  env.store['tw.chatSfxId'] = '9';
  chk(A._chatSfxId() === 1, '  목록에 없는 id 가 저장돼 있으면 기본값으로');
  env.open = true; env.focus = true; env.active = 'input'; A._chatNotifyIncoming();
  chk(env.played.length === 0, '★ 대화창이 열려 있고 입력칸에 커서 — 안 울린다');
  env.focus = false; env.active = 'body'; env.now += 1000; A._chatNotifyIncoming();
  chk(env.played.length === 0, '★ 대화창이 열려 있으면 앱 포커스가 없어도 안 울린다');
  env.open = false; env.now += 1000; A._chatNotifyIncoming();
  chk(env.played.length === 1 && env.played[0] === 1, '★ 대화창이 닫혀 있으면 고른 소리(1)가 울린다');
  env.now += 100; A._chatNotifyIncoming();
  chk(env.played.length === 1, '  250ms 안에 또 오면 한 번만');
  env.focus = true; env.active = 'input'; env.now += 1000; A._chatNotifyIncoming();
  chk(env.played.length === 2, '  닫혀 있으면 포커스 상태와 무관하게 울린다');
  env.open = false;
  A._setChatSfxId(3); env.now += 1000; A._chatNotifyIncoming();
  chk(env.played[env.played.length - 1] === 3 && env.store['tw.chatSfxId'] === '3', '★ 고른 소리(알림음 3)로 바뀌고 저장된다');
  chk(env.items.map(i => i.k.textContent).join('') === '○○●', '  메뉴 표시 ○○●');
  A._setChatSfxOn(false); const n = env.played.length; env.now += 1000; A._chatNotifyIncoming();
  chk(env.played.length === n && env.store['tw.chatSfx'] === '0', '★ 꺼짐 — 안 울리고 저장된다');
  chk(env.list.style.display === 'none' && env.tgChk.textContent === '', '★ 꺼짐 — 소리 목록이 사라지고 ✓ 가 빠진다 (시안 B)');
  A._setChatSfxOn(true);
  chk(env.list.style.display === '' && env.tgChk.textContent === '✓', '  켜짐 — 목록이 돌아오고 ✓');
  env.office = true; A._applyChatSfxUI(); const m = env.played.length; env.open = false; env.now += 1000; A._chatNotifyIncoming();
  chk(env.tgChk.textContent === '' && env.list.style.display === 'none' && env.tg.cls.has('locked') && env.note.textContent === '회사원 모드',
      '★ 🏢 회사원 모드 — «꺼짐» 으로 보인다(✓ 없음 · 목록 숨김 · 흐림 · «회사원 모드»)');
  chk(env.played.length === m && env.store['tw.chatSfx'] === '1', '★ 🏢 울리지 않고, 저장값(켜짐)은 그대로다');
  env.office = false; A._applyChatSfxUI();
  chk(env.tgChk.textContent === '✓' && !env.tg.cls.has('locked') && env.note.textContent === '', '  🏢 모드를 끄면 원래 선택(켜짐)으로 돌아온다');
  }
}

say('── 3-2. 워킹룸 받은 이모티콘 소리 (실행)');
{
  /* 😊 이모티콘 창의 🔔/🔕 — 처음 꺼짐 · 켜면 채팅 알림음도 켬 · 채팅 알림음을 끄면 같이 꺼짐 · 소리는 1 고정 · 회사원 모드 · 간격 */
  const need = ['_chatSfxOfficeLock','_chatSfxOn','_chatSfxId','_setChatSfxOn','_chatSfxPreview','_demojiSfxOn','_setDemojiSfxOn','_demojiNotifyIncoming'];
  const mk = (src) => {
    const g = (n) => { const i = src.indexOf('function ' + n + '('); if(i < 0) return ''; let k = src.indexOf('{', i), d = 0; for(; k < src.length; k++){ if(src[k] === '{') d++; else if(src[k] === '}' && --d === 0) return src.slice(i, k + 1); } return ''; };
    const fns = need.map(g);
    const keyM = /const DEMOJI_SFX_ON_KEY = '[^']+';/.exec(src), idM = /const DEMOJI_SFX_ID = \d+;/.exec(src);
    if(!fns.every(Boolean) || !keyM || !idM) return null;
    const env = { store:{}, played:[], now:1000, office:false };
    const A = new Function('env', `
      const localStorage = { getItem:k => (k in env.store ? env.store[k] : null), setItem:(k,v)=>{ env.store[k]=String(v); } };
      const Date = { now:()=>env.now };
      const document = { getElementById:()=>null, querySelectorAll:()=>[] };
      const _og = { get officeMode(){ return env.office; } };   // 옮기기 전 글은 officeMode 를 값으로 읽는다(1절과 같은 처리)
      const _applyChatSfxUI = () => {};
      ${['CHAT_SFX_ON_KEY','CHAT_SFX_ID_KEY','CHAT_SFX_DEFAULT_ON','CHAT_SFX_DEFAULT_ID','CHAT_SFX_GAP_MS'].map(grabConst).join('\n')}
      const CHAT_SFX_LIST = [{id:1},{id:2},{id:3}];
      ${keyM[0]} ${idM[0]}
      let _chatSfxLast = 0;
      const _chatSfxPools = {}; CHAT_SFX_LIST.forEach(x=>{ _chatSfxPools[x.id] = { play:()=>env.played.push(x.id) }; });
      ${fns.join('\n').replace(/!!officeMode/, '!!_og.officeMode')}
      return { _demojiSfxOn, _setDemojiSfxOn, _demojiNotifyIncoming, _chatSfxOn, _setChatSfxOn };`)(env);
    return { A, env };
  };
  const run = (src) => {
    const m = mk(src); if(!m) return null;
    const { A, env } = m, r = {};
    A._demojiNotifyIncoming();
    r.defOff = !A._demojiSfxOn() && env.played.length === 0;
    A._setChatSfxOn(false); A._setDemojiSfxOn(true);
    r.onTurnsChat = A._demojiSfxOn() && A._chatSfxOn() && env.store['tw.chatSfx'] === '1';
    env.store['tw.chatSfxId'] = '3'; env.now += 1000; A._demojiNotifyIncoming();
    r.sound1 = env.played.length === 1 && env.played[0] === 1;
    env.now += 100; A._demojiNotifyIncoming();
    r.gap = env.played.length === 1;
    env.office = true; env.now += 1000; A._demojiNotifyIncoming();
    r.office = env.played.length === 1; env.office = false;
    A._setDemojiSfxOn(false);
    r.offKeepsChat = !A._demojiSfxOn() && A._chatSfxOn();
    A._setDemojiSfxOn(true); A._setChatSfxOn(false);
    r.chatOffOff = !A._demojiSfxOn() && env.store['tw.demojiSfx'] === '0';
    A._setChatSfxOn(true);
    r.chatBackStaysOff = !A._demojiSfxOn();
    return r;
  };
  const R = run(SRC);
  chk(!!R, '상수 · 함수가 전부 있다(DEMOJI_SFX_ON_KEY · DEMOJI_SFX_ID · _demojiSfxOn · _setDemojiSfxOn · _demojiNotifyIncoming)');
  if(R){
    chk(R.defOff, '★ 처음엔 꺼짐 — 이모티콘이 와도 안 울린다');
    chk(R.onTurnsChat, '★ 켜면 채팅 알림음도 같이 켜진다');
    chk(R.sound1, '★ 소리는 알림음 1 고정 — 채팅에서 3 을 골라도 1');
    chk(R.gap && R.office, '  연달아 오면 한 번만 · 회사원 모드면 안 울린다');
    chk(R.offKeepsChat, '  끄면 이모티콘 소리만 꺼지고 채팅 알림음은 그대로');
    chk(R.chatOffOff && R.chatBackStaysOff, '★ 채팅 알림음을 끄면 이모티콘 소리도 꺼지고, 채팅을 다시 켜도 저절로 켜지지 않는다');
    const b1 = run(SRC.replace("  if(on && !_chatSfxOn()) _setChatSfxOn(true);\n", ''));
    chk(!!b1 && !b1.onTurnsChat, '  mutation test — 켤 때 채팅 알림음을 안 켜면 빨강');
    const b2 = run(SRC.replace("_chatSfxPreview(DEMOJI_SFX_ID);", "_chatSfxPreview(_chatSfxId());"));
    chk(!!b2 && !b2.sound1, '  mutation test — 고른 소리를 따라가면 빨강');
    const b3 = run(SRC.replace("  if(!on){ try{ localStorage.setItem(DEMOJI_SFX_ON_KEY, '0'); }catch(_){} }", ''));
    chk(!!b3 && !b3.chatBackStaysOff, '  mutation test — 채팅을 끌 때 이모티콘 소리를 안 끄면 빨강');
  }
}

say('── 4. HTML');
{
  const dd = (HTML.match(/<div class="chat-dropdown" id="chatViewDropdown">[\s\S]*?\n        <\/div>\n      <\/div>/) || [''])[0];
  chk(dd.length > 0, '#chatViewDropdown 을 찾았다');
  const win = HTML.slice(HTML.indexOf('<div id="chatWindow">'), HTML.indexOf('<div class="chat-memberbar">'));
  chk(win.indexOf('id="chatFsSub"') > 0 && win.indexOf('id="chatSfxList"') > 0, '★ 서브메뉴·소리 목록이 #chatWindow 안에 있다 (클릭 통과 화이트리스트)');
}

say(`\n결과: ${pass} 통과 · ${fail} 실패`);
process.exit(fail ? 1 : 0);
