/* sim-friend-groups.js — 👥 마이홈 친구 목록 묶음 나누기(friend-groups.js — ⭐ 즐겨찾기 · 온라인 · 오프라인)
   실행:  node sim-friend-groups.js   (러너 스테이징 또는 저장소 루트에서)
   ★ 왜 이 검사가 있는가 — 즐겨찾기한 친구는 접속 상태와 상관없이 맨 위 «⭐ 즐겨찾기» 묶음에만 있어야 한다(사용자 결정 12-10).
     favorite 이 모름(필드 없음)이면 즐겨찾기로 치지 않는다.
   ・1절: 순수 함수 입력 → 출력 · 경계값(빈 값 · null · 모르는 친구 · 이름 없음) · 받은 값을 고치지 않는다
   ・2절: mutation test */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, 'checks/' + f, path.basename(f)]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const MOD = read('myhome/friend-groups.js');
if (!MOD) { say('  ? 원본 못 찾음: friend-groups.js'); process.exit(2); }
const J = JSON.stringify;
const load = (src) => { const win = {}; new Function('window', 'module', src)(win, undefined); return win; };

const FR = () => ({
  a: { name: '다람', online: true, favorite: true },
  b: { name: '가람', online: false, favorite: true },
  c: { name: '나비', online: true, favorite: false },
  d: { name: '라온', online: false },                 // favorite 모름 — 즐겨찾기 아님
  e: { name: '마루', online: true },
  f: { name: '바다', online: false, favorite: 'true' }, // 문자열은 참이 아니다
});

function judge(mod){
  const r = {};
  try {
    const win = load(mod), G = win.TwFriendGroups;
    r.only = Object.keys(win).join() === 'TwFriendGroups';
    r.consts = J(G.LABEL) === J({ fav: '⭐ 즐겨찾기', on: '온라인', off: '오프라인' }) && Object.isFrozen(G.LABEL) && Object.isFrozen(G);
    const fr = FR(), before = J(fr), ids = Object.keys(fr), idsBefore = J(ids);
    const gs = G.groupsOf(ids, (id) => fr[id]);
    r.shape = J(gs.map(g => g.key)) === J(['fav', 'on', 'off']) && J(gs.map(g => g.label)) === J(['⭐ 즐겨찾기', '온라인', '오프라인']);
    r.fav = J(gs[0].ids) === J(['b', 'a']);              // 접속 상태와 상관없이 · 이름 차례(가람 · 다람)
    r.on = J(gs[1].ids) === J(['c', 'e']);               // 즐겨찾기는 빠진다
    r.off = J(gs[2].ids) === J(['d', 'f']);              // 모름 · 참이 아닌 값은 즐겨찾기 아님
    r.pure = J(fr) === before && J(ids) === idsBefore;
    const empty = G.groupsOf([], () => null), nul = G.groupsOf(null, () => null);
    r.empty = [empty, nul].every(x => x.length === 3 && x.every(g => g.ids.length === 0));
    const un = G.groupsOf(['z', 'a'], (id) => fr[id]);   // 모르는 친구(get → undefined)는 오프라인 · 이름 '' 이 먼저
    r.unknown = J(un.map(g => g.ids)) === J([['a'], [], ['z']]);
  } catch (e) { r.err = e.message; }
  return r;
}

say('── 1. 묶음 나누기');
const R = judge(MOD);
if (R.err) chk(false, '불러오다 멈춤 — ' + R.err);
chk(R.only, 'window 에 TwFriendGroups 하나만 건다');
chk(R.consts, '묶음 이름 · 얼린 표');
chk(R.shape, '늘 세 묶음 · ⭐ 즐겨찾기 → 온라인 → 오프라인 차례');
chk(R.fav, '즐겨찾기는 접속 상태와 상관없이 맨 위 묶음 · 이름 차례');
chk(R.on, '온라인 묶음엔 즐겨찾기가 빠진다');
chk(R.off, 'favorite 모름 · 참(true)이 아닌 값은 즐겨찾기로 치지 않는다');
chk(R.empty, '빈 목록 · null — 세 묶음 모두 비어 있음(멈추지 않음)');
chk(R.unknown, '모르는 친구(칸 없음)는 오프라인 · 이름 없으면 빈 이름으로 차례');
chk(R.pure, '받은 값(목록 · 친구 칸)을 고치지 않는다');

say('── 2. mutation test');
const BREAKS = [
  ['if(f.favorite === true) fav.push(id);', 'if(f.favorite) fav.push(id);', '참이 아닌 값도 즐겨찾기로', 'off'],
  ['if(f.favorite === true) fav.push(id);\n    else if', 'if(f.favorite === true) fav.push(id);\n    if', '즐겨찾기가 온라인에도 또 나옴', 'on'],
  ["{ key: 'fav', label: LABEL.fav, ids: fav },\n    { key: 'on', label: LABEL.on, ids: on },", "{ key: 'on', label: LABEL.on, ids: on },\n    { key: 'fav', label: LABEL.fav, ids: fav },", '즐겨찾기 묶음이 맨 위가 아님', 'shape'],
  ['list.sort(', 'list.slice(', '이름 차례로 안 둠', 'fav'],
  ['const list = Array.isArray(ids) ? ids.slice() : [];', 'const list = ids || [];', '받은 목록을 그대로 정렬해 바꿈', 'pure'],
  ['const LABEL = Object.freeze(', 'const LABEL = (', '묶음 이름을 바꿀 수 있음', 'consts'],
];
const missed = [];
for (const [from, to, what, key] of BREAKS) {
  if (MOD.indexOf(from) < 0) { chk(false, '깨 볼 글을 못 찾음 — ' + what); continue; }
  const r = judge(MOD.split(from).join(to));
  if (!(!!r.err || r[key] === false)) missed.push(what);
}
chk(!missed.length, 'mutation test ' + BREAKS.length + '가지를 다 잡는다' + (missed.length ? ' — 못 잡음: ' + missed.join(' · ') : ''));

say('\n통과 ' + pass + ' · 실패 ' + fail);
process.exit(fail ? 1 : 0);
