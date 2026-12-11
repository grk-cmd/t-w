/* sim-account-store.js — 🗂️ 계정별 로컬 칸(shared/account-store.js) 검사 (#582)
   ・1절: 키 표 — 기기 공용 / 계정별이 겹치지 않음 · 옮긴 키는 계정별 표 안 · 접두사
   ・1c절: 계정 칸으로 옮긴 키(MOVED_KEYS · 접두)를 PC 칸으로 직접 만지는 모듈이 없다(파일 전체 린트) · mutation test
   ・1d절: 계정 칸(· 그 위 JSON 칸)에 넘기는 이름은 계정 키다 · 키를 못 알아낸 부르기도 빨강(파일 전체 린트) · mutation test
   ・2절: 칸 — 계정 A / B 가 안 섞임 · 계정이 바뀌면 같은 코드로 다른 칸 · 지우기도 제 칸만
   ・3절: 로그인 전(코드 없음 · 모양 밖) — 읽기 null · 쓰기 false · 저장소에 아무것도 안 씀
   ・4절: 기기 공용 키 · 모르는 키는 던진다(계정과 무관 — 계정 칸에 안 들어간다)
   ・5절: migrateLegacy — 한 번만 · 이미 있는 값 안 덮음 · 코드 없으면 PC 칸 그대로 · 못 쓰면 옛 칸 보존 · 나중에 더해진 키만 새로
   ・6절: 옮겨 쓰는 모듈: 포커스 누적(focus-total.js 실물)이 계정마다 따로 · 6b절 확인 전 주인 모듈 · 6d절 옮긴 키가 계정 칸으로 이어짐
   ・6c절: migrateLegacy 를 부르는 곳 — 부팅 때 읽는 모듈보다 먼저(코드 없으면 안 함) · 로그아웃은 올리기 앞 · 플레이리스트 마지막 올리기 뒤 지우기
   (모듈마다 localStorage 를 직접 안 부르는지 · app.js 배선 · html 차례를 글자로 보던 줄은 #1221 에서 걷었다 · 싣기는 smoke.js 가 본다)
   ・8절: mutation test */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0, quiet = false, qfail = 0;
