/* sim-chat-copy.js — 📋 대화창 드래그 · 복사 검사
   실행:  node sim-chat-copy.js   (chat-copy.js · app.js · desk-companion-prototype.html 과 같은 폴더에서)

   ★ 왜 이 검사가 있는가 — 조용히 깨지는 자리가 셋이다.
     ① _renderChatLog 는 업데이트마다 innerHTML 로 **통째로 다시 그린다.** 선택만 풀어 주면 고르는 도중
        메시지 하나에 선택이 날아간다 → 고르는 중엔 그리기를 미뤄야 한다(칩으로 알림).
     ② 이모티콘 생략을 DOM(img) 기준으로 하면 렌더링이 바뀔 때 깨진다 → 원문 마커 기준이어야 한다.
     ③ mac 은 frame:false 창이라 기본 편집 메뉴가 없어 Cmd+C 가 안 먹는다 → 키를 직접 받아야 한다.

   ★ 무엇을 보는가
     §1 chat-copy.js 를 실제로 돌린다 — 형식 · 이모티콘 생략 · 빈 줄 빼기 · 링크 원문
     §2 HTML: 칩/메뉴/토스트가 #chatWindow 안(body 로 빼면 run 모드에서 클릭이 뚫린다)
     §3 app.js: 새 메시지 칩 자리(_chatChipRefresh 를 떼어 돌린다) · mutation test */
'use strict';
globalThis.TwPersonName = require([__dirname, process.cwd()].flatMap(d => ['person-name.js', 'parts/shared/person-name.js', 'app/parts/shared/person-name.js'].map(p => require('path').join(d, p))).find(p => require('fs').existsSync(p)));   // 🏷️ 모듈이 부르는 이름 그리기(이름 없음 → «이름 없음») — 진짜 파일
const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const fs = require('fs');
const say = console.log;
let fail = 0;
const chk = (ok, msg) => { if (!ok) fail++; say((ok ? '  ✓ ' : '  ✗ ') + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const CC = read('chat-copy.js'), APP = _joinRenderer(read('app.js')), HTML = read('desk-companion-prototype.html');
if (!CC || !APP || !HTML) { say('  ? 원본 못 찾음 — chat-copy.js · app.js · desk-companion-prototype.html'); process.exit(2); }

/* ── §1 ── */
say('§1 복사 형식 (chat-copy.js 실행)');
const mod = { exports: {} };
new Function('module', 'window', CC)(mod, undefined);
const C = mod.exports;
chk(typeof C.textFor === 'function' && typeof C.lineFor === 'function', 'textFor · lineFor 가 있다');
const msgs = [
  { name: '철수', text: '안녕하세요', ts: 1 },
  { name: '영희', text: '[emoji:https://x/a.png][demoji:d01]', ts: 2 },
  { name: '영희', text: '좋아요 [emoji:https://x/b.png] 진짜로', ts: 3 },
  { name: '민수', text: '여기 https://example.com/a?b=1 봐', ts: 4 },
  { name: '민수', text: '[dice:5]', ts: 5 },
];
const out = C.textFor(msgs);
const lines = out.split('\n');
chk(lines[0] === '철수: 안녕하세요', '한 메시지 = 한 줄 「이름: 내용」 (' + lines[0] + ')');
chk(!/\d{1,2}:\d{2}/.test(lines[0]), '시각은 넣지 않는다');
chk(!lines.some(l => l.startsWith('영희: ') && l.trim() === '영희:') && lines.length === 4, '이모티콘만 있던 줄은 통째로 빠진다 (' + lines.length + '줄)');
chk(lines[1] === '영희: 좋아요 진짜로', '이모티콘 마커는 생략, 빈칸은 하나로 (' + lines[1] + ')');
chk(lines[2] === '민수: 여기 https://example.com/a?b=1 봐', '링크는 원문 URL 그대로');
chk(!/\[(?:emoji|demoji):/.test(out), '결과에 [emoji:…] · [demoji:…] 가 남지 않는다');
chk(C.lineFor({ name: 'a', text: '   ' }) === null && C.lineFor(null) === null, '빈 내용 · 없는 메시지는 null');
chk(C.lineFor({ name: null, text: '안녕' }) === '이름 없음: 안녕' && C.lineFor({ name: '', text: '안녕' }) === '이름 없음: 안녕' && C.lineFor({ name: '알 수 없음', text: '안녕' }) === '알 수 없음: 안녕', '★ 이름 없는 글쓴이(null · 빈 글)는 «이름 없음» · 서버가 모르는 사람은 «알 수 없음» 그대로');
chk(String(C.EMOJI_RE) === String(/\[(?:emoji|demoji):[^\]]*\]/g), '마커 정규식이 사양과 같다');

/* ── §2 ── */
say('§2 HTML: 창 안 요소(클릭 통과)');
const winBlock = HTML.slice(HTML.indexOf('<div id="chatWindow">'), HTML.indexOf('<div id="chatDelOv">'));
for (const id of ['chatNewChip', 'chatCopyToast', 'chatCtx'])
  chk(winBlock.includes('id="' + id + '"'), '#' + id + ' 가 #chatWindow 안에 있다 (body 로 빼면 run 모드에서 클릭이 뚫린다)');

/* ── §3 ── */
say('§3 app.js: 새 메시지 칩 자리(실행)');
/* 칩 자리 — 실제로 돌린다: 대화 칸이 .chat-msgbox 안이라 칸의 offsetTop 은 상자 기준이다(창 기준이 아님) */
{
  const src = (APP.match(/function _chatChipRefresh\(\)\{[\s\S]*?\n\}/) || [''])[0];
  const run = (src2) => {
    const chip = { style: {}, textContent: '', classList: { toggle(){} } };
    const msgbox = { offsetTop: 100, offsetHeight: 237 };
    const box = { offsetTop: 0, offsetHeight: 237, parentElement: msgbox };
    const win = { clientHeight: 420 };
    const els = { chatNewChip: chip, chatMessages: box, chatWindow: win };
    const f = new Function('document', '_chatHeldOn', '_chatHeldN', src2 + '; return _chatChipRefresh;')({ getElementById: (id) => els[id] || null }, true, 2);
    f(); return chip.style.bottom;
  };
  chk(src.length > 0 && run(src) === '91px', '★ 새 메시지 칩은 대화 칸(상자 안) 아래에 붙는다 — 창 420 · 칸 아래 337 → bottom 91px (지금: ' + (src ? run(src) : '함수 없음') + ')');
  const bad = src.replace('holder.offsetTop + holder.offsetHeight', 'box.offsetTop + box.offsetHeight');
  chk(bad !== src && run(bad) !== '91px', '  mutation test — 상자를 안 거치고 칸의 offsetTop 만 쓰면 빨강(칩이 위로 뜬다)');
}

say('');
say(fail ? '문제 ' + fail + '건' : '전부 통과 ✅ — 고르는 동안 선택이 유지되고, 복사는 원문 기준 「이름: 내용」 이다');
process.exit(fail ? 1 : 0);
