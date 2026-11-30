/* ═══ 🎁 sim-mallang-sent.js — 보낸 말랑이 확인(B-1015-1) ═══════════════════════════════
   ・1절: 규칙(mallang-sent.js) — 기록 모양 씻기 · 최근 순서 · 30개 넘는 옛 기록 · 같은 친구에게 같은 그림을 보낸 적 · mutation test
   ・2절: 0.13 통로 — firebase-init.js 에 보낸 말랑이 통로가 없다(서버 이관 대기). 옛 0.12 규칙 users/$uid/mallangSent 를 굴리던 줄은 #1221 에서 걷었다(규칙 파일은 참고로 남아 있다)
   ・보내기 화면(«보냄» 표시 · 다시 보낼 때 묻기)과 선물함 «보낸 선물» 서브탭은 0.13 합치기에서 걷었다 — 서버가 보낸 기록을 받으면(#1103) 화면과 그 시험을 되살린다
   [실행] node checks/run.js mallang-sent */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const find = (names) => { for(const d of [__dirname, process.cwd()]) for(const n of names){ const p = path.join(d, n); if(fs.existsSync(p)) return p; } return null; };
const read = (names) => { const p = find(names); return p ? fs.readFileSync(p, 'utf8') : null; };
const P_MS = find(['mallang-sent.js', 'parts/myhome/mallang-sent.js']);
const SRC = {
  mallang: read(['mallang.js', 'parts/myhome/mallang.js']), inbox: read(['myhome-inbox.js', 'parts/myhome/myhome-inbox.js']),
  fb: read(['firebase-init.js', 'parts/firebase-init.js']),
  html: read(['desk-companion-prototype.html']),
};
if(!P_MS || Object.values(SRC).some(v => v == null)){ say('  ? 원본 못 찾음 — mallang-sent.js · ' + Object.keys(SRC).filter(k => SRC[k] == null).join(' · ')); process.exit(2); }
const MS = require(P_MS);
const MS_SRC = fs.readFileSync(P_MS, 'utf8');
const ST = 'https://firebasestorage.googleapis.com/v0/b/x/o/';
const U = 'uabcdef1234';

say('── 1. 규칙');
chk(JSON.stringify(MS.record({ to: U, toName: '  민트 ', src: ST + 'a', img: ST + 'g', ts: 5, msg: ' 안녕 ' })) === JSON.stringify({ to: U, src: ST + 'a', ts: 5, toName: '민트', img: ST + 'g', msg: '안녕' }),
  '기록 모양 — to · src · ts + 이름 · 그림 · 메시지(앞뒤 빈칸 뗌)');
chk(MS.record({ to: 'evil', src: ST + 'a', ts: 5 }) === null && MS.record({ to: U, src: 'https://evil.com/a.png', ts: 5 }) === null && MS.record({ to: U, src: ST + 'a', ts: 0 }) === null
  && !('img' in MS.record({ to: U, src: ST + 'a', img: 'data:x', ts: 1 })), '★ 친구 코드 · 그림 주소(Storage 만) · 시각이 안 맞으면 남기지 않는다 — 사본 주소가 이상하면 그림만 뺀다');
chk(MS.record({ to: U, src: ST, ts: 1, toName: 'x'.repeat(30), msg: 'y'.repeat(80) }).toName.length === 20 && MS.record({ to: U, src: ST, ts: 1, msg: 'y'.repeat(80) }).msg.length === 50, '이름 20자 · 메시지 50자(서버 규칙과 같다)');
const many = {}; for(let i = 1; i <= 33; i++) many['g' + i] = { to: U, src: ST + (i % 3), ts: i };
many.bad = { to: 'x' };
chk(MS.list(many).length === 33 && MS.list(many)[0].id === 'g33' && MS.list(null).length === 0, '최근 것부터 · 깨진 줄은 뺀다 · 없음은 빈 목록');
chk(JSON.stringify(MS.overflow(many)) === '["g3","g2","g1"]' && MS.overflow({}).length === 0 && MS.SENT_MAX === 30, '★ 30개를 넘는 옛 기록 셋 — 보낸 뒤 지울 것');
chk(MS.lastTo(many, U, ST + '1').id === 'g31' && MS.lastTo(many, 'uzzzzzzzz9', ST + '1') === null && MS.lastTo(null, U, ST + '1') === null && MS.lastTo(many, U, '') === null,
  '★ 같은 친구 · 같은 그림의 가장 최근 기록 · 다른 친구 · 못 읽음(null)은 없음');
{ const broke = MS_SRC.replace('return list(obj).find(r => r.to === to && r.src === src) || null;', 'return list(obj).find(r => r.src === src) || null;');
  const m = { exports: {} }; new Function('module', 'window', broke)(m, undefined);
  chk(broke !== MS_SRC && m.exports.lastTo(many, 'uzzzzzzzz9', ST + '1') !== null, '  mutation test — 친구를 안 가르면 다른 친구에게 보낸 그림도 «보냄» 이 된다'); }

say('── 2. 0.13 통로');
{
  chk(!/MallangSent/.test(SRC.fb) && !/firebaseAPI\.(get|add)MallangSent/.test(SRC.mallang + SRC.inbox), 'firebase-init.js 에 보낸 말랑이 통로가 없고(0.13) · 말랑이 · 수령함이 그 통로를 부르지 않는다(서버 이관 대기)');
}

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