const say = (s) => { if(!quiet) console.log(s); };
const chk = (ok, msg) => { if(quiet){ if(!ok) qfail++; return; } ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const pick = (names) => names.map(read).find((v) => v != null);
const at = (f, dir) => [f, 'parts/' + dir + '/' + f, 'app/parts/' + dir + '/' + f];
const SRC0 = {
  SETTINGS: pick(at('settings-panel.js', 'launcher')),
  STORE: pick(at('account-store.js', 'shared')),
  TOTAL: pick(at('focus-total.js', 'focus')),
  LEVEL: pick(at('focus-level.js', 'focus')),
  SHARE: pick(at('focus-share.js', 'focus')),
  MHD: pick(at('myhome-desktop.js', 'myhome')),
  ACC: pick(at('account.js', 'account')),
  LEAVE: pick(at('leave-flush.js', 'shared')),
  APP: pick(['app.js', 'parts/app.js', 'app/parts/app.js']),
  CHARCODE: pick(at('char-code.js', 'character')),
  JSONSTORE: pick(at('json-store.js', 'shared')),
};
for(const k of Object.keys(SRC0)) if(!SRC0[k]){ console.log('  ? 원본 못 찾음 — ' + k); process.exit(2); }

const mem = () => {
  const o = {};
  return { o, getItem: (k) => (k in o ? o[k] : null), setItem: (k, v) => { o[k] = String(v); }, removeItem: (k) => { delete o[k]; },
    get length(){ return Object.keys(o).length; }, key: (i) => (Object.keys(o)[i] === undefined ? null : Object.keys(o)[i]) };   // Storage 처럼 length · key(i)
};
const A = 'uaaaaaaaa1', B = 'ubbbbbbbb2';
const load = (src) => { const w = {}; new Function('window', 'module', src)(w, undefined); return w.TwAccountStore; };

async function judge(S){
  let M = null;
  try{ M = load(S.STORE); }catch(e){ chk(false, '싣다 던짐 — ' + e.message); return; }
  if(!M || typeof M.createAccountStore !== 'function'){ chk(false, 'window.TwAccountStore.createAccountStore 가 없다'); return; }
  const mk = (st, codeRef, lock, closed) => {
    const s0 = M.createAccountStore({ storage: st, getAccountCode: () => codeRef.v, isWriteLocked: () => !!(lock && lock.v), notifyError: () => {} });
    if(closed) return s0;
    /* 계정 확인을 통과해 열린 뒤(app-boot)와 같게 — 이 검사들은 코드를 바꿔 가며 쓰므로 부를 때마다 지금 코드로 연다 */
    const op = () => { const w0 = console.warn; console.warn = () => {}; const keep = codeRef.v; if(!keep) codeRef.v = A; s0.open(codeRef.v); codeRef.v = keep; console.warn = w0; };   // 코드가 아직 없는 PC 도 «연 뒤» 모양으로(코드 없음은 열림과 별개로 거절돼야 한다)
    return Object.assign({}, s0, { get: (k) => { op(); return s0.get(k); }, set: (k, v) => { op(); return s0.set(k, v); }, remove: (k) => { op(); return s0.remove(k); } });
  };

  say('── 1. 키 표');
  {
    const dup = M.ACCOUNT_KEYS.filter((k) => M.DEVICE_KEYS.includes(k));
    chk(!dup.length, '기기 공용 표와 계정별 표가 겹치지 않는다' + (dup.length ? ' — ' + dup.join(' · ') : ''));
    chk(new Set(M.ACCOUNT_KEYS).size === M.ACCOUNT_KEYS.length && new Set(M.DEVICE_KEYS).size === M.DEVICE_KEYS.length, '표 안에 같은 이름이 두 번 없다');
    chk(M.MOVED_KEYS.every((k) => M.ACCOUNT_KEYS.includes(k)), '옮긴 키(MOVED_KEYS)는 모두 계정별 표 안에 있다');
    chk(!M.ACCOUNT_KEYS.includes('tw.bookmarks') && !M.DEVICE_KEYS.includes('tw.bookmarks') && !M.isAccountKey('tw.bookmarks') && M.isAccountKey('tw.mhGbLastRead:u1'), 'tw.bookmarks 는 어느 표에도 없다(서버가 원본 — 첫 실행 단계가 지움) · tw.mhGbLastRead:* 는 계정 키로 남는다');
    const bad = M.ACCOUNT_KEYS.concat(M.DEVICE_KEYS).filter((k) => !/^(tw[._]|deskFriends\.)/.test(k));
    chk(!bad.length, '이름이 tw. / tw_ / 옛 deskFriends. 로 시작한다' + (bad.length ? ' — ' + bad.join(' · ') : ''));
    chk(['tw.focusTodaySec', 'tw.focusTodayDate', 'tw.advZ.v2'].every((k) => M.MOVED_KEYS.includes(k)), '#582 의 포커스 오늘치 · 바탕화면 키가 옮긴 표에 있다');
    chk(['tw.pomo', 'tw.pomoRun'].every((k) => M.MOVED_KEYS.includes(k)), '★ 뽀모도로 설정 · 진행(tw.pomo · tw.pomoRun)이 옮긴 표에 있다 — 0.12 에서 올라온 PC 값이 계정 칸으로 간다(D5-6)');
    chk(M.MOVED_KEYS.includes('tw.mobileKey'), '★ 폰 연결 키(tw.mobileKey)가 옮긴 표에 있다 — 0.12 에서 올라온 PC 값({ u, k })이 계정 칸으로 간다(D5-5)');
    const GONE = ['tw.focusTotalSec', 'tw.focusSyncedSec', 'tw.starColor', 'tw.danceNotified', 'tw.danceNotifiedFix', 'tw.ideskNotified'];
    chk(GONE.every((k) => !M.ACCOUNT_KEYS.includes(k) && !M.MOVED_KEYS.includes(k) && !M.DEVICE_KEYS.includes(k)), '★ 서버가 원본이 된 옛 키 여섯(누적 · 마크 · 별 색 · 해금 안내 기록 셋)은 표에 없다 — 첫 실행이 지운다(D5-2)');
    chk(M.ACCOUNT_KEYS.includes('tw.focusPendingSec') && !M.MOVED_KEYS.includes('tw.focusPendingSec'), '★ 못 올린 집중 시간 tw.focusPendingSec 은 계정별 표에 있다(새 키 — 옮길 옛 값은 없다)');
    chk(M.DEVICE_KEYS.includes('tw.deviceId') && M.DEVICE_KEYS.includes('tw.myUserId'), '기기 id · 계정 코드 자리는 기기 공용(계정 칸에 둘 수 없다)');
    /* S-3a — 죽은 이름 걷기 · 기기 몫으로 정정 */
    const PL_DEAD = ['tw.playlist', 'tw.playlistSets', 'tw.playlistTitle', 'tw.playlistBio', 'tw.playlistHomePublic', 'tw.playlistPrivate', 'tw.playlistEditTs', 'tw.playlistBackup'];
    chk(PL_DEAD.every((k) => !M.ACCOUNT_KEYS.includes(k) && !M.DEVICE_KEYS.includes(k) && !M.MOVED_KEYS.includes(k)) && M.ACCOUNT_KEYS.includes('tw.playlistCur') && M.ACCOUNT_KEYS.includes('tw.secretRoomMusic'),
      '★ 플레이리스트 옛 목록 이름 여덟은 표에 없다(서버가 원본 — 첫 실행이 지운다) · 지금 고른 목록 번호(playlistCur) · 시크릿룸 음악은 계정별');
    chk(['tw.demojiSfx', 'tw.firstRun013', 'tw.me'].every((k) => M.DEVICE_KEYS.includes(k) && !M.ACCOUNT_KEYS.includes(k)), '★ 효과음 켜기(demojiSfx) · 첫 실행 끝낸 계정(firstRun013) · 서버 확인 답 사본(me)은 기기 공용 — 계정 칸에 둘 수 없다');
    chk(M.ACCOUNT_KEYS.includes('tw.annivView'), 'tw.annivView(기념일 보기)는 계정별 표에 있다(아직 PC 칸을 읽는다 — 옮김은 S-3c)');
  }

  say('── 1b. 코드에 쓰인 tw. 이름은 모두 분류돼 있다');
  {
    /* 새 키를 쓰는 코드가 «기기 공용 / 계정별 / 접두 / 걷는 옛 키» 어디에도 안 올리면 빨강 — 계정 키가 PC 칸에 몰래 쌓이지 않게 */
    const root = ['app/parts', 'parts', 'apps/desktop/app/parts'].find((d) => { try{ return fs.statSync(d).isDirectory(); }catch(_){ return false; } });
    const files = [];
    (function walk(d){ for(const e of fs.readdirSync(d, { withFileTypes: true })){ const p = d + '/' + e.name; if(e.isDirectory()){ if(e.name !== 'node_modules') walk(p); } else if(/\.(js|html)$/.test(e.name)) files.push(p); } })(root || '.');
    const F = (() => { try{ const w = {}; new Function('window', 'module', pick(at('first-run-013.js', 'account')))(w, undefined); return w.TwFirstRun013; }catch(_){ return null; } })();
    const legacy = F ? [].concat(F.LOGIN_LEGACY_KEYS, F.GACHA_LEGACY_KEYS, F.MALLANG_LEGACY_KEYS, F.MYHOME_LEGACY_KEYS, F.FOCUS_LEGACY_KEYS, [F.CHAL_LEGACY_KEY, F.MALLANG_LEGACY_PREFIX]) : [];
    const closetSrc = pick(at('closet.js', 'character')) || '';
    const closetLegacy = ['tw.charsLinked', 'tw.charsMoveFails'].filter((k) => closetSrc.includes("'" + k + "'"));   // D1 이 지우는 옛 캐릭터 키(closet.js LEGACY_KEY_PREFIXES)
    const OTHER = ['tw.__probe', 'tw.u.', 'tw.recentRooms.'];   // 새 키 쓰기 시험(지움) · 계정 칸 이름 앞 · 이름에 계정 id 가 붙는 최근 방(room/recent-rooms.js — 서버에 안 올림)
    const known = (k) => M.DEVICE_KEYS.includes(k) || M.isAccountKey(k) || M.ACCOUNT_KEY_PREFIXES.some((p) => k.startsWith(p)) || legacy.includes(k) || closetLegacy.includes(k) || OTHER.includes(k);
    const bad = new Set();
    for(const f of files){ const t = fs.readFileSync(f, 'utf8'); for(const m of t.matchAll(/['"`](tw[._][A-Za-z0-9_.:\-]+)/g)) if(!known(m[1])) bad.add(m[1] + ' ← ' + f.replace(/^.*parts\//, '')); }
    chk(files.length > 50 && !!F, '원본 파일을 훑었다(' + files.length + '개)');
    chk(!bad.size, '★ 코드에 쓰인 tw. 이름이 모두 기기 공용 · 계정별 · 접두 · 걷는 옛 키 중 하나에 있다' + (bad.size ? ' — ' + [...bad].join(' · ') : ''));
  }

  /* 1c · 1d 는 디스크의 원본 파일을 훑는다 — 8절 mutation 이 judge 를 다시 돌 때는 건너뛴다(8절이 바꾸는 키 표 쪽은 1 · 1b 절이 본다 · 훑기는 오래 걸린다) */
  if(!quiet){
  /* ── 1c · 1d 가 같이 쓰는 도구: 원본 파일 읽기 · 주석 빼기 · 부르기 인자에서 키 알아내기 · 파일 하나 바꾸기(mutation) */
  const PARTS = (() => {
    const root = ['app/parts', 'parts', 'apps/desktop/app/parts'].find((d) => { try{ return fs.statSync(d).isDirectory(); }catch(_){ return false; } });
    const files = {};
    (function walk(d){ for(const e of fs.readdirSync(d, { withFileTypes: true })){ const p = d + '/' + e.name; if(e.isDirectory()){ if(e.name !== 'node_modules' && e.name !== 'vendor') walk(p); } else if(/\.js$/.test(e.name)) files[p.replace(/^.*parts\//, '')] = fs.readFileSync(p, 'utf8'); } })(root || '.');
    return files;
  })();
  const cut = (t) => t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1 ');
  const ID = '[A-Za-z_$][\\w$]*';
  /* 여는 괄호 바로 뒤(i)부터 닫는 괄호까지 — 맨 위 쉼표로 나눈 인자 글 */
  const argsAt = (t, i) => {
    const out = []; let d = 0, q = null, s = i;
    for(let k = i; k < t.length; k++){
      const c = t[k];
      if(q){ if(c === '\\') k++; else if(c === q) q = null; continue; }
      if(c === '\'' || c === '"' || c === '`'){ q = c; continue; }
      if(c === '(' || c === '[' || c === '{') d++;
      else if(c === ')' || c === ']' || c === '}'){ if(d === 0){ out.push(t.slice(s, k).trim()); return out; } d--; }
      else if(c === ',' && d === 0){ out.push(t.slice(s, k).trim()); s = k + 1; }
    }
    return out;
  };
  /* 여는 괄호 바로 뒤(i)부터 짝이 맞는 닫는 괄호 자리(글자 안은 건너뜀) */
  const closeAt = (t, i) => {
    let d = 0, q = null;
    for(let k = i; k < t.length; k++){
      const c = t[k];
      if(q){ if(c === '\\') k++; else if(c === q) q = null; continue; }
      if(c === '\'' || c === '"' || c === '`'){ q = c; continue; }
      if(c === '(' || c === '[' || c === '{') d++;
      else if(c === ')' || c === ']' || c === '}'){ if(d === 0) return k; d--; }
    }
    return t.length;
  };
  /* 파일 전체의 키 상수(다른 모듈의 `모듈.상수` 를 찾을 때 — 이름이 한 파일에만 있을 때만 쓴다) */
  const allConsts = (fs0) => {
    const seen = {};
    for(const src of Object.values(fs0)) for(const m of cut(src).matchAll(new RegExp('(?:\\b(?:const|let|var)|,)\\s*(' + ID + ')\\s*=\\s*[\'"`](tw[._][^\'"`$]*)[\'"`]', 'g'))) (seen[m[1]] = seen[m[1]] || new Set()).add(m[2]);
    const one = {};
    for(const [n, s] of Object.entries(seen)) if(s.size === 1) one[n] = [...s][0];
    return one;
  };
  /* 파일 하나의 인자 → 키. 글자 · 같은 파일 상수 · 그 상수를 돌려주는 같은 파일 함수 · `모듈.상수` ·
     감싸는 함수의 매개변수(그 함수를 부르는 같은 파일 줄의 같은 자리 인자를 따라간다 — 세 단계까지).
     돌려주는 값: [{ k, concat }] (concat = 뒤에 + · ${ 로 이어 붙임) · 못 알아내면 null */
  const keyResolver = (t, global) => {
    /* 상수 · 함수가 키 뒤에 무엇을 이어 붙이면(+ · ${) concat — 정확한 키 + 꼬리는 계정 키가 아니다 */
    const consts = {};
    for(const m of t.matchAll(new RegExp('(?:\\b(?:const|let|var)|,)\\s*(' + ID + ')\\s*=\\s*([\'"`])(tw[._][^\'"`$]*)(\\$\\{|[\'"`]\\s*\\+)?', 'g'))) consts[m[1]] = { k: m[3], c: !!m[4] };
    const fnKey = {};
    for(const m of t.matchAll(new RegExp('function\\s+(' + ID + ')\\s*\\([^)]*\\)\\s*\\{([^{}]*)\\}', 'g'))){
      const lit = /['"`](tw[._][^'"`$]*)(\$\{|['"`]\s*\+)?/.exec(m[2]); if(lit){ fnKey[m[1]] = { k: lit[1], c: !!lit[2] }; continue; }
      const id = Object.keys(consts).find((c) => new RegExp('\\b' + c.replace(/\$/g, '\\$') + '\\b').test(m[2]));
      if(id) fnKey[m[1]] = { k: consts[id].k, c: consts[id].c || new RegExp('\\b' + id.replace(/\$/g, '\\$') + '\\s*\\+').test(m[2]) };
    }
    /* 매개변수가 있는 함수 정의: function f(a, b){ · const f = (a, b) => · const f = function(a, b){ */
    const defs = [];
    for(const m of t.matchAll(new RegExp('(?:function\\s+(' + ID + ')\\s*\\(|(?:const|let|var)\\s+(' + ID + ')\\s*=\\s*(?:function\\s*)?\\()([^)]*)\\)', 'g'))){
      const end = m.index + m[0].length;
      /* 본문 끝 — { } 짝 · 화살표 식 본문이면 ; · 줄 끝까지 */
      const head = /^\s*(?:=>\s*)?/.exec(t.slice(end))[0], b0 = end + head.length;
      let bodyEnd = b0;
      if(t[b0] === '{'){ bodyEnd = closeAt(t, b0 + 1); }
      else { const e0 = t.slice(b0).search(/[;\n]/); bodyEnd = e0 < 0 ? t.length : b0 + e0; }
      defs.push({ name: m[1] || m[2], at: m.index, end, bodyEnd, params: m[3].split(',').map((p) => p.trim().replace(/\s*=.*$/, '')) });
    }
    const resolve = (a, pos, depth) => {
      const tail = (rest) => /^\s*(\+|\$\{)/.test(rest) || /\$\{/.test(rest);
      const lit = /^(['"`])(tw[._][^'"`$]*)/.exec(a);
      if(lit) return [{ k: lit[2], concat: tail(a.slice(lit[0].length)) || /^\s*\+/.test(a.slice(a.indexOf(lit[1], 1) + 1)) }];
      const dot = new RegExp('^' + ID + '\\.(' + ID + ')').exec(a);
      if(dot) return global[dot[1]] ? [{ k: global[dot[1]], concat: /^\s*\+/.test(a.slice(dot[0].length)) }] : null;
      const idm = new RegExp('^(' + ID + ')').exec(a);
      if(!idm) return null;
      const id = idm[1], concat = /^\s*\+/.test(a.slice(id.length));
      const kc = consts[id] || fnKey[id];
      if(kc) return [{ k: kc.k, concat: kc.c || concat }];
      if(depth >= 3) return null;
      /* 부르는 자리를 감싸는 함수의 매개변수일 때만 따라간다 — 그 사이에 더 가까운 같은 이름(화살표 매개변수 · 지역 선언)이 있으면 못 알아냄 */
      const def = defs.filter((d) => d.end <= pos && pos < d.bodyEnd && d.params.includes(id)).pop();
      if(!def) return null;
      const E = id.replace(/\$/g, '\\$');
      if(new RegExp('(?:[(,]\\s*' + E + '\\s*[,)][^;{}]*?=>|\\b' + E + '\\s*=>|\\b(?:const|let|var)\\s+' + E + '\\b|function\\s*[\\w$]*\\s*\\([^)]*\\b' + E + '\\b)').test(t.slice(def.end, pos))) return null;
      const n = def.params.indexOf(id), out = [];
      for(const m of t.matchAll(new RegExp('(?<![\\w$.])' + def.name.replace(/\$/g, '\\$') + '\\s*\\(', 'g'))){
        if(m.index >= def.at && m.index < def.end) continue;   // 정의 자리
        const arg = argsAt(t, m.index + m[0].length)[n];
        if(arg === undefined) continue;
        const r0 = resolve(arg, m.index, depth + 1);
        if(!r0) return null;
        r0.forEach((x) => out.push({ k: x.k, concat: x.concat || concat }));
      }
      return out.length ? out : null;
    };
    return (a, pos) => resolve(a, pos, 0);
  };
  const brk = (base, f, from, to) => { const k = Object.keys(base).find((x) => x === f || x.endsWith('/' + f)); if(!k || base[k].indexOf(from) < 0) return null; return Object.assign({}, base, { [k]: base[k].replace(from, to) }); };

  say('── 1c. 계정 칸으로 옮긴 키(MOVED_KEYS · 접두)를 PC 칸(localStorage)으로 직접 읽고 쓰는 곳이 없다');
  {
    /* 옮긴 키를 어느 모듈이 localStorage 로 바로 만지면 계정 A 의 값이 PC 칸에 남아 계정 B 에게 보인다(계정 데이터 섞임). 파일 전체를 훑는다. */
    const moved = (k) => M.MOVED_KEYS.includes(k) || M.MOVED_KEY_PREFIXES.some((p) => k.startsWith(p));
    const rawUses = (fs0) => {
      const out = [], global = allConsts(fs0);
      for(const [f, src] of Object.entries(fs0)){
        if(/(^|\/)(account-store|first-run-013)\.js$/.test(f)) continue;   // 칸 자체 · 옛 키 옮기기는 PC 칸을 읽는 것이 일이다
        const t = cut(src);
        if(t.indexOf('localStorage.') < 0 && t.indexOf('TwJsonStore.') < 0) continue;
        const resolve = keyResolver(t, global);
        /* PC 칸 직접: localStorage.(get|set|remove)Item · PC 칸 위 JSON 칸(TwJsonStore.load|save|remove · 계정 칸 위는 accountJsonStoreMod) */
        for(const m of t.matchAll(/(?:\blocalStorage\.(?:get|set|remove)Item|(?<![\w$.])TwJsonStore\.(?:load|save|remove))\(/g)){
          const a = argsAt(t, m.index + m[0].length)[0] || '';
          (resolve(a, m.index) || []).forEach((x) => { if(moved(x.k)) out.push(f + ' ' + x.k); });
        }
      }
      return out;
    };
    const used = rawUses(PARTS);
    chk(Object.keys(PARTS).length > 50, '원본 파일을 훑었다(' + Object.keys(PARTS).length + '개)');
    chk(!used.length, '★ 계정 칸으로 옮긴 키를 PC 칸으로 직접 만지는 곳이 0' + (used.length ? ': ' + used.join(' · ') : ''));
    const B1 = brk(PARTS, 'chat-ui.js', 'chatAccountStore.get(_chatReadKeyOf(room))', 'localStorage.getItem(_chatReadKeyOf(room))');
    const B2 = brk(PARTS, 'wardrobe.js', 'accountStore.set(CHAR_RECENT_KEY,', 'localStorage.setItem(CHAR_RECENT_KEY,');
    const B3 = brk(PARTS, 'myhome-edit.js', "myhomeEditAccountStore.get('tw.mhRecentColors.'+kind)", "localStorage.getItem('tw.mhRecentColors.'+kind)");
    chk(!!B1 && rawUses(B1).length > 0 && !!B2 && rawUses(B2).length > 0 && !!B3 && rawUses(B3).length > 0, '  mutation test: 채팅 읽음(함수로 만든 키) · 꾸미기 최근 색(상수) · 마이홈 최근 색(접두 글자)을 PC 칸으로 바꾸면 빨강');
    const B4 = brk(PARTS, 'animal.js', 'accountJsonStoreMod.load(ANP_PRESET_KEY', 'TwJsonStore.load(ANP_PRESET_KEY');
    const B5 = brk(PARTS, 'pomodoro.js', 'pomoStore.get(POMO_RUN_KEY)', 'localStorage.getItem(POMO_RUN_KEY)');
    const B6 = brk(PARTS, 'commission.js', 'accountStore.setQuiet(SAVED_ITEM_KEY,', 'localStorage.setItem(SAVED_ITEM_KEY,');
    chk(!!B4 && rawUses(B4).length > 0, '  mutation test: 동물 프리셋을 PC 칸 JSON 칸(TwJsonStore.load)으로 바꾸면 빨강');
    chk(!!B5 && rawUses(B5).length > 0 && !!B6 && rawUses(B6).length > 0, '  mutation test: 쉼표로 이은 둘째 선언 상수(pomodoro POMO_RUN_KEY · commission SAVED_ITEM_KEY)를 PC 칸으로 바꾸면 빨강');
  }

  say('── 1d. 계정 칸에 넘기는 이름은 계정 키다');
  {
    /* 계정 칸은 계정 키가 아니면 던지고, 감싸는 catch 가 없어 실행 중에야 드러난다 — 여기서 먼저 잡는다.
       보는 길: 계정 칸(get · set · remove · setQuiet)과 그 위 JSON 칸(accountJsonStoreMod — load · save · remove).
       받는 이름은 배선(`이름: accountStoreMod`)과 모듈 입구(`const x = deps.이름`)에서 모은다.
       키를 못 알아낸 부르기는 빨강이다 — 새 부르기 모양이 생기면 resolve 를 늘린다(소리 없이 지나가지 않게).
       ⚠️ asStorage() 를 다른 모듈에 직접 넘긴 곳(방명록 읽음 표시 접두)은 보지 않는다 — 그 모듈의 검사가 본다. */
    const STORES = [['accountStoreMod', 'get|set|remove|setQuiet'], ['accountJsonStoreMod', 'load|save|remove']];
    const keyCalls = (fs0) => {
      const out = { ok: 0, bad: [], unknown: [] }, global = allConsts(fs0);
      const texts = Object.fromEntries(Object.entries(fs0).map(([f, s]) => [f, cut(s)]));
      for(const [mod, methods] of STORES){
        const names = new Set([mod]);
        for(const t of Object.values(texts)) for(const m of t.matchAll(new RegExp('\\b(' + ID + ')\\s*:\\s*' + mod + '\\b', 'g'))) names.add(m[1]);
        for(const [f, t] of Object.entries(texts)){
          if(/(^|\/)(account-store|json-store)\.js$/.test(f)) continue;
          const local = new Set(names);
          for(const m of t.matchAll(new RegExp('\\b(?:const|let|var)\\s+(' + ID + ')\\s*=\\s*deps\\.(' + ID + ')\\s*;', 'g'))) if(names.has(m[2])) local.add(m[1]);
          const recv = new RegExp('(?<![\\w$.])(?:deps\\.)?(?:' + [...local].map((x) => x.replace(/\$/g, '\\$')).join('|') + ')\\.(?:' + methods + ')\\(', 'g');
          const resolve = keyResolver(t, global);
          for(const m of t.matchAll(recv)){
            const a = argsAt(t, m.index + m[0].length)[0] || '';
            const ks = resolve(a, m.index);
            if(!ks){ out.unknown.push(f + ' ' + a); continue; }
            for(const x of ks){
              const good = x.concat ? M.ACCOUNT_KEY_PREFIXES.includes(x.k) : (M.isAccountKey(x.k) || M.ACCOUNT_KEY_PREFIXES.includes(x.k));
              if(good) out.ok++; else out.bad.push(f + ' ' + x.k + (x.concat ? ' + …' : ''));
            }
          }
        }
      }
      return out;
    };
    const r = keyCalls(PARTS);
    chk(r.ok >= 60, '계정 칸 부르기에서 키를 알아냈다(' + r.ok + '곳)');
    chk(!r.unknown.length, '★ 키를 못 알아낸 부르기가 0' + (r.unknown.length ? ' — ' + r.unknown.join(' · ') : ''));
    chk(!r.bad.length, '★ 계정 칸에 넘기는 이름이 모두 계정 키(이어 붙이면 표에 있는 접두)' + (r.bad.length ? ' — ' + r.bad.join(' · ') : ''));
    const red = (x) => !!x && keyCalls(x).bad.length > 0;
    const K1 = brk(PARTS, 'room-entry.js', "const SECRET_MUSIC_KEY = 'tw.secretRoomMusic';", "const SECRET_MUSIC_KEY = 'tw.listenMute';");
    const K2 = brk(PARTS, 'interaction-desk.js', "const ACTIVE_IDESK_KEY = 'tw.activeInteractionDesk';", "const ACTIVE_IDESK_KEY = 'tw.ideskInvPos';");
    const K3 = brk(PARTS, 'myhome-edit.js', "myhomeEditAccountStore.get('tw.mhRecentColors.'+kind)", "myhomeEditAccountStore.get('tw.mhRecentColorz.'+kind)");
    const K4 = brk(PARTS, 'user-status.js', "accountStoreMod.set('tw.userStatus',", "accountStoreMod.set('tw.statusBubble',");
    chk([K1, K2, K3, K4].every(red), '  mutation test: 상수(시크릿룸 음악 · 상호작용 책상) · 접두(마이홈 최근 색) · 글자(내 상태)를 기기 키 · 모르는 접두로 바꾸면 빨강');
    const K5 = brk(PARTS, 'scheduler.js', "const ANNIV_VIEW_KEY = 'tw.annivView';", "const ANNIV_VIEW_KEY = 'tw.annivAreaH';");
    const K6 = K5 && brk(K5, 'app.js', 'scheduleAccountStore: accountStoreMod', 'scheduleAccountStore: otherStore');
    chk(red(K5) && !!K6 && keyCalls(K6).bad.length === r.bad.length, '  mutation test: 배선에서 모은 이름(scheduleAccountStore)의 부르기를 본다 · 그 배선이 계정 칸이 아니면 보지 않는다');
    const K7 = brk(PARTS, 'chal-store.js', "const TODAY_KEY = 'tw.chalToday'", "const TODAY_KEY = 'tw.listenMute'");
    chk(red(K7), '  mutation test: 모듈 입구에서 이름을 바꿔 받은 칸(chal-store `cell`)의 키를 기기 키로 바꾸면 빨강');
    const K8 = brk(PARTS, 'focus-total.js', '_setIfChanged(FOCUS_TODAY_DATE_KEY,', "_setIfChanged('tw.listenMute',");
    const K9 = brk(PARTS, 'commission.js', '_mergeLocal(savedItems, SAVED_ITEM_KEY)', "_mergeLocal(savedItems, 'tw.listenMute')");
    chk(red(K8) && red(K9), '  mutation test: 감싸는 함수 인자로 넘긴 키(focus-total `_setIfChanged` · commission `_mergeLocal` → `_readLocal`)를 기기 키로 바꾸면 빨강');
    const K10 = brk(PARTS, 'user-status-table.js', "const CUSTOM_STATUS_KEY = 'tw.customStatus';", "const CUSTOM_STATUS_KEY = 'tw.listenMute';");
    const K11 = brk(PARTS, 'desk-preset-store.js', 'jsonStore.load(PRESET_KEY', "jsonStore.load('tw.listenMute'");
    chk(red(K10) && red(K11), '  mutation test: 다른 모듈 상수(userStatusTableMod.CUSTOM_STATUS_KEY) · 계정 칸 위 JSON 칸(책상 프리셋)을 기기 키로 바꾸면 빨강');
    const K12 = brk(PARTS, 'myhome-desktop.js', 'advStore.get(ADV_KEY)', "advStore.get(ADV_KEY + '.x')");
    chk(red(K12), '  mutation test: 정확한 계정 키 뒤에 이어 붙이면 빨강(접두 표에 없는 머리)');
    const K14 = brk(PARTS, 'myhome-desktop.js', "const ADV_KEY = 'tw.advZ.v2';", "const ADV_KEY = 'tw.advZ.v2' + '.x';");
    const K15 = brk(PARTS, 'chat-ui.js', 'function _chatReadKeyOf(room){', "function _chatReadKeyOf(room){ return 'tw.playlistCur' + (room || '_');");
    chk(red(K14) && red(K15), '  mutation test: 상수 · 함수 안에서 정확한 키 뒤에 이어 붙여도 빨강');
    const K16 = brk(PARTS, 'commission.js', 'function loadLocalDesks(){', "['tw.listenMute'].forEach((key)=>accountStore.get(key));\nfunction loadLocalDesks(){");
    chk(!!K16 && keyCalls(K16).unknown.length > 0, '  mutation test: 감싸지 않는 함수의 같은 이름 매개변수로 풀지 않는다(못 알아냄 → 빨강)');
    const K17 = brk(PARTS, 'commission.js', 'function _readLocal(key){', "function _readLocal(key){ ['tw.listenMute'].forEach((key)=>accountStore.get(key));");
    chk(!!K17 && keyCalls(K17).unknown.length > 0, '  mutation test: 감싸는 함수 안에서 같은 이름 화살표 매개변수가 받은 키는 바깥 부르기로 풀지 않는다(못 알아냄 → 빨강)');
    const K18 = brk(PARTS, 'commission.js', 'function loadLocalItems(){', 'function loadPicked(){ return _readLocal(pick()); }\nfunction loadLocalItems(){');
    chk(!!K18 && keyCalls(K18).unknown.length > 0, '  mutation test: 감싸는 함수를 한 곳이라도 키 모를 인자로 부르면 못 알아냄(빨강)');
    const K19 = brk(PARTS, 'user-status.js', "accountStoreMod.set('tw.userStatus',", "accountStoreMod.set('tw.userStatus' + '.x',");
    chk(red(K19), '  mutation test: 글자로 정확한 키 뒤에 이어 붙여도 빨강');
    const K13 = brk(PARTS, 'commission.js', 'accountStore.get(key)', 'accountStore.get(someKey())');
    chk(!!K13 && keyCalls(K13).unknown.length > 0, '  mutation test: 키를 못 알아내는 새 부르기는 빨강(소리 없이 지나가지 않는다)');
  }
  }

  say('── 2. 계정 A / B 칸');
  {
    const st = mem(), code = { v: A }, s = mk(st, code);
    chk(s.set('tw.focusTodaySec', 100) === true && s.get('tw.focusTodaySec') === '100', 'A 로 쓰면 A 로 읽힌다(글자로 돌려준다)');
    chk('tw.u.' + A + '.focusTodaySec' in st.o, '칸 이름은 tw.u.<계정코드>.<이름> — 앞 tw. 는 뗀다');
    code.v = B;
    chk(s.get('tw.focusTodaySec') === null, '★ 계정을 B 로 바꾸면 A 의 값이 안 보인다');
    s.set('tw.focusTodaySec', 7);
    code.v = A;
    chk(s.get('tw.focusTodaySec') === '100', '★ B 가 써도 A 의 값은 그대로(코드는 부를 때마다 읽는다)');
    s.remove('tw.focusTodaySec'); code.v = B;
    chk(s.get('tw.focusTodaySec') === '7', 'A 칸을 지워도 B 칸은 그대로');
    chk(Object.keys(st.o).every((k) => k.startsWith('tw.u.')), 'PC 공용 칸(계정 코드 없는 이름)에는 아무것도 안 썼다');
    s.set('tw.mhRecentColors.fore', '["#fff"]');
    chk(s.get('tw.mhRecentColors.fore') === '["#fff"]', '접두사 키(tw.mhRecentColors.<종류>)도 쓴다');
  }

  say('── 3. 로그인 전');
  for(const [what, v] of [['코드 null', null], ['빈 글', ''], ['모양 밖(점 · 슬래시)', 'u1/../x.y'], ['모양 밖(너무 짧음)', 'u12'], ['글자 아님', 123]]){
    const st = mem(), s = mk(st, { v });
    const r = [s.get('tw.focusTodaySec'), s.set('tw.focusTodaySec', 5), s.remove('tw.focusTodaySec')];
    chk(r[0] === null && r[1] === false && r[2] === false && !Object.keys(st.o).length, what + ' — 읽기 null · 쓰기 false · 지우기 false · 저장소 0건');
  }

  say('── 4. 기기 공용 · 모르는 키');
  {
    const s = mk(mem(), { v: A });
    for(const k of ['tw.deviceId', 'tw.myUserId', 'tw.renderQuality', 'tw.noSuchKey', 'x', '', null]){
      let threw = false; try{ s.get(k); }catch(_){ threw = true; }
      let threw2 = false; try{ s.set(k, 1); }catch(_){ threw2 = true; }
      chk(threw && threw2, '던진다(조용히 안 넘어간다) — ' + String(k));
    }
    let threw = false; try{ s.get('tw.mhRecentColors.'); }catch(_){ threw = true; }
    chk(threw, '접두사만 있는 이름은 키가 아니다');
  }

  say('── 5. migrateLegacy');
  {
    const st = mem(); const code = { v: null }; const s = mk(st, code);
    st.o['tw.focusTodaySec'] = '5000'; st.o['tw.advZ.v2'] = '{"x":1}'; st.o['tw.deviceId'] = 'dev-12345678'; st.o['tw.userName'] = '{"keep":1}';
    const r0 = s.migrateLegacy(null);
    chk(r0.skipped === 'no-code' && st.o['tw.focusTodaySec'] === '5000' && !(MIG(M) in st.o), '코드 없음 — 아무것도 안 하고 PC 칸 그대로(표시도 안 남김)');
    const r1 = s.migrateLegacy(A);
    chk(r1.moved.includes('tw.focusTodaySec') && r1.moved.includes('tw.advZ.v2'), '그 계정으로 옮긴다');
    code.v = A;
    chk(s.get('tw.focusTodaySec') === '5000' && s.get('tw.advZ.v2') === '{"x":1}', '옮긴 값을 계정 칸에서 읽는다');
    chk(!('tw.focusTodaySec' in st.o) && !('tw.advZ.v2' in st.o), 'PC 칸에서는 지운다(다음 계정이 주워 가지 못하게)');
    chk(st.o['tw.deviceId'] === 'dev-12345678', '기기 공용 값은 건드리지 않는다');
    chk(st.o['tw.userName'] === '{"keep":1}', '아직 옮기지 않은 계정별 키(MOVED_KEYS 밖)는 PC 칸에 그대로 — 옛 모듈이 아직 읽는다');
    st.o['tw.focusTodaySec'] = '9999';   // 두 번째 계정이 같은 PC 칸을 다시 채웠다고 치고
    const r2 = s.migrateLegacy(B);
    chk(r2.skipped === 'already' && st.o['tw.focusTodaySec'] === '9999' && !('tw.u.' + B + '.focusTodaySec' in st.o), '★ 두 번 돌지 않는다 — 두 번째 계정에는 안 옮겨진다');
  }
  {
    const st = mem(); const s = mk(st, { v: A });
    st.o['tw.focusTodaySec'] = '1'; st.o['tw.u.' + A + '.focusTodaySec'] = '777';
    const r = s.migrateLegacy(A);
    chk(st.o['tw.u.' + A + '.focusTodaySec'] === '777' && r.kept.includes('tw.focusTodaySec') && !r.moved.includes('tw.focusTodaySec'), '★ 계정 칸에 이미 값이 있으면 덮지 않는다');
    chk(!('tw.focusTodaySec' in st.o), '  ↳ 안 덮은 PC 값도 치운다(남기면 다른 계정이 주워 간다)');
  }
  {
    const st = mem(); const real = st.setItem; st.o['tw.focusTodaySec'] = '42';
    st.setItem = (k, v) => { if(k.startsWith('tw.u.')) throw new Error('quota'); real(k, v); };
    const s = mk(st, { v: A });
    s.migrateLegacy(A);
    chk(st.o['tw.focusTodaySec'] === '42', '★ 계정 칸에 못 쓰면 옛 칸을 지우지 않는다');
    st.setItem = real;
    const r = s.migrateLegacy(A);
    chk(r.moved.includes('tw.focusTodaySec'), '  ↳ 다음에 다시 시도해 옮긴다(처리함에 올리지 않았다)');
  }
  {
    const st = mem(); const s = mk(st, { v: A });
    st.o[MIG(M)] = JSON.stringify(M.MOVED_KEYS.filter((k) => k !== 'tw.advZ.v2'));   // 나중 판이 키를 더한 경우
    st.o['tw.focusTodaySec'] = '1'; st.o['tw.advZ.v2'] = '{"a":1}';
    const r = s.migrateLegacy(A);
    chk(r.moved.length === 1 && r.moved[0] === 'tw.advZ.v2' && st.o['tw.focusTodaySec'] === '1', '이미 처리한 키는 건드리지 않고 새로 더해진 키만 옮긴다');
    st.o[MIG(M)] = '깨진 글'; st.o['tw.focusTodaySec'] = '3';
    chk(mk(st, { v: B }).migrateLegacy(B).moved.length >= 1, '처리함 표시가 깨졌으면 처음부터(값을 잃지 않는 쪽)');
  }

  say('── 5c. migrateLegacy — 접두 키(최근 색 · 방명록 읽음 시각 · 채팅 탭 · 읽음 · 입장 표시)');
  {
    chk(M.MOVED_KEY_PREFIXES.every((p) => M.ACCOUNT_KEY_PREFIXES.includes(p)) && !M.MOVED_KEY_PREFIXES.includes('tw.dailyPlay.'), '옮기는 접두는 계정별 접두표 안에 있다 · 서버가 세는 tw.dailyPlay. 는 옮기지 않는다');
    const st = mem(); const code = { v: null }; const s = mk(st, code);
    st.o['tw.chatTab.ROOM-1'] = 's1'; st.o['tw.mhRecentColors.fore'] = '["#fff"]'; st.o['tw.mhGbLastRead:uF1'] = '1700';
    st.o['tw_chat_read:ROOM-1'] = 'T5:-a'; st.o['tw_chat_join:ROOM-1'] = ''; st.o['tw_chat_join:ROOM-2'] = 'T3:-b';
    st.o['tw.dailyPlay.2026-11-15'] = '3'; st.o['tw.chatTabX'] = 'keep'; st.o['tw.deviceId'] = 'dev-12345678'; st.o['tw_chat_read:'] = 'bare';
    const r0 = s.migrateLegacy(null);
    chk(r0.skipped === 'no-code' && st.o['tw_chat_read:ROOM-1'] === 'T5:-a' && !(MIG(M) in st.o), '코드 없음 — 접두 키도 PC 칸 그대로 · 처리함 표시도 안 남김');
    const r1 = s.migrateLegacy(A); code.v = A;
    chk(r1.moved.length === 6 && ['tw.chatTab.ROOM-1', 'tw.mhRecentColors.fore', 'tw.mhGbLastRead:uF1', 'tw_chat_read:ROOM-1', 'tw_chat_join:ROOM-1', 'tw_chat_join:ROOM-2'].every((k) => r1.moved.includes(k)), '★ 접두가 맞는 이름마다 옮긴다(여섯)');
    chk(s.get('tw.chatTab.ROOM-1') === 's1' && s.get('tw.mhRecentColors.fore') === '["#fff"]' && s.get('tw.mhGbLastRead:uF1') === '1700' && s.get('tw_chat_read:ROOM-1') === 'T5:-a' && s.get('tw_chat_join:ROOM-2') === 'T3:-b', '  ↳ 계정 칸에서 같은 값으로 읽힌다');
    chk(s.get('tw_chat_join:ROOM-1') === '' && st.o['tw.u.' + A + '.tw_chat_join:ROOM-1'] === '', '★ 빈 글 값(입장 표시 «빈 방에 입장»)도 «없음(null)» 이 되지 않고 빈 글 그대로 옮겨진다');
    chk(!Object.keys(st.o).some((k) => /^(tw\.chatTab\.|tw\.mhRecentColors\.|tw\.mhGbLastRead:|tw_chat_read:|tw_chat_join:)./.test(k)), '  ↳ PC 칸에서는 지운다(다음 계정이 주워 가지 못하게)');
    chk(st.o['tw.dailyPlay.2026-11-15'] === '3' && st.o['tw.chatTabX'] === 'keep' && st.o['tw_chat_read:'] === 'bare' && st.o['tw.deviceId'] === 'dev-12345678', '  ↳ 접두가 아닌 이름 · 접두만 있는 이름 · 서버가 세는 값 · 기기 공용 값은 그대로');
    st.o['tw_chat_read:ROOM-9'] = 'late'; st.o['tw.chatTab.ROOM-1'] = 'other';
    const r2 = s.migrateLegacy(B);
    chk(r2.skipped === 'already' && st.o['tw_chat_read:ROOM-9'] === 'late' && !Object.keys(st.o).some((k) => k.startsWith('tw.u.' + B + '.')), '★ 두 번 돌지 않는다 — 두 번째 계정에는 안 옮겨진다');
  }
  {
    const st = mem(); const s = mk(st, { v: A });
    st.o['tw_chat_read:R1'] = 'old'; st.o['tw.u.' + A + '.tw_chat_read:R1'] = 'mine'; st.o['tw_chat_read:R2'] = 'x';
    const r = s.migrateLegacy(A);
    chk(st.o['tw.u.' + A + '.tw_chat_read:R1'] === 'mine' && r.kept.includes('tw_chat_read:R1') && r.moved.includes('tw_chat_read:R2') && !('tw_chat_read:R1' in st.o), '★ 계정 칸에 이미 값이 있는 이름은 덮지 않고(PC 값은 치운다) 나머지는 옮긴다');
  }
  {
    const st = mem(); const real = st.setItem;
    st.o['tw_chat_read:R1'] = 'a'; st.o['tw_chat_read:R2'] = 'b'; st.o['tw.chatTab.R1'] = 't';
    st.setItem = (k, v) => { if(k === 'tw.u.' + A + '.tw_chat_read:R2') throw new Error('quota'); real(k, v); };
    const s = mk(st, { v: A });
    const r = s.migrateLegacy(A);
    chk(st.o['tw_chat_read:R2'] === 'b' && r.moved.includes('tw_chat_read:R1') && !('tw_chat_read:R1' in st.o), '★ 한 이름이 계정 칸에 못 써지면 그 이름의 PC 값은 지우지 않는다(나머지는 옮김)');
    st.setItem = real;
    const r2 = s.migrateLegacy(A);
    chk(r2.moved.length === 1 && r2.moved[0] === 'tw_chat_read:R2' && st.o['tw.u.' + A + '.tw_chat_read:R2'] === 'b' && !('tw_chat_read:R2' in st.o), '  ↳ 접두를 «처리함» 에 올리지 않았으므로 다음에 남은 것만 다시 옮긴다(앞에 옮긴 것은 안 건드림)');
  }
  {
    const st = mem(); st.o['tw_chat_read:R1'] = 'a'; st.o['tw.focusTodaySec'] = '5';
    const noScan = { getItem: st.getItem, setItem: st.setItem, removeItem: st.removeItem, get length(){ throw new Error('denied'); }, key: () => null };   // 훑을 수 없는 저장소(length 를 읽으면 던짐)
    const s = mk(noScan, { v: A });
    const r = s.migrateLegacy(A);
    chk(r.moved.includes('tw.focusTodaySec') && st.o['tw_chat_read:R1'] === 'a' && JSON.parse(st.o[MIG(M)] || '[]').every((k) => !M.MOVED_KEY_PREFIXES.includes(k)), '★ 저장소를 훑지 못하면 접두 키는 PC 칸에 그대로 · 처리함에도 안 올린다(다음에 다시)');
  }
  {
    const st = mem(); const s = mk(st, { v: A });
    s.migrateLegacy(A);   // 옛 판(이름만 있던 처리함)에서 올라온 PC — 이미 처리한 이름만 적혀 있고 접두는 없다
    const st2 = mem(); st2.o[MIG(M)] = JSON.stringify(M.MOVED_KEYS.slice()); st2.o['tw.chatTab.R1'] = 's2'; st2.o['tw.focusTodaySec'] = '9';
    const s2 = mk(st2, { v: A }); const r = s2.migrateLegacy(A);
    chk(r.moved.length === 1 && r.moved[0] === 'tw.chatTab.R1' && st2.o['tw.focusTodaySec'] === '9', '★ 이름만 처리한 옛 처리함을 가진 PC — 이번에 더해진 접두만 새로 옮기고 이미 처리한 이름은 다시 안 본다');
  }

  say('── 5e. PC 쓰기가 실제로 실패하면 E-SYS-10 을 한 번 알린다 — 닫힘 · 놓은 틈의 거절은 알리지 않는다');
  {
    const st = mem(); const real = st.setItem.bind(st), realRm = st.removeItem.bind(st); let full = false;
    st.setItem = (k, v) => { if(full) throw new Error('QuotaExceededError'); real(k, v); };
    st.removeItem = (k) => { if(full) throw new Error('QuotaExceededError'); realRm(k); };
    const seen = []; const lock = { v: false }; const code = { v: A };
    const s0 = M.createAccountStore({ storage: st, getAccountCode: () => code.v, isWriteLocked: () => lock.v, notifyError: (c, e) => seen.push(c) });
    const w0 = console.warn; console.warn = () => {};
    chk(s0.set('tw.pomo', '1') === false && seen.length === 0, '열기 전 거절은 알리지 않는다');
    s0.open(A);
    chk(s0.set('tw.pomo', '1') === true && seen.length === 0, '써지면 알리지 않는다');
    full = true;
    const r1 = s0.set('tw.pomo', '2'), r2 = s0.set('tw.pomoRun', '3'), r3 = s0.remove('tw.pomo');
    chk(r1 === false && r2 === false && r3 === false && seen.length === 1 && seen[0] === 'E-SYS-10', '쓰기 · 지우기가 던지면 false · 이어지는 실패는 E-SYS-10 한 번만 (' + seen.join(',') + ')');
    full = false;
    chk(s0.set('tw.pomo', '4') === true && seen.length === 1, '다시 써지면 알리지 않고 풀린다');
    full = true; s0.set('tw.pomo', '5');
    chk(seen.length === 2, '풀린 뒤 또 실패하면 다시 한 번 알린다');
    full = false; s0.remove('tw.pomoRun'); full = true;
    chk(s0.remove('tw.pomoRun') === false && seen.length === 3, '지우기가 첫 실패여도 알린다');
    full = false; s0.remove('tw.pomoRun'); full = true; s0.set('tw.pomo', '5');
    chk(seen.length === 4, '지우기가 써지면 알림이 풀린다');
    full = false; s0.set('tw.pomo', '6'); lock.v = true; full = true;
    chk(s0.set('tw.pomo', '7') === false && seen.length === 4, '계정을 놓은 틈의 거절은 알리지 않는다');
    lock.v = false; full = true;
    const q1 = s0.setQuiet('tw.savedDesks', '[]');
    let thrown = null; try{ s0.asStorage({ quiet: true }).setItem('tw.deskPresets', '[]'); }catch(e){ thrown = e; }
    chk(q1 === false && thrown && thrown.name === 'AccountStoreRefused' && seen.length === 4, '자기 문구로 알리는 쪽(setQuiet · asStorage({quiet}))은 실패를 받되 E-SYS-10 은 안 뜬다');
    let t2 = null; try{ s0.asStorage().setItem('tw.deskPresets', '[]'); }catch(e){ t2 = e; }
    chk(t2 && seen.length === 5, 'asStorage() 기본은 E-SYS-10 을 알린다(방명록 읽음 시각처럼 스스로 알리지 않는 쪽)');
    full = false;
    console.warn = w0;
  }

  say('── 5d. asStorage — 저장소를 값으로 받는 모듈(방명록 읽음 시각)용 Storage 모양');
  {
    const st = mem(); const code = { v: A }; const closed = M.createAccountStore({ storage: st, getAccountCode: () => code.v, isWriteLocked: () => false, notifyError: () => {} });
    const w0 = console.warn; console.warn = () => {};
    const sg = closed.asStorage();
    let threw = null; try{ sg.setItem('tw.mhGbLastRead:uF1', '5'); }catch(e){ threw = e; }
    chk(sg.getItem('tw.mhGbLastRead:uF1') === null && threw && threw.name === 'AccountStoreRefused' && !Object.keys(st.o).length, '닫혀 있으면 읽기 null · 쓰기는 AccountStoreRefused 를 던진다 · 저장소 0건');
    closed.open(A);
    sg.setItem('tw.mhGbLastRead:uF1', '5');
    chk(sg.getItem('tw.mhGbLastRead:uF1') === '5' && st.o['tw.u.' + A + '.mhGbLastRead:uF1'] === '5' && !('tw.mhGbLastRead:uF1' in st.o), '열린 뒤에는 계정 칸에 쓰고 읽는다(PC 칸 0건)');
    sg.removeItem('tw.mhGbLastRead:uF1');
    let threw2 = false; try{ sg.getItem('tw.deviceId'); }catch(_){ threw2 = true; }
    chk(sg.getItem('tw.mhGbLastRead:uF1') === null && threw2, '지우기도 된다 · 기기 공용 키는 던진다');
    console.warn = w0;
  }

  say('── 6. 옮겨 쓰는 모듈');
  {
    // 실물 focus-total.js — 계정마다 다른 오늘치
    const st = mem(); const code = { v: A }; const store = mk(st, code);
    const totalApi = (() => { const w = {}; new Function('window', 'module', 'localStorage', S.TOTAL)(w, undefined, null); return w.TwFocusTotal; })();
    const fresh = () => { const m = totalApi.createFocusTotal({ focusTotalStore: store }); m.startFocusTotal(); return m; };   // 계정 확인 뒤 app-boot 가 부르는 시작까지
    const a1 = fresh();
    chk(a1._focusTodaySec() === 0, '새 계정 A 는 0 에서 시작');
    store.set(a1.FOCUS_TODAY_DATE_KEY, '2026-11-13'); store.set(a1.FOCUS_TODAY_SEC_KEY, 60);
    chk(fresh()._focusTodaySec() === 60, 'A 의 오늘치를 다시 켜면 읽는다');
    code.v = B;
    chk(fresh()._focusTodaySec() === 0, '★ 같은 PC 에서 B 로 바꾸면 A 의 오늘치가 안 넘어온다');
    code.v = null;
    chk(fresh()._focusTodaySec() === 0, '로그인 전에는 0(PC 공용 칸을 안 읽는다)');
    chk(!Object.keys(st.o).some((k) => !k.startsWith('tw.u.')), 'focus-total 은 PC 공용 칸에 아무것도 안 썼다');
    code.v = A; a1._rolloverFocusToday();
    chk(Object.keys(st.o).every((k) => k.startsWith('tw.u.' + A + '.')), '날짜 넘김 정리도 A 칸에만 쓴다');
  }
  say('── 5b. 열림 — 계정 확인 전(닫힘)에는 읽기 null · 쓰기 거절 · 키마다 경고 한 번 / 열린 뒤 정상');
  {
    const st = mem(); const code = { v: A };
    st.o['tw.focusTodaySec'] = '1800000';
    const warns = []; const w0 = console.warn; console.warn = (...a) => warns.push(a.join(' '));
    const s = mk(st, code, null, true);
    const g1 = s.get('tw.focusTodaySec'), g2 = s.get('tw.focusTodaySec'), w1 = s.set('tw.focusTodaySec', 3), w2 = s.set('tw.focusTodaySec', 4), rm = s.remove('tw.focusTodaySec'), g3 = s.get('tw.advZ.v2');
    console.warn = w0;
    chk(g1 === null && g2 === null && g3 === null && w1 === false && w2 === false && rm === false, '닫힘 — 읽기 null · set · remove 거절');
    chk(Object.keys(st.o).join() === 'tw.focusTodaySec' && st.o['tw.focusTodaySec'] === '1800000', '  ↳ 아무것도 쓰지 않았고 옛 PC 값도 그대로');
    chk(warns.length === 2 && warns.every((m) => /계정 확인 전 접근/.test(m)) && /focusTodaySec/.test(warns[0]) && /advZ\.v2/.test(warns[1]), '  ↳ 경고는 키마다 한 번(focusTodaySec · advZ.v2 — 두 번째부터는 조용)');
    s.migrateLegacy(A);
    chk(st.o['tw.u.' + A + '.focusTodaySec'] === '1800000' && !('tw.focusTodaySec' in st.o), '  ↳ 확인 전에 쓰려던 값이 없으니 옛 값이 그대로 옮겨진다(kept · 삭제 사고 없음)');
    console.warn = () => {};
    const opened = s.open(A);
    console.warn = w0;
    chk(opened === true && s.get('tw.focusTodaySec') === '1800000' && s.set('tw.focusTodaySec', 5) === true && s.get('tw.focusTodaySec') === '5', '열린 뒤 — 옮겨진 값을 읽고 쓴다');
    const lock = { v: true };
    const s2 = mk(mem(), code, lock, true); console.warn = () => {}; s2.open(A); console.warn = w0;
    chk(s2.set('tw.focusTodaySec', 1) === false, '  ↳ 열린 뒤에도 계정을 놓은 틈(isWriteLocked)은 여전히 쓰기 거절');
    const s3 = mk(mem(), { v: A }, null, true); const w3 = []; console.warn = (...a) => w3.push(a.join(' '));
    const bad = s3.open(B) === false && s3.open('x') === false && s3.open(null) === false;
    console.warn = w0;
    chk(bad && w3.length === 3 && s3.get('tw.focusTodaySec') === null && s3.set('tw.focusTodaySec', 1) === false, '다른 코드 · 모양이 틀린 코드로는 열지 않고 경고(닫힌 채)');
    const cr = { v: A }; const st4 = mem(); const s4 = mk(st4, cr, null, true); const w4 = console.warn; console.warn = () => {};
    s4.open(A); const okA = s4.set('tw.focusTodaySec', 1) === true;
    cr.v = B;   // 열린 뒤 계정 코드가 바뀌었다(앱은 다시 켜야 한다)
    const closedB = s4.get('tw.focusTodaySec') === null && s4.set('tw.focusTodaySec', 2) === false && !Object.keys(st4.o).some((k) => k.includes(B));
    cr.v = A; const backA = s4.get('tw.focusTodaySec') === '1';
    console.warn = w4;
    const st5 = mem(); const s5 = mk(st5, { v: A }, null, true); const w5 = console.warn; console.warn = () => {};
    s5.open(A); s5.set('tw.focusTodaySec', 7); s5.close();
    const closedAfter = s5.get('tw.focusTodaySec') === null && s5.set('tw.focusTodaySec', 8) === false && s5.remove('tw.focusTodaySec') === false;
    s5.close();   // 두 번 닫아도 안전
    const stillSame = st5.o['tw.u.' + A + '.focusTodaySec'] === '7';
    s5.open(A); const reopened = s5.get('tw.focusTodaySec') === '7';
    console.warn = w5;
    chk(closedAfter && stillSame && reopened, 'close() — 닫은 뒤 읽기 null · 쓰기 · 지우기 거절 · 값은 그대로 · 두 번 닫아도 안전 · 다시 열면 이어진다');
    chk(okA && closedB && backA, '열린 뒤 계정 코드가 바뀌면 닫힘으로 돌아간다(다른 계정 칸에 읽기 · 쓰기 0) — 열린 코드는 불리언이 아니라 그 코드');
    const dev = mk(mem(), { v: null }, null, true);
    chk((() => { try{ dev.get('tw.deviceId'); return false; }catch(_){ return true; } })(), '기기 공용 키는 계정 칸이 아니라 이전처럼 던진다(열림과 상관없음)');
  }

  say('── 6b. 확인 전 — 계정 칸 주인 모듈(포커스 누적 · 레벨 · 오늘 기록 전시 · 바탕화면)은 읽지도 쓰지도 않고, 확인 뒤에야 옛 PC 값이 화면 값이 된다');
  {
    const A1 = 'uaaaaaaaa1';
    const anyF = new Proxy(function(){}, { get: (t, k) => k === Symbol.toPrimitive ? (() => '') : k === 'then' ? undefined : anyF, apply: () => anyF, construct: () => anyF, has: () => true });
    const quietly = (fn) => { const w0 = console.warn; console.warn = () => {}; try{ return fn(); }finally{ console.warn = w0; } };
    const mkWorld = (openFirst) => quietly(() => {
      const st = mem(); st.setItem('tw.focusTodaySec', '600'); st.setItem('tw.advZ.v2', JSON.stringify({ slots: [{}, {}, {}], active: 1, bg: { color: '#123456' } }));
      const io = [];
      const spy = { getItem: (k) => { io.push('R ' + k); return st.getItem(k); }, setItem: (k, v) => { io.push('W ' + k); st.setItem(k, v); }, removeItem: (k) => { io.push('D ' + k); st.removeItem(k); } };
      const store = load(S.STORE).createAccountStore({ storage: spy, getAccountCode: () => A1, isWriteLocked: () => false, notifyError: () => {} });
      const T = (() => { const w = {}; new Function('window', 'module', 'localStorage', S.TOTAL)(w, undefined, null); return w.TwFocusTotal; })();
      const total = T.createFocusTotal({ focusTotalStore: store });
      st.setItem('tw.focusTodayDate', '2026-11-13');
      const W = { st, io, store, total, profiles: [], pushes: [], added: [], today: 0, intervals: 0 };
      const levelDeps = new Proxy({
        _focusTotalStarted: () => total._focusTotalStarted(), addFocusToday: (sec) => total.addFocusToday(sec),
        progress: { addSeconds: (sec) => W.added.push(sec) },   // 서버 진척(focus-progress.js) 자리 — 쌓인 초만 센다
        FOCUS_LEVEL_CAP_HOURS: total.FOCUS_LEVEL_CAP_HOURS, FOCUS_CYCLE_SEC: total.FOCUS_CYCLE_SEC, FOCUS_CYCLE_CAP: total.FOCUS_CYCLE_CAP,
        _focusSessionSec: () => 0, setFocusSessionSec: () => {},
        getMyUserId: () => A1, getDisplayName: () => 'n', _acctDetached: () => false,
      }, { get: (t, k) => (k in t ? t[k] : anyF) });
      const fa = { setMyProfile: (...a) => { W.profiles.push(a); return Promise.resolve(); } };
      const win = new Proxy({ firebaseAPI: fa }, { get: (t, k) => (k in t ? t[k] : anyF), set: (t, k, v) => { t[k] = v; return true; } });
      const doc = { getElementById: () => null, addEventListener(){}, createElement: () => anyF, body: anyF };
      W.lvl = new Function('window', 'document', 'localStorage', 'firebaseAPI', 'module', 'setTimeout', 'setInterval', S.LEVEL + '\nreturn window.TwFocusLevel;')(win, doc, null, fa, undefined, () => 0, () => 0).createFocusLevel(levelDeps);
      W.share = new Function('window', 'document', 'setInterval', 'Presence', S.SHARE + '\nreturn window.TwFocusShare;')(win, doc, () => { W.intervals++; return 0; }, undefined).createFocusShare({
        Presence: { setFocusShow: (c) => W.pushes.push(c) }, _lsSet: () => {}, _rolloverFocusToday: () => total._rolloverFocusToday(),
        officeMode: () => false, toast: () => {}, userStatus: () => '' });
      if(openFirst){ store.migrateLegacy(A1); store.open(A1); }   // 열렸지만(옮김 뒤) 모듈은 아직 시작 전
      io.length = 0;
      return W;
    });
    const pre = (W) => quietly(() => { W.total.setServerDay({ day: '2026-11-13', isoWeek: '2026-W46', dayEndsAt: 1 }); W.lvl.addFocusSeconds(5); W.total._rolloverFocusToday(); W.share._focusShowPush(true); });   // 활성 앱 신호 한 번 + 오늘 기록 전시 한 번
    const W1 = mkWorld(false); pre(W1);
    chk(W1.io.length === 0 && W1.profiles.length === 0 && W1.added.length === 0, '★ 확인 전 — 계정 칸이 닫혀 있다: 활성 앱 신호 · 오늘 기록 전시 한 번에 읽기 · 쓰기 0건 · 미전송분에 쌓기 0');
    chk(W1.st.o['tw.focusTodaySec'] === '600' && Object.keys(W1.st.o).every((k) => !k.startsWith('tw.u.')), '  ↳ 옛 PC 칸 값은 그대로이고 계정 칸은 비어 있다');
    const W2 = mkWorld(true); pre(W2);
    chk(W2.io.length === 0 && W2.profiles.length === 0 && W2.added.length === 0, '★ 칸이 열렸어도 모듈이 시작 전이면 입구에서 끝낸다 — 읽기 · 쓰기 0건 · 미전송분에 쌓기 0(활성 앱 판정 쪽 가드 없이 포커스 모듈 입구 한 곳)');
    const W3 = mkWorld(false);
    quietly(() => { W3.store.migrateLegacy(A1); W3.store.open(A1); W3.total.startFocusTotal(); });   // app-boot begin: 옮기기 → 열기 → 시작
    chk(W3.total._focusTodaySec() === 600 && W3.total._focusTotalStarted(), '★ begin 뒤 — 옛 PC 칸 값(오늘 600)이 화면 값으로 보인다');
    quietly(() => W3.lvl.addFocusSeconds(5));
    chk(W3.added.join() === '5' && W3.st.o['tw.u.' + A1 + '.focusTodaySec'] === '605', '  ↳ 시작 뒤에는 오늘치(600 + 5)를 계정 칸에 쓰고 서버에 올릴 몫(미전송분)으로 넘긴다');
    const grabF = (src, head) => { const i = src.indexOf(head); if(i < 0) return ''; let k = src.indexOf('{', i), d = 0; for(; k < src.length; k++){ if(src[k] === '{') d++; else if(src[k] === '}' && --d === 0) return src.slice(i, k + 1); } return ''; };
    const advLine = (S.MHD.match(/^const ADV = [^\n]*$/m) || [''])[0];
    const reads = [];
    const advStore = { get: (k) => { reads.push(k); return W3.st.getItem('tw.u.' + A1 + '.' + k.replace(/^tw\./, '')); }, set: () => { reads.push('W'); return true; } };
    let advRun = null;
    try{ advRun = new Function('advStore', 'FolderFree', 'ADV_KEY', 'ADV_KEY_V1', 'localStorage',
      grabF(S.MHD, 'function blankSlot(') + '\n' + grabF(S.MHD, 'function advDefault(') + '\n' + grabF(S.MHD, 'function advLoad(') + '\n' + advLine + '\nreturn ADV;')(advStore, undefined, 'tw.advZ.v2', 'tw.advZ.v1', null); }catch(_){}
    chk(/advDefault\(\)/.test(advLine) && reads.length === 0 && !!advRun && Array.isArray(advRun.slots) && !('bg' in advRun), '★ 바탕화면 — 만들 때 계정 칸을 읽지 않고 빈 기본값(받는 중 상태)으로 선다');
    /* 시작 전 advSave 는 실제로 불러 센다 — 빈 기본 ADV 가 저장본(계정 칸)을 덮지 못한다(바탕화면 배경 · 폴더는 서버가 원본이라 따로 올리지 않는다 — sim-myhome-store) */
    const wrote = [];
    const advFns = new Function('advStore', 'ADV_KEY',
      grabF(S.MHD, 'function blankSlot(') + '\n' + grabF(S.MHD, 'function advDefault(') + '\nlet advStarted = false;\nconst ADV = advDefault();\n' + grabF(S.MHD, 'function advSave(') +
      '\nreturn { save: advSave, start(){ advStarted = true; } };');
    const advFn = advFns({ set: (k, v) => { wrote.push(k); return true; } }, 'tw.advZ.v2');
    advFn.save();
    chk(wrote.length === 0, '  ↳ 시작 전에는 advSave 가 0건(빈 기본값이 저장본을 덮지 못한다)');
    advFn.start(); advFn.save();
    chk(wrote.length === 1, '  ↳ 시작 뒤에는 나간다');
    const sf0 = quietly(() => mkWorld(false));
    chk(sf0.pushes.length === 0 && sf0.intervals === 0, '  ↳ 오늘 기록 전시는 만들 때 보내지도 인터벌을 걸지도 않는다');
    quietly(() => sf0.share.startFocusShare());
    chk(sf0.pushes.length === 1 && sf0.intervals === 1, '  ↳ 시작 함수가 첫 보내기 한 번 + 15초 인터벌 하나를 건다');
  }

  say('── 6d. S-3b — 최근 쓴 캐릭터 색 · 지금 쓰는 상호작용 책상은 계정 칸에서 읽고 쓴다');
  {
    const S3B = ['tw.charColorHistory', 'tw.activeInteractionDesk'];
    chk(S3B.every((k) => M.MOVED_KEYS.includes(k) && M.ACCOUNT_KEYS.includes(k)), '★ 둘 모두 옮긴 표(MOVED_KEYS)에 있다 — 0.12 에서 올라온 PC 값이 계정 칸으로 간다');
    const st = mem(); const code = { v: null }; const s = mk(st, code);
    st.o['tw.charColorHistory'] = '["#ff0000","#00ff00"]'; st.o['tw.activeInteractionDesk'] = 'bench2'; st.o['tw.animalCheatUnlock'] = '1'; st.o['tw.chatFontSize'] = '14';
    const r = s.migrateLegacy(A); code.v = A;
    chk(S3B.every((k) => r.moved.includes(k)) && s.get('tw.charColorHistory') === '["#ff0000","#00ff00"]' && s.get('tw.activeInteractionDesk') === 'bench2', '★ 옛 PC 값이 들어간 계정 칸에 같은 값으로 이어진다(잃지 않는다)');
    chk(S3B.every((k) => !(k in st.o)) && st.o['tw.chatFontSize'] === '14' && !('tw.animalCheatUnlock' in st.o) && s.get('tw.animalCheatUnlock') === '1', '  ↳ PC 칸에서는 지운다 · 기기 설정은 그대로 · 동물 숨김 해금(animalCheatUnlock)은 S-4a 가 옮겼다 — 다음 절');
    code.v = B;
    chk(S3B.every((k) => s.get(k) === null), '  ↳ 다른 계정(B)에게는 안 보인다');
  }

  say('── 6d. S-3c — 내 배너 그림 · 시크릿룸 같이 듣기 · 기념일 보기는 계정 칸에서 읽고 쓴다');
  {
    const S3C = ['tw.myAdBannerImg', 'tw.secretRoomMusic', 'tw.annivView'];
    chk(S3C.every((k) => M.MOVED_KEYS.includes(k) && M.ACCOUNT_KEYS.includes(k)), '★ 셋 모두 옮긴 표(MOVED_KEYS)에 있다 — 0.12 에서 올라온 PC 값이 계정 칸으로 간다');
    const st = mem(); const code = { v: null }; const s = mk(st, code);
    st.o['tw.myAdBannerImg'] = 'data:image/png;base64,AAAA'; st.o['tw.secretRoomMusic'] = '1'; st.o['tw.annivView'] = 'list'; st.o['tw.theme'] = 'dark';
    const r = s.migrateLegacy(A); code.v = A;
    chk(S3C.every((k) => r.moved.includes(k)) && s.get('tw.myAdBannerImg') === 'data:image/png;base64,AAAA' && s.get('tw.secretRoomMusic') === '1' && s.get('tw.annivView') === 'list', '★ 옛 PC 값이 들어간 계정 칸에 같은 값으로 이어진다(잃지 않는다)');
    chk(S3C.every((k) => !(k in st.o)) && st.o['tw.theme'] === 'dark', '  ↳ PC 칸에서는 지운다 · 기기 설정(테마)은 그대로');
    code.v = B;
    chk(S3C.every((k) => s.get(k) === null), '  ↳ 다른 계정(B)에게는 안 보인다');
  }

  say('── 6d. S-3e(일부) — 책상 프리셋 · 동물 프리셋은 계정 칸 위의 JSON 칸에서 읽고 쓴다');
  {
    const S3E = ['tw.deskPresets', 'tw.animalPresets', 'tw.savedDesks', 'tw.savedItems', 'tw.savedParts'];
    chk(S3E.every((k) => M.MOVED_KEYS.includes(k) && M.ACCOUNT_KEYS.includes(k)), '★ 둘 다 옮긴 표(MOVED_KEYS)에 있다 — 0.12 에서 올라온 PC 값이 계정 칸으로 간다');
    const st = mem(); const code = { v: null }; const s = mk(st, code);
    const deskP = JSON.stringify([{ name: '내 책상', deskGlb: 'GLB' }, null, null, null, null]), animP = JSON.stringify({ 1: { name: '토끼' } });
    st.o['tw.deskPresets'] = deskP; st.o['tw.animalPresets'] = animP; st.o['tw.savedDesks'] = '[{"id":"d1"}]'; st.o['tw.savedItems'] = '[{"id":"i1"}]'; st.o['tw.savedParts'] = '[{"id":"p1"}]';
    const r = s.migrateLegacy(A); code.v = A;
    chk(S3E.every((k) => r.moved.includes(k)) && s.get('tw.deskPresets') === deskP && s.get('tw.animalPresets') === animP && s.get('tw.savedDesks') === '[{"id":"d1"}]' && s.get('tw.savedItems') === '[{"id":"i1"}]' && s.get('tw.savedParts') === '[{"id":"p1"}]', '★ 옛 PC 값이 들어간 계정 칸에 같은 값으로 이어진다(잃지 않는다)');
    chk(S3E.every((k) => !(k in st.o)), '  ↳ PC 칸에서는 지운다 — 코드로 추가한 책상 · 아이템 · 파츠도 이 계정 칸으로(카탈로그 사본은 읽을 때 거른다 — commission.js · premium-assets.js)');
    /* 실물 json-store.js 를 계정 칸 위에 얹어 굴린다 — 닫힘 · 열림 · 다른 계정 */
    let J = null;
    try{ const w = {}; new Function('window', 'module', S.JSONSTORE)(w, undefined); J = w.TwJsonStore; }catch(_){}
    const st2 = mem(); const code2 = { v: A }; const closed = M.createAccountStore({ storage: st2, getAccountCode: () => code2.v, isWriteLocked: () => false, notifyError: () => {} });
    const w0 = console.warn; console.warn = () => {};
    const js = J.createJsonStore({ storage: () => closed.asStorage() });
    const rd0 = js.load('tw.animalPresets', {}), wr0 = js.save('tw.animalPresets', { 1: { name: 'x' } });
    chk(rd0.ok === true && JSON.stringify(rd0.list) === '{}' && wr0.ok === false && wr0.err && wr0.err.name === 'AccountStoreRefused' && !Object.keys(st2.o).length, '★ 계정 칸이 닫힌 동안(확인 전) 프리셋 읽기는 빈 칸 · 쓰기는 «저장 못 함» 결과 — PC 칸에는 아무것도 안 쓴다');
    closed.open(A);
    const wr1 = js.save('tw.animalPresets', { 1: { name: '토끼' } }), rd1 = js.load('tw.animalPresets', {});
    chk(wr1.ok === true && rd1.list[1].name === '토끼' && ('tw.u.' + A + '.animalPresets' in st2.o) && !('tw.animalPresets' in st2.o), '  ↳ 열린 뒤에는 계정 칸에 저장되고 같은 값으로 읽힌다');
    code2.v = B; closed.open(B);
    chk(js.load('tw.animalPresets', {}).list[1] === undefined, '  ↳ 다른 계정(B)에게는 안 보인다');
    console.warn = w0;
  }

  say('── 6c. migrateLegacy 를 부르는 곳 — 읽는 모듈보다 먼저 · 코드 없으면 안 함 · 로그아웃은 올리기 앞 · 지우기보다 앞');
  {
    // ① 부팅 — app.js 의 그 줄을 실물 글로 뽑아 진짜 계정 칸 위에서 돌린다
    /* 0.13 — 옮기기는 계정 확인 뒤 app-boot 가 서버가 돌려준 코드로 한다(읽는 모듈의 시작보다 앞 — 순서는 sim-app-boot.js). app.js 는 그 연결 한 줄만 둔다. */
    const line = (S.APP.match(/^ {2}migrateLegacy: \(code\)=>accountStoreMod\.migrateLegacy\(code\),$/m) || [])[0];
    chk(!!line && S.APP.split(line).length === 2, '① app.js 에 옮기기 연결이 한 줄 있다(app-boot 가 서버 계정 코드로 부른다)');
    { const sp = S.SETTINGS;
      chk(/settingsAccountStore\.setQuiet\(MY_AD_BANNER_KEY,/.test(sp) && !/settingsAccountStore\.set\(MY_AD_BANNER_KEY,/.test(sp), '① 배너 그림은 setQuiet — 실패를 «저장 공간이 부족해요» 로 알려 E-SYS-10 이 겹치지 않는다'); }
    chk(/TwJsonStore\.createJsonStore\(\{ storage: \(\)=>accountStoreMod\.asStorage\(\{ quiet: true \}\) \}\)/.test(S.APP), '① JSON 칸(프리셋)은 asStorage({ quiet: true }) — 프리셋이 자기 번호로 알려 E-SYS-10 이 겹치지 않는다');
    const mkBoot = (code) => {
      const st = mem(); st.setItem('tw.focusTodaySec', '7777'); st.setItem('tw.advZ.v2', '{"a":1}');
      const M = load(S.STORE);
      const store = M.createAccountStore({ storage: st, getAccountCode: () => code, isWriteLocked: () => false, notifyError: () => {} });
      if(line) new Function('accountStoreMod', 'return ' + line.trim().replace(/^migrateLegacy: /, '').replace(/,$/, ''))(store)(code);
      if(code){ const w0 = console.warn; console.warn = () => {}; store.open(code); console.warn = w0; }   // app-boot 가 옮긴 직후 여는 것까지
      return { st, store };
    };
    let b = mkBoot(null);
    chk(b.st.o['tw.focusTodaySec'] === '7777' && !(MIG(load(S.STORE)) in b.st.o) && Object.keys(b.st.o).every((k) => !k.startsWith('tw.u.')), '★ 로그인 전(코드 없는 PC) — 아무것도 옮기지 않고 PC 칸 그대로(다음에 코드가 생기면 그때)');
    b = mkBoot(A);
    chk(b.st.o['tw.u.' + A + '.focusTodaySec'] === '7777' && !('tw.focusTodaySec' in b.st.o) && b.st.o['tw.u.' + A + '.advZ.v2'] === '{"a":1}', '★ 코드가 있는 PC — 그 계정 칸으로 옮기고 PC 칸은 비운다');
    chk(b.store.get('tw.focusTodaySec') === '7777', '  ↳ 읽는 모듈이 곧바로 옮긴 값을 본다');
    b.st.setItem('tw.focusTodaySec', '1'); b.store.migrateLegacy(A);
    chk(b.st.o['tw.u.' + A + '.focusTodaySec'] === '7777', '  ↳ 두 번째는 덮지 않는다');

    // ② 로그아웃 — _loginDoLogout 을 실물 글로 돌려 부른 차례를 본다
    const any = (() => { const f = function(){ return P; }; const P = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? (() => '') : k === 'then' ? undefined : k === 'length' ? 0 : P, apply: () => P, construct: () => P, set: () => true, has: () => true }); return P; })();
    const st = mem(); st.setItem('tw.myUserId', A);
    const rec = [];
    const deps = {};
    (S.ACC.match(/deps\.([\w$]+)/g) || []).forEach((m) => { deps[m.slice(5)] = any; });
    Object.assign(deps, {
      MY_USER_ID_KEY: 'tw.myUserId', getMyUserId: () => st.getItem('tw.myUserId'),
      accountLegacyStore: { migrateLegacy: (c) => { rec.push('migrate:' + c); return {}; } },
      plMod: { st: {}, reset(){}, flushPending: () => new Promise((r) => setTimeout(() => { rec.push('plFlushDone'); r(); }, 5)) },
      setAcctDetached: (v) => { if(v) rec.push('wipe'); },
      leaveFlush: new Function('window', 'module', S.LEAVE + '\nreturn window.TwLeaveFlush;')({}, undefined),   // 올리기 상한 한 벌(shared/leave-flush.js) — 진짜로 기다린다
      focusLevelMod: () => ({ DANCE_NOTIFIED_KEY: 'x1', DANCE_REPAIR_KEY: 'x2' }),
      acctStateMod: { INVITE_PASS_KEY: 'x3', LICENSE_KEY_STORAGE: 'x4' },
      LOGIN_EMAIL_KEY: 'x6', LOGIN_UID_KEY: 'x7',
    });
    const win = { firebaseAPI: { deviceSessionLost: () => true, authSignOut(){}, chatHistory: { wipeAll(){} } } };
    let acc = null;
    try{
      acc = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'setTimeout', 'module',
        S.ACC + '\nreturn window.TwAccount;')(win, any, st, any, win.firebaseAPI, (f) => 0, undefined).createAccount(deps);
    }catch(e){ chk(false, 'account.js 를 만들지 못했다 — ' + e.message); }
    if(acc){
      const lo = await acc._loginDoLogout({ force: true });
      chk(lo && lo.ok, '로그아웃이 끝난다');
      chk(rec.join() === 'migrate:' + A + ',plFlushDone,wipe', '★ 차례: 옛 값 옮기기 → 플레이리스트 마지막 올리기가 끝남 → 지우기(wipe)  [' + rec.join(' → ') + ']');
    }
    st.o = {}; 
    const accOut = async () => {
      const r2 = []; deps.accountLegacyStore = { migrateLegacy: (c) => { r2.push('migrate:' + c); return {}; } };
      const a2 = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'setTimeout', 'module', S.ACC + '\nreturn window.TwAccount;')(win, any, st, any, win.firebaseAPI, (f) => 0, undefined).createAccount(deps);
      await a2._loginDoLogout({ force: true }); return r2;
    };
    chk((await accOut()).length === 0, '  ↳ 로그인 전(이 PC 에 코드 없음)의 로그아웃은 옮기기를 부르지 않는다');
  }

}
function MIG(M){ return M.MIGRATED_KEY; }

(async () => {
await judge(SRC0);

say('── 8. mutation test');
const BREAKS = [
  ['STORE', "if(!quiet && !writeFailing){ writeFailing = true; notifyError('E-SYS-10', e); }", "", 'PC 쓰기 실패를 알리지 않음'],
  ['STORE', "if(!quiet && !writeFailing){ writeFailing = true; notifyError('E-SYS-10', e); }", "notifyError('E-SYS-10', e);", '이어지는 실패마다 · quiet 에도 알림'],
  ['STORE', "    writeFailing = false;\n    return true;", "    return true;", '다시 써져도 알림이 안 풀림'],
  ['STORE', "function remove(key){ return write(key, (c) => storage.removeItem(c), false); }", "function remove(key){ return write(key, (c) => storage.removeItem(c), true); }", '지우기 실패를 알리지 않음'],
  ['STORE', "const quiet = !!(opts && opts.quiet);", "const quiet = false;", 'asStorage({quiet}) 가 알림을 또 띄움'],
  ['SETTINGS', "settingsAccountStore.setQuiet(MY_AD_BANNER_KEY,", "settingsAccountStore.set(MY_AD_BANNER_KEY,", '배너 그림 실패에 알림이 두 번'],
  ['APP', "accountStoreMod.asStorage({ quiet: true })", "accountStoreMod.asStorage()", 'JSON 칸 프리셋 실패에 알림이 두 번'],
  ['APP', "  migrateLegacy: (code)=>accountStoreMod.migrateLegacy(code),\n", "  migrateLegacy: (code)=>{},\n", '부팅 때 옛 값을 안 옮김'],
  ['ACC', "  if(uid) accountLegacyStore.migrateLegacy(uid);\n", "", '로그아웃이 옛 값을 안 옮김'],
  ['ACC', "  if(uid) accountLegacyStore.migrateLegacy(uid);\n  if(uid){\n    const fl = await _acctFlushToServer();", "  if(uid){\n    const fl = await _acctFlushToServer();\n    accountLegacyStore.migrateLegacy(uid);", '로그아웃이 올린 뒤에 옮김(순서 뒤집기)'],
  ['ACC', "const fl = await _acctFlushToServer();", "const fl = (_acctFlushToServer(), { timedOut:false });", '플레이리스트 마지막 올리기를 안 기다리고 지움'],
  ['STORE', "function cellName(code, key){ return CELL_PREFIX + code + '.' + key.replace(/^tw\\./, ''); }", "function cellName(code, key){ return key; }", '계정 코드를 칸 이름에 안 넣음(PC 한 칸)'],
  ['STORE', "return validCode(code) ? cellName(code, key) : null;\n  }\n  function closedFor(key){\n    if(opened !== null && opened === getAccountCode()) return false;", "return validCode(code) ? cellName(code, key) : key;\n  }\n  function closedFor(key){\n    return false;", '로그인 전에 PC 칸을 씀(열림 장치도 없는 모양)'],
  ['STORE', "const CODE_RE = /^u[0-9a-z]{8,40}$/i;", "const CODE_RE = /^.*$/;", '코드 모양을 안 봄(점 · 슬래시)'],
  ['STORE', "if(!isAccountKey(key)) throw new Error('[계정 칸] 계정별 키가 아니다 — ' + key);", "", '모르는 키 · 기기 공용 키를 받음'],
  ['STORE', "'tw.demojiSfx', 'tw.firstRun013', 'tw.me', ", "'tw.firstRun013', 'tw.me', ", '효과음 켜기를 어느 표에도 안 올림'],
  ['STORE', "'tw.playlistCur', 'tw.secretRoomMusic', 'tw.annivView',", "'tw.playlistSets', 'tw.playlistCur', 'tw.secretRoomMusic', 'tw.annivView',", '죽은 플레이리스트 이름을 표에 되살림'],
  ['STORE', "'tw.playlistCur', 'tw.secretRoomMusic', 'tw.annivView',", "'tw.playlistCur', 'tw.secretRoomMusic',", '기념일 보기 키를 분류에서 뺌'],
  ['STORE', "if(have !== null) res.kept.push(k);", "if(false) res.kept.push(k);", '계정 칸 값을 덮어씀'],
  ['STORE', "'tw.charColorHistory', 'tw.activeInteractionDesk',", "'tw.activeInteractionDesk',", '최근 캐릭터 색이 옮긴 표에서 빠짐'],
  ['STORE', "'tw.charColorHistory', 'tw.activeInteractionDesk',", "'tw.charColorHistory',", '상호작용 책상이 옮긴 표에서 빠짐'],
  ['STORE', "'tw.myAdBannerImg', 'tw.secretRoomMusic', 'tw.annivView',", "'tw.secretRoomMusic', 'tw.annivView',", '내 배너 그림이 옮긴 표에서 빠짐'],
  ['STORE', "'tw.myAdBannerImg', 'tw.secretRoomMusic', 'tw.annivView',", "'tw.myAdBannerImg', 'tw.annivView',", '시크릿룸 같이 듣기가 옮긴 표에서 빠짐'],
  ['STORE', "'tw.myAdBannerImg', 'tw.secretRoomMusic', 'tw.annivView',", "'tw.myAdBannerImg', 'tw.secretRoomMusic',", '기념일 보기가 옮긴 표에서 빠짐'],
  ['STORE', "const todo = MOVED_KEYS.filter(k => !done.includes(k));", "const todo = MOVED_KEYS.slice();", '두 번 돎'],
  ['STORE', "'tw.focusTodaySec', 'tw.focusTodayDate', 'tw.pomo'", "'tw.focusTodaySec', 'tw.pomo'", '옮긴 표에서 오늘 날짜 빠짐'],
  ['STORE', "'tw.pomo', 'tw.pomoRun', 'tw.mobileKey'", "'tw.mobileKey'", '옮긴 표에서 뽀모도로 키 빠짐'],
  ['STORE', "'tw.pomoRun', 'tw.mobileKey', 'tw.advZ.v2'", "'tw.pomoRun', 'tw.advZ.v2'", '옮긴 표에서 폰 연결 키 빠짐'],
  ['STORE', "'tw.deskPresets', 'tw.animalPresets',\n  'tw.savedDesks'", "'tw.animalPresets',\n  'tw.savedDesks'", '책상 프리셋이 옮긴 표에서 빠짐'],
  ['STORE', "'tw.deskPresets', 'tw.animalPresets',\n  'tw.savedDesks'", "'tw.deskPresets',\n  'tw.savedDesks'", '동물 프리셋이 옮긴 표에서 빠짐'],
  ['STORE', "'tw.savedDesks', 'tw.savedItems', 'tw.savedParts']);   // 코드로", "'tw.savedItems', 'tw.savedParts']);   // 코드로", '저장한 책상이 옮긴 표에서 빠짐'],
  ['STORE', "'tw.savedDesks', 'tw.savedItems', 'tw.savedParts']);   // 코드로", "'tw.savedDesks', 'tw.savedParts']);   // 코드로", '저장한 아이템이 옮긴 표에서 빠짐'],
  ['STORE', "setItem: (k, v) => { if(!write(k, (c) => storage.setItem(c, String(v)), quiet)) throw refused(k); }", "setItem: (k, v) => { write(k, (c) => storage.setItem(c, String(v)), quiet); }", '닫힌 계정 칸에 쓰고도 «저장됨» 으로 둠'],
  ['STORE', "if(all) handled.push(p);", "handled.push(p);", '못 옮긴 접두도 처리함에 올림'],
  ['STORE', "k.length > p.length && k.startsWith(p)) names.push(k)", "k.startsWith(p)) names.push(k)", '접두만 있는 이름도 옮김'],
  ['STORE', "const todoPrefixes = MOVED_KEY_PREFIXES.filter(p => !done.includes(p));", "const todoPrefixes = [];", '접두 키를 안 옮김'],
  ['STORE', "'tw.chatTab.', 'tw_chat_read:', 'tw_chat_join:']);", "'tw.chatTab.', 'tw_chat_read:']);", '입장 표시 접두가 옮길 표에서 빠짐'],
  ['STORE', "const todo = MOVED_KEYS.filter(k => !done.includes(k));", "const todo = MOVED_KEYS.slice();", '두 번 돎'],
  ['STORE', "try{ storage.removeItem(k); }catch(_){}\n      return true;", "return true;", '옮기고 PC 칸을 안 지움'],
  ['STORE', "catch(_){ return false; }   // 못 쓰면 옛 칸을 지우지 않고 다음에 다시", "catch(_){}", '못 써도 옛 칸을 지움'],
  ['STORE', "const todo = MOVED_KEYS.filter(k => !done.includes(k));", "const todo = MOVED_KEYS.slice();", '두 번 돎'],
  ['STORE', "'tw.focusPendingSec',", "", '못 올린 집중 시간 키가 계정별 표에서 빠짐'],
  ['STORE', "  'tw.focusTodaySec', 'tw.focusTodayDate', 'tw.advZ.v2', 'tw.advZ.v1',\n", "  'tw.focusTotalSec', 'tw.focusSyncedSec', 'tw.focusTodaySec', 'tw.focusTodayDate', 'tw.advZ.v2', 'tw.advZ.v1',\n", '걷은 옛 누적 키가 표에 되살아남'],
  ['TOTAL', "_day = _normDay(focusTotalStore.get(FOCUS_TODAY_DATE_KEY));", "_day = _normDay(localStorage.getItem(FOCUS_TODAY_DATE_KEY));", '오늘치를 다시 PC 칸에서 읽음'],
  ['TOTAL', "focusTotalStore.set(k, v);", "localStorage.setItem(k, v);", '누적 모듈이 PC 칸에 씀'],
  ['MHD', "  advStore.set(ADV_KEY, JSON.stringify(ADV));\n}", "  try{ localStorage.setItem(ADV_KEY, JSON.stringify(ADV)); }catch(_){}\n}", '바탕화면이 PC 칸에 저장'],
  ['STORE', "if(!cell || closedFor(key) || isWriteLocked()) return false;\n    try{ op(cell); }", "if(!cell || closedFor(key)) return false;\n    try{ op(cell); }", '놓은 틈에도 set 이 통과'],
  ['STORE', "if(!cell || closedFor(key) || isWriteLocked()) return false;\n    try{ op(cell); }", "if(!cell || isWriteLocked()) return false;\n    try{ op(cell); }", '닫힌 동안에도 set 이 통과'],
  ['STORE', "    if(!cell || closedFor(key)) return null;", "    if(!cell) return null;", '닫힌 동안에도 get 이 통과'],
  ['STORE', "if(!validCode(code) || code !== getAccountCode()){", "if(!validCode(code)){", '다른 코드로도 열림'],
  ['MHD', "  advStore.set(ADV_KEY, JSON.stringify(ADV));\n}", "  try{ localStorage.setItem(ADV_KEY, JSON.stringify(ADV)); }catch(_){}\n}", '바탕화면 저장이 PC 칸(동작 판정)'],
  ['TOTAL', "  if(!_focusTotalStarted) return _focusTodaySec;   // 계정 칸이", "  // ", '오늘치 롤오버가 확인 전에도 계정 칸을 읽고 씀'],
  ['LEVEL', "  if(!_focusTotalStarted()) return;   // 계정 확인 전", "  // ", '쌓기가 확인 전에도 돎'],
  ['MHD', "const ADV = advDefault();", "const ADV = advLoad();", '바탕화면을 만들 때 읽음'],
  ['MHD', "  if(!advStarted) return;\n  advStore", "  advStore", '시작 전에도 advSave'],
  ['SHARE', "function startFocusShare(){\n  _focusShowPush(true);", "function startFocusShare(){\n  ", '오늘 기록 전시 첫 보내기가 시작에서 빠짐'],
  ['SHARE', "(function bindFocusShow(){", "_focusShowPush(true);\n(function bindFocusShow(){", '오늘 기록 전시 첫 보내기가 만들 때 나감'],
  ['STORE', "    if(opened !== null && opened === getAccountCode()) return false;", "    return false;", '열림 장치를 끔(늘 열림)'],
  ['STORE', "function close(){ opened = null; }", "function close(){}", 'close 가 닫지 않음'],
  ['STORE', "    if(opened !== null && opened === getAccountCode()) return false;", "    if(opened !== null) return false;", '열린 뒤 코드가 바뀌어도 열린 채'],
];
const caught = [];
for(const [where, from, to, what] of BREAKS){
  if(SRC0[where].indexOf(from) < 0){ chk(false, '깨 볼 글을 못 찾음 — ' + what); continue; }
  const S = Object.assign({}, SRC0); S[where] = S[where].split(from).join(to);
  quiet = true; qfail = 0;
  try{ await judge(S); }catch(_){ qfail++; }
  quiet = false;
  caught.push([what, qfail]);
}
const missed = caught.filter(([, k]) => k === 0).map(([w]) => w);
chk(caught.length === BREAKS.length && !missed.length, 'mutation test ' + BREAKS.length + '가지를 다 잡는다' + (missed.length ? ' — 못 잡음: ' + missed.join(' · ') : ''));

console.log(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('✗ 검사 자체가 죽음: ' + (e && e.stack || e)); process.exit(1); });
