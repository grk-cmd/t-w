/* ═══ 🌅 sim-day-start.js — 하루 시작 시각(focus/day-start.js · B-1210-6 · 서버 #1396) ═══
   [왜] 하루가 바뀌는 시각을 사람마다 고른다. 범위 · 쿨다운은 서버 값이고, 바꾸기 전에 한 번 묻고, 늦은 답이 새 상태를 덮지 않아야 한다.
   ・1절: 순수 — 시각 글(hourText) · 하루 끝 글(endText — 꺼짐 · 켜짐 · 모름) · 화면 한 벌(viewOf — 불러오는 중 · 못 불러옴 · 범위 끝 · 쿨다운 · 적용 전)
   ・2절: 모듈 — 가짜 화면 · 가짜 서버로 돌린다(기능 꺼짐 · 탭 열기 · −/+ · 묻기 · 바꾸기 · 쿨다운 · 실패 · 늦은 답 · 계정 바뀜)
   ・3절: 잇기 — html 칸 · 싣는 순서 · smoke PRELOAD · app.js 가 만들고 두 화면에 끝 시각 글을 넘긴다
   ・4절: mutation test
   [실행] node checks/run.js sim-day-start */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0, quiet = false, qfail = 0;
const say = (s) => { if(!quiet) console.log(s); };
const chk = (ok, msg) => { if(quiet){ if(!ok) qfail++; return; } ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for(const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, path.join(__dirname, '../apps/desktop/app/parts', f), path.join(__dirname, '../apps/desktop/app', f), path.join(__dirname, f)]) if(fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const SRC = {};
for(const f of ['focus/day-start.js', 'app.js', 'desk-companion-prototype.html', 'smoke.js']){
  SRC[f] = read(f);
  if(SRC[f] == null){ say('  ? 원본 못 찾음 — ' + f); process.exit(2); }
}
const load = (src) => { const w = {}; new Function('window', 'module', src)(w, undefined); return w.TwDayStart; };
const flush = () => new Promise((r) => setImmediate(r));

const DS = (o) => Object.assign({ hour: 6, minHour: 0, maxHour: 8, cooldownDays: 7, nextHour: null, nextFrom: null, changeableAt: null }, o || {});
const NOW = Date.UTC(2026, 11, 20, 3, 0, 0);

function mkEnv(src, opt){
  const o = opt || {};
  const D = load(src);
  const ids = ['fsDay', 'fsDayVal', 'fsDayMinus', 'fsDayPlus', 'fsDayApply', 'fsDayNote', 'fsDayRetry', 'fsDayAsk', 'fsDayAskText', 'fsDayYes', 'fsDayNo'];
  const els = {};
  for(const id of ids) els[id] = { hidden: id === 'fsDay' || id === 'fsDayAsk' || id === 'fsDayRetry', disabled: false, textContent: '', onclick: null };
  const env = { els, gets: [], puts: [], toasts: [], errs: [], tabFns: [], me: 'ME01', on: o.on !== false, now: NOW, getQ: [], putQ: [] };
  /* 서버 답은 줄에 쌓아 두고 손으로 푼다(늦은 답을 만들 수 있게) */
  const api = {
    fetchDayStart: (uid) => new Promise((res, rej) => { env.gets.push(uid); env.getQ.push({ res, rej }); }),
    saveDayStart: (uid, hour) => new Promise((res) => { env.puts.push({ uid, hour }); env.putQ.push(res); }),
  };
  env.mod = D.createDayStart({
    api, me: () => env.me, enabled: () => env.on, el: (id) => els[id],
    onTabShown: (fn) => env.tabFns.push(fn), now: () => env.now,
    toast: (m) => env.toasts.push(m), notifyError: (c, e) => env.errs.push([c, e]),
  });
  env.tab = (k) => env.tabFns.forEach((f) => f(k));
  env.answer = async (v) => { env.getQ.shift().res(v); await flush(); };
  env.failGet = async (e) => { env.getQ.shift().rej(e || Object.assign(new Error('x'), { status: 503 })); await flush(); };
  env.answerPut = async (r) => { env.putQ.shift()(r); await flush(); };
  env.click = (id) => els[id].onclick();
  return env;
}

async function judge(src){
  const D = load(src);
  say('── 1. 순수');
  {
    const H = D.hourText;
    chk(H(0) === '0시' && H(1) === '오전 1시' && H(6) === '오전 6시' && H(8) === '오전 8시' && H(11) === '오전 11시' && H(12) === '낮 12시' && H(13) === '오후 1시' && H(23) === '오후 11시', '시각 글 — 0시 · 오전 · 낮 12시 · 오후');
    chk([-1, 24, 6.5, '6', null, undefined].every((x) => H(x) === null), '  범위 밖 · 정수 아님은 null');
    const T = { day: '2026-12-20', isoWeek: '2026-W51', dayEndsAt: 1, endHour: 7 };
    chk(D.endText(T, false) === '오전 6시' && D.endText(null, false) === '오전 6시', '하루 끝 글 — 기능이 꺼져 있으면 지금 서버 시각(오전 6시)');
    chk(D.endText(T, true) === '오전 7시' && D.endText(Object.assign({}, T, { endHour: 0 }), true) === '0시', '  켜져 있으면 서버 «오늘» 의 endHour');
    chk(D.endText(Object.assign({}, T, { endHour: null }), true) === null && D.endText(null, true) === null, '  켜져 있고 모르면 null(6시로 짐작하지 않는다)');

    const V = D.viewOf;
    const ld = V({ load: 'loading' }, NOW), fl = V({ load: 'failed' }, NOW);
    chk(ld.val === '불러오는 중' && ld.minusOff && ld.plusOff && ld.applyOff && !ld.retry, '불러오는 중 — 버튼 모두 막힘');
    chk(fl.val === '불러오지 못했어요' && fl.applyOff && fl.retry, '못 불러옴 — [다시 시도] · 버튼 막힘(빈 값 ≠ 실패)');
    const r = V({ load: 'ready', v: DS(), draft: 6 }, NOW);
    chk(r.val === '오전 6시' && !r.minusOff && !r.plusOff && r.applyOff && /다음 날부터 적용돼요/.test(r.note) && /7일 동안은/.test(r.note), '받음 — 지금 시각 · 같은 값이면 [바꾸기] 막힘 · 안내에 쿨다운 날 수(서버 값)');
    chk(V({ load: 'ready', v: DS({ cooldownDays: 3 }), draft: 6 }, NOW).note.includes('3일'), '  쿨다운 날 수는 서버가 준 값 그대로');
    chk(V({ load: 'ready', v: DS(), draft: 0 }, NOW).minusOff && V({ load: 'ready', v: DS(), draft: 8 }, NOW).plusOff && !V({ load: 'ready', v: DS(), draft: 8 }, NOW).minusOff, '범위 끝(서버 minHour · maxHour)에서 − · + 막힘');
    chk(!V({ load: 'ready', v: DS(), draft: 7 }, NOW).applyOff, '  다른 시각을 고르면 [바꾸기] 열림');
    chk(V({ load: 'ready', v: DS(), draft: 7, busy: true }, NOW).applyOff, '  보내는 중엔 막힘');
    const lockedAt = NOW + 86400000;
    const lk = V({ load: 'ready', v: DS({ nextHour: 7, nextFrom: '2026-12-21', changeableAt: lockedAt }), draft: 3 }, NOW);
    chk(lk.val === '오전 7시' && lk.minusOff && lk.plusOff && lk.applyOff && /12월 21일부터 오전 7시에 하루가 시작돼요/.test(lk.note) && /다시 바꿀 수 있어요/.test(lk.note), '쿨다운 중 — 적용 전 시각을 보이고 모두 막힘 · 언제부터인지 · 언제 다시 바꿀 수 있는지');
    chk(!V({ load: 'ready', v: DS({ hour: 7, changeableAt: NOW - 1 }), draft: 6 }, NOW).applyOff, '  쿨다운이 지났으면 다시 열림(서버 changeableAt 기준)');
    chk(/12월 21일 오후 3시 30분부터 다시 바꿀 수 있어요/.test(V({ load: 'ready', v: DS({ changeableAt: Date.UTC(2026, 11, 21, 6, 30) }), draft: 6 }, NOW).note), '  다시 바꿀 수 있는 때는 한국 시각으로(06:30Z → 오후 3시 30분 · PC 시간대 무관)');
    const out = V({ load: 'ready', v: DS({ hour: 10, maxHour: 8 }), draft: 9 }, NOW);
    chk(out.plusOff && out.applyOff && !out.minusOff, '  서버 값이 범위 밖이면(범위를 줄인 뒤 옛 값) 범위 안으로 들어올 때까지 [바꾸기] 막힘');
    chk(V({ load: 'ready', v: DS(), draft: 7, asking: true }, NOW).ask === '오전 7시로 바꿀까요? 다음 날부터 적용되고 7일 동안 다시 못 바꿔요.', '묻기 문구 — 고른 시각 · 다음 날부터 · 쿨다운 날 수');
  }

  say('── 2. 모듈');
  {
    const off = mkEnv(src, { on: false });
    off.tab('focus');
    chk(off.gets.length === 0 && off.els.fsDay.hidden, '기능 표 dayStart 가 꺼져 있으면 줄을 숨기고 요청 0');

    const e = mkEnv(src);
    e.tab('display');
    chk(e.gets.length === 0, '다른 탭을 열면 읽지 않는다');
    e.tab('focus');
    chk(e.gets.length === 1 && e.gets[0] === 'ME01' && !e.els.fsDay.hidden && e.els.fsDayVal.textContent === '불러오는 중' && e.els.fsDayApply.disabled, '포커싱 탭을 열면 한 번 읽는다 · 그동안 «불러오는 중»');
    await e.answer(DS());
    chk(e.els.fsDayVal.textContent === '오전 6시' && e.els.fsDayApply.disabled && !e.els.fsDayMinus.disabled && /7일/.test(e.els.fsDayNote.textContent), '  답이 오면 지금 시각 · [바꾸기] 막힘');
    e.click('fsDayPlus');
    chk(e.els.fsDayVal.textContent === '오전 7시' && !e.els.fsDayApply.disabled && e.puts.length === 0, '+ 를 누르면 한 시간 늦게 · 아직 보내지 않는다');
    e.click('fsDayApply');
    chk(!e.els.fsDayAsk.hidden && /오전 7시로 바꿀까요/.test(e.els.fsDayAskText.textContent) && e.puts.length === 0, '[바꾸기] — 먼저 묻는다(보내지 않음)');
    e.click('fsDayNo');
    chk(e.els.fsDayAsk.hidden && e.puts.length === 0 && e.els.fsDayVal.textContent === '오전 7시', '  [취소] — 묻기를 닫고 보내지 않는다');
    e.click('fsDayApply'); e.click('fsDayYes');
    chk(e.puts.length === 1 && e.puts[0].hour === 7 && e.puts[0].uid === 'ME01' && e.els.fsDayApply.disabled && e.els.fsDayPlus.disabled && e.els.fsDayAsk.hidden, '  [바꾸기] 확인 — PUT 한 번(시각 7) · 보내는 중엔 버튼이 막힘');
    e.click('fsDayYes');
    chk(e.puts.length === 1, '  보내는 중에 또 눌러도 한 번만');
    e.tab('focus');
    chk(e.gets.length === 1, '  보내는 중에 탭을 다시 열어도 읽지 않는다(답이 새 상태를 덮지 않게)');
    await e.answerPut({ status: 'ok', dayStart: DS({ nextHour: 7, nextFrom: '2026-12-21', changeableAt: NOW + 7 * 86400000 }) });
    chk(e.toasts.length === 1 && /오전 7시로 바꿨어요/.test(e.toasts[0]) && /12월 21일부터 오전 7시/.test(e.els.fsDayNote.textContent) && e.els.fsDayApply.disabled && e.els.fsDayMinus.disabled, '  바꿨으면 알리고 서버 답(적용 전 · 쿨다운)으로 그린다');

    const f = mkEnv(src);
    f.tab('focus'); await f.failGet();
    chk(f.errs.length === 1 && f.errs[0][0] === 'E-FOCUS-12' && !f.els.fsDayRetry.hidden && f.els.fsDayVal.textContent === '불러오지 못했어요', '못 읽으면 E-FOCUS-12 · [다시 시도] · 6시로 그리지 않는다');
    f.click('fsDayRetry');
    chk(f.gets.length === 2, '  [다시 시도] — 다시 읽는다');

    const c = mkEnv(src);
    c.tab('focus'); await c.answer(DS()); c.click('fsDayMinus'); c.click('fsDayApply'); c.click('fsDayYes');
    await c.answerPut({ status: 'failed', err: Object.assign(new Error('12월 27일부터 바꿀 수 있어요'), { code: 'FOCUS_DAY_START_COOLDOWN' }) });
    chk(c.puts[0].hour === 5 && c.toasts[0] === '12월 27일부터 바꿀 수 있어요' && c.errs.length === 0 && c.gets.length === 2, '쿨다운 거절 — 서버 문구를 번호 없이 · 서버 값을 다시 읽는다');

    const x = mkEnv(src);
    x.tab('focus'); await x.answer(DS()); x.click('fsDayPlus'); x.click('fsDayApply'); x.click('fsDayYes');
    await x.answerPut({ status: 'failed', err: Object.assign(new Error('x'), { code: 'X', status: 500 }) });
    chk(x.errs.length === 1 && x.errs[0][0] === 'E-FOCUS-13' && x.gets.length === 2 && x.toasts.length === 0, '그 밖의 실패 — E-FOCUS-13 · 다시 읽는다');

    const s = mkEnv(src);
    s.tab('focus'); await s.answer(DS()); s.click('fsDayPlus'); s.click('fsDayApply'); s.click('fsDayYes');
    await s.answerPut({ status: 'stale' });
    chk(s.errs.length === 0 && s.toasts.length === 0 && s.gets.length === 2, 'stale(계정이 바뀌는 중) — 알리지 않고 다시 읽는다');

    const l = mkEnv(src);
    l.tab('focus'); l.tab('focus');
    chk(l.gets.length === 2, '탭을 두 번 열면 두 번 읽는다');
    l.getQ[1].res(DS({ hour: 3 })); await flush();
    l.getQ[0].res(DS({ hour: 8 })); await flush();
    chk(l.els.fsDayVal.textContent === '오전 3시' && l.mod.state().v.hour === 3, '  늦게 온 앞 답은 버린다(나중 답이 이긴다)');

    const a = mkEnv(src);
    a.tab('focus'); a.me = 'OTHER';
    await a.answer(DS({ hour: 2 }));
    chk(a.mod.state().v === null && a.els.fsDayVal.textContent === '불러오는 중', '읽는 중에 계정이 바뀌면 앞 계정 답을 버린다');
    a.tab('focus');
    chk(a.gets[1] === 'OTHER', '  다시 열면 새 계정으로 읽는다');

    const b = mkEnv(src);
    b.tab('focus'); await b.answer(DS({ hour: 2 })); b.me = 'OTHER'; b.mod.render();
    chk(b.els.fsDayVal.textContent !== '오전 2시' && b.els.fsDayApply.disabled, '계정이 바뀌면 앞 계정 값을 그리지 않는다');
    b.click('fsDayPlus'); b.click('fsDayApply'); b.click('fsDayYes');
    chk(b.puts.length === 0, '  앞 계정 값으로는 보내지 않는다');

    const bz = mkEnv(src);
    bz.tab('focus'); await bz.answer(DS()); bz.click('fsDayPlus'); bz.click('fsDayApply'); bz.click('fsDayYes');
    bz.me = 'OTHER';
    await bz.answerPut({ status: 'ok', dayStart: DS({ nextHour: 7, nextFrom: '2026-12-21' }) });
    chk(!bz.mod.state().busy && bz.toasts.length === 0, '보내는 중에 계정이 바뀌면 답은 버리되 보내는 중 표시는 내린다');
    bz.tab('focus');
    chk(bz.gets.length === 2 && bz.gets[1] === 'OTHER', '  그 뒤 탭을 열면 새 계정으로 다시 읽는다');

    const n = mkEnv(src);
    n.me = null; n.tab('focus');
    chk(n.gets.length === 0, '로그인 전이면 읽지 않는다');
  }
}

function wiring(){
  say('── 3. 잇기');
  const H = SRC['desk-companion-prototype.html'], A = SRC['app.js'], SM = SRC['smoke.js'];
  const ids = ['fsDay', 'fsDayVal', 'fsDayMinus', 'fsDayPlus', 'fsDayApply', 'fsDayNote', 'fsDayRetry', 'fsDayAsk', 'fsDayAskText', 'fsDayYes', 'fsDayNo'];
  chk(ids.every((id) => (H.match(new RegExp('id="' + id + '"', 'g')) || []).length === 1), 'html — 칸 ' + ids.length + '개가 한 번씩');
  const tabApp = H.indexOf('id="fsTabApp"'), tabNext = H.indexOf('fs-tabpage', tabApp + 20), day = H.indexOf('id="fsDay"');
  chk(tabApp > 0 && day > tabApp && day < tabNext, '  설정 › 포커싱 탭 안에 있다');
  chk(/<div class="fs-day" id="fsDay" hidden>/.test(H), '  처음엔 숨김(기능이 꺼져 있으면 지금 화면 그대로)');
  const sDay = H.indexOf('src="parts/focus/day-start.js"'), sApp = H.indexOf('src="parts/app.js"');
  chk(sDay > 0 && sDay < sApp, '  day-start.js 를 app.js 보다 먼저 싣는다');
  chk(/PRELOAD\.push\('day-start\.js'\)/.test(SM), 'smoke PRELOAD 에 있다');
  chk(/const dayStartMod = TwDayStart\.createDayStart\(\{ api: focusApiMod, me: \(\)=>TwRoomRt\.store\.myCode\(\), enabled: \(\)=>TwServerFeatures\.on\('dayStart'\), onTabShown: \(\.\.\.a\)=>settingsMod\.onTabShown\(\.\.\.a\)/.test(A), 'app.js — focus-api · 내 코드 · 기능 표 dayStart · 설정 탭 알림으로 만든다');
  const endLine = "dayEndText: ()=>TwDayStart.endText(focusTotalMod.serverDay(), TwServerFeatures.on('dayStart'))";
  const block = (re) => { const m = re.exec(A); return m ? m[0] : ''; };
  chk(block(/const focusLog = TwFocusLog\.createFocusLog\(\{[\s\S]*?\n\}\);/).includes(endLine), '  포커스 기록창에 서버 «오늘» 의 끝 시각 글을 넘긴다');
  chk(block(/const weeklyChal = TwWeeklyChallenge\.createWeeklyChallenge\(\{[\s\S]*?\n\}\);/).includes(endLine), '  👑 달성표에 같은 글을 넘긴다(두 화면이 한 판단)');
  chk(!/오전 6시/.test(read('focus/weekly-challenge.js') || '') && !/오전 6시/.test(read('focus/focus-log.js') || ''), '  두 화면에 «오전 6시» 를 박아 두지 않는다');
}

async function runAll(){
  const S = SRC['focus/day-start.js'];
  await judge(S);
  wiring();
  say('── 4. mutation test');
  const breaks = [
    ['0시를 자정으로', S.replace("if(h === 0) return '0시';", "if(h === 0) return '자정';"), '0시'],
    ['꺼져 있어도 endHour', S.replace("if(!on) return '오전 6시';", ''), '꺼짐'],
    ['모르면 6시로 짐작', S.replace("hourText(today.endHour) : null;", "hourText(today.endHour) : '오전 6시';"), '모름'],
    ['쿨다운을 안 봄', S.replace("const locked = v.changeableAt !== null && now < v.changeableAt;", 'const locked = false;'), '쿨다운'],
    ['범위를 안 봄', S.replace('d <= v.minHour', 'd < -99'), 'minHour'],
    ['같은 값도 보냄', S.replace('applyOff: st.busy || locked || d === target ||', 'applyOff: st.busy || locked ||'), '같은 값'],
    ['쿨다운 날 수를 박음', S.replace("v.cooldownDays + '일 동안은", "7 + '일 동안은"), '서버 값'],
    ['묻지 않고 바로 보냄', S.replace("if(!viewOf(st, now()).applyOff){ st.asking = true; render(); }", "save();"), '묻기'],
    ['늦은 답을 받음', S.replace("if(g !== gen || me() !== uid) return;\n      take(v, uid);", 'take(v, uid);'), '늦은 답'],
    ['못 읽음을 조용히', S.replace("notifyError('E-FOCUS-12', e);", ''), 'E-FOCUS-12'],
    ['쿨다운도 번호로', S.replace("if(r.status === 'failed' && r.err && r.err.code === COOLDOWN_CODE && r.err.message) toast(r.err.message);\n    else if", 'if'), '번호 없이'],
    ['실패 뒤 다시 안 읽음', S.replace('    load();   // stale', '    render();   // stale'), '다시 읽기'],
    ['보내는 중에도 읽음', S.replace('if(st.busy) render(); else load();', 'load();'), '보내는 중'],
    ['꺼져 있어도 읽음', S.replace('if(!uid || !enabled()) return;', 'if(!uid) return;'), '요청 0'],
    ['다른 계정 값을 그림', S.replace("const mine = st.uid === me() ? st :", 'const mine = true ? st :'), '계정'],
    ['계정이 바뀌면 보내는 중이 남음', S.replace("    st.busy = false;   // 답을 버리더라도", "    // 답을 버리더라도").replace("    if(g !== gen || me() !== uid) return;\n    if(r.status === 'ok')", "    if(g !== gen || me() !== uid) return;\n    st.busy = false;\n    if(r.status === 'ok')"), '보내는 중'],
    ['PC 시간대로 읽음', S.replace("timeZone: 'Asia/Seoul', ", ''), '한국 시각'],
    ['범위 밖도 보냄', S.replace(" || d < v.minHour || d > v.maxHour,", ','), '범위 밖'],
    ['다른 계정 값으로 보냄', S.replace('|| st.uid !== uid ||', '||'), '앞 계정'],
  ];
  for(const [name, src, what] of breaks){
    if(src === S){ chk(false, name + ' — 바꿀 글을 못 찾음'); continue; }
    quiet = true; qfail = 0;
    try{ await judge(src); }catch(_){ qfail++; }
    quiet = false;
    chk(qfail > 0, name + ' → 빨강(' + what + ')');
  }
  say('\n통과 ' + pass + ' · 실패 ' + fail);
  process.exit(fail ? 1 : 0);
}
runAll().catch((e) => { console.log('  ✗ 예외 — ' + (e && e.stack || e)); process.exit(1); });
