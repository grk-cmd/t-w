/* ═══ 📊 sim-focus-show.js — 오늘 기록 전시 (2026-09-23 · handoff-2026-09-21-features §3 · 🕒 를 눌러 켜고 끔) ═══════════
   [무엇을 지키나] 포커스 기록창 첫 줄 🕒(#focusLogShowClock)를 누르면 방에 «🕒 오늘 H:MM» 를 보여준다.
   ・2절: 값 — 초 없음(H:MM) · 이모지 칸 비움(캐릭터 앞에 안 뜨게) · 12자 · 회사원 모드 = null · 1분에 한 번 · 거둘 때는 바로.
   ・3절: 배관 · _statusOut 이 userStatus 'custom' + customStatus 로 · 상태가 있으면 상태가 이긴다.
   [실행] app.js 가 있는 폴더에서. */
'use strict';
const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const fs = require('fs');
const SRC  = _joinRenderer(fs.readFileSync('app.js', 'utf8'));

let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const grabFn = (name) => { const i = SRC.indexOf('function ' + name + '('); if(i < 0) return ''; let k = SRC.indexOf('{', i), d = 0; for(; k < SRC.length; k++){ if(SRC[k] === '{') d++; else if(SRC[k] === '}' && --d === 0) return SRC.slice(i, k + 1); } return ''; };

say('── 2. 값');
const env = { officeMode: false, now: 1e9, sec: 0, sent: [] };
const T = new Function('env', `
  let focusShowOn = false, _focusShowSentAt = 0, _focusShowSent = null;
  const FOCUS_SHOW_MS = 60 * 1000;
  const Date = { now: () => env.now };
  const _rolloverFocusToday = () => env.sec;
  const Presence = { setFocusShow: (c) => env.sent.push(c) };
  ${grabFn('_focusShowText')}
  ${grabFn('_focusShowConf').replace('typeof officeMode', "typeof env.officeMode").replace(/&& officeMode\)/, '&& env.officeMode)')}
  ${grabFn('_focusShowPush')}
  return { set:(v)=>{ focusShowOn=v; }, text:_focusShowText, conf:_focusShowConf, push:_focusShowPush };
`)(env);
{
  chk(T.text(3*3600 + 20*60 + 41) === '오늘 3:20' && T.text(12*3600 + 5*60) === '오늘 12:05', 'H:MM · 초 없음');
  chk(T.text(99*3600 + 59*60 + 59).length <= 12, '가장 긴 값도 customStatus.text ≤ 12 안');
  chk(T.conf() === null, '꺼짐 → null');
  T.set(true); env.sec = 3600;
  /* ⚠️ [고침 · 2026-09-23] 이모지 칸은 **비운다** — 넣으면 커스텀 상태 배관을 타고 캐릭터 앞(책상 위)에도 뜬다(제보). */
  chk(T.conf() && T.conf().emo === '' && T.conf().text === '오늘 1:00', '켜짐 → {이모지 없음, 오늘 1:00}');
  env.officeMode = true; chk(T.conf() === null, '회사원 모드 → null(보내지 않음)'); env.officeMode = false;
  T.push(true); chk(env.sent.length === 1 && env.sent[0].text === '오늘 1:00', '켜는 순간 바로 보냄');
  env.sec = 3600 + 120; env.now += 20 * 1000; T.push(false);
  chk(env.sent.length === 1, '1분 안에는 값이 바뀌어도 안 보냄');
  env.now += 60 * 1000; T.push(false);
  chk(env.sent.length === 2 && env.sent[1].text === '오늘 1:02', '1분이 지나면 새 값(요청 · 처음엔 5분)');
  env.officeMode = true; T.push(false);
  chk(env.sent.length === 3 && env.sent[2] === null, '거둘 때(회사원 모드)는 1분을 안 기다림');
  T.push(false); chk(env.sent.length === 3, '이미 거둔 뒤에는 다시 안 보냄');
}

say('── 3. 배관');
{
  /* 📱 폰 켜짐 갈래는 sim-mobile-focus 가 본다 — 여기선 꺼짐(앱 코드는 typeof 가드 없이 _mobileOn() 을 바로 부른다 · 개정 238) */
  const out = new Function('u', 'f', 'c', 'let myUserStatus=u, myFocusShow=f, myCustomStatus=c; const _mobileOn=()=>false;' + grabFn('_statusOut') + ' return _statusOut();');
  const F = { emo: '🕒', text: '오늘 3:20' }, C = { emo: '✨', text: '마감 중' };
  let r = out(null, F, C); chk(r.userStatus === 'custom' && r.customStatus === F, '상태 없음 → 기록');
  r = out('custom', F, C); chk(r.userStatus === 'custom' && r.customStatus === C, '커스텀 상태 켜짐 → 그 문구가 이긴다');
  r = out('away', F, C); chk(r.userStatus === 'away', '자리비움 등 다른 상태도 이긴다');
  r = out(null, null, C); chk(r.userStatus === null && r.customStatus === C, '꺼짐 → 예전 그대로');
}

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
