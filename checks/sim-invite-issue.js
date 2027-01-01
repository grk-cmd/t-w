/* sim-invite-issue.js — 🎟️ 초대장 발급 창: 코드가 확인 없이 사라지지 않는가
   진짜 license-gate.js 를 가짜 화면(id 마다 요소 하나) 위에서 만들고 버튼을 눌러 본다. 요소 처음 모습은 html 에서 읽는다.
   ・1절 닫기 확인: [닫기] → 묻기(코드 그대로) → [돌아가기] / [닫기] · 두 번째 발급도 처음 모습에서
   ・2절 코드가 떠 있는 채 런처 버튼 · 답을 기다리는 동안 [취소] · 발급 실패
   ・3절 가입이 막힘(signupOpen false · 발급 때 거절) → 안내와 [닫기]만
   ・4절 mutation test
   [실행] node checks/run.js sim-invite-issue */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const chk = (ok, msg) => { ok ? pass++ : fail++; console.log('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (_) { return null; } };
const HTML = read('desk-companion-prototype.html');
const MOD = ['license-gate.js', 'parts/account/license-gate.js', 'app/parts/account/license-gate.js'].map(read).find(Boolean);
if (!HTML || !MOD) { console.log('  ? 원본 못 찾음'); process.exit(2); }

const IDS = ['lcInviteIssueBtn', 'inviteIssuedOverlay', 'inviteIssuedTitle', 'inviteConfirmStep', 'inviteConfirmLeft', 'inviteConfirmOk', 'inviteConfirmCancel',
  'inviteIssuedStep', 'inviteIssuedNote', 'inviteIssuedCode', 'inviteIssuedLeft', 'inviteIssuedActions', 'inviteIssuedCopy', 'inviteIssuedClose',
  'inviteCloseNote', 'inviteCloseActions', 'inviteCloseBack', 'inviteCloseOk', 'inviteClosedStep', 'inviteClosedOk'];
const anything = () => { const P = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : P, apply: () => P, set: () => true }); return P; };
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

function screen(src, api) {
  const any = anything(), els = {}, toasts = [];
  for (const id of IDS) {
    const tag = (HTML.match(new RegExp('<[a-z]+[^>]*\\sid="' + id + '"[^>]*>')) || [''])[0];
    const on = [];
    els[id] = { found: !!tag, style: { display: (tag.match(/display:\s*([a-z]+)/) || [])[1] || '' }, textContent: '', disabled: false, title: '',
      addEventListener: (t, fn) => { if (t === 'click') on.push(fn); }, click() { if (!this.disabled) on.forEach((fn) => fn()); } };
  }
  const deps = new Proxy({ getMyUserId: () => 'ME', toast: (m) => toasts.push(m), onPremiumChanged: () => {},
    inviteIds: { idFor: () => 'r1', settle: () => {} }, userApiMod: { reasonOf: () => '까닭', isSignupClosed: (e) => e.code === 'SHUT', ...api } }, { get: (t, k) => k in t ? t[k] : any });
  const win = {};
  new Function('window', 'document', 'localStorage', 'navigator', 'module', src)(win, { getElementById: (id) => els[id] || null, addEventListener() {}, querySelectorAll: () => [] }, any, any, undefined);
  win.TwLicenseGate.createLicenseGate(deps);
  const vis = (id) => els[id].style.display !== 'none';
  return { els, toasts, vis, open: () => vis('inviteIssuedOverlay'), async click(id) { els[id].click(); await settle(); },
    shut: () => vis('inviteIssuedOverlay') && vis('inviteClosedStep') && !vis('inviteConfirmStep') && !vis('inviteIssuedStep'),
    asking: () => vis('inviteCloseNote') && vis('inviteCloseActions') && !vis('inviteIssuedNote') && !vis('inviteIssuedActions'),
    showing: () => vis('inviteIssuedNote') && vis('inviteIssuedActions') && !vis('inviteCloseNote') && !vis('inviteCloseActions') };
}
const server = () => { let n = 0; return { calls: () => n, myInvites: async () => ({ invitesLeft: 5 - n, invites: [] }), createInvite: async () => ({ code: 'INVT-000' + (++n) }) }; };

async function judge(src) {
  const f = {};
  try {
    let api = server(), s = screen(src, api);
    f.html = IDS.every((id) => s.els[id].found) && !s.open() && s.showing();
    await s.click('lcInviteIssueBtn'); f.step1 = s.open() && s.vis('inviteConfirmStep') && !s.vis('inviteIssuedStep') && api.calls() === 0;
    await s.click('inviteConfirmOk');
    const code = () => s.vis('inviteIssuedStep') && !s.vis('inviteConfirmStep') && s.els.inviteIssuedCode.textContent;
    f.issued = s.open() && code() === 'INVT-0001' && s.showing();
    await s.click('inviteIssuedClose'); f.ask = s.open() && s.asking() && code() === 'INVT-0001';
    await s.click('lcInviteIssueBtn'); f.askKeep = s.open() && s.asking() && code() === 'INVT-0001';
    await s.click('inviteCloseBack'); f.back = s.open() && s.showing() && code() === 'INVT-0001';
    await s.click('lcInviteIssueBtn'); f.keep = s.open() && code() === 'INVT-0001' && s.showing() && api.calls() === 1;
    await s.click('inviteIssuedClose'); await s.click('inviteCloseOk'); f.close = !s.open();
    await s.click('lcInviteIssueBtn'); f.fresh = s.open() && s.vis('inviteConfirmStep') && !s.vis('inviteIssuedStep') && api.calls() === 1;
    await s.click('inviteConfirmOk'); f.second = code() === 'INVT-0002' && s.showing();

    let give; s = screen(src, { ...server(), createInvite: () => new Promise((r) => { give = r; }) });
    await s.click('lcInviteIssueBtn'); await s.click('inviteConfirmOk'); await s.click('inviteConfirmCancel'); const shut = !s.open();
    give({ code: 'INVT-LATE' }); await settle();
    f.late = shut && s.open() && code() === 'INVT-LATE' && s.showing();

    s = screen(src, { ...server(), createInvite: async () => { throw Object.assign(new Error('x'), { kind: 'rejected' }); } });
    await s.click('lcInviteIssueBtn'); await s.click('inviteConfirmOk'); f.failed = !s.open() && s.toasts.length === 1;
    await s.click('lcInviteIssueBtn'); f.failedAgain = s.open() && s.vis('inviteConfirmStep') && !s.vis('inviteIssuedStep') && !s.els.inviteConfirmOk.disabled;

    let open = false, made = 0;
    s = screen(src, { myInvites: async () => ({ invitesLeft: 1, signupOpen: open, invites: [] }), createInvite: async () => { made++; throw Object.assign(new Error('x'), { kind: 'rejected', code: 'SHUT' }); } });
    await s.click('lcInviteIssueBtn'); f.closed = s.shut() && made === 0;
    await s.click('inviteClosedOk'); f.closedOk = !s.open();
    open = true; await s.click('lcInviteIssueBtn'); f.reopened = s.open() && s.vis('inviteConfirmStep') && !s.vis('inviteClosedStep');
    await s.click('inviteConfirmOk'); f.closedLate = s.shut() && made === 1 && s.toasts.length === 0 && !s.els.inviteConfirmOk.disabled;
    open = null; await s.click('inviteClosedOk'); await s.click('lcInviteIssueBtn'); f.unknown = s.vis('inviteConfirmStep') && !s.vis('inviteClosedStep');
  } catch (e) { f.err = String(e && e.message || e); }
  return f;
}

(async () => {
  const J = await judge(MOD);
  if (J.err) chk(false, '던지지 않는다: ' + J.err);
  console.log('── 1. 닫기 확인');
  chk(J.html && J.step1, 'html 처음 모습 · 열면 확인 단계(발급 전)');
  chk(J.issued, '[발급] → 코드 · 안내 · [코드 복사] [닫기]');
  chk(J.ask, '★ [닫기] → 닫지 않고 묻는다 · 코드는 그대로 보인다');
  chk(J.back, '[돌아가기] → 코드 화면으로');
  chk(J.close, '묻는 화면의 [닫기] → 닫힌다');
  chk(J.fresh && J.second, '닫은 뒤에는 새로 발급 · 두 번째 코드도 묻기 전 모습에서');
  console.log('── 2. 코드가 사라지는 다른 길');
  chk(J.keep && J.askKeep, '★ 코드가 떠 있을 때 런처 버튼을 다시 눌러도 그 코드 그대로 · 더 발급하지 않음');
  chk(J.late, '★ 답을 기다리는 동안 [취소]로 닫았어도 발급된 코드가 뜬다');
  chk(J.failed && J.failedAgain, '발급에 실패하면 안내하고 닫는다 · 다시 열면 확인 단계');
  console.log('── 3. 가입이 막힘');
  chk(J.closed && J.closedOk, '★ signupOpen false → 안내만 뜨고 발급 요청 0 · [닫기]로 닫힌다');
  chk(J.closedLate, '★ 창을 연 뒤 상한이 차 거절됨 → 같은 안내(토스트 없음)');
  chk(J.reopened && J.unknown, '다시 열리거나 모르면(null) 확인 단계');
  chk(HTML.slice(HTML.indexOf('id="inviteClosedStep"'), HTML.indexOf('id="inviteClosedOk"')).replace(/<br>/g, ' ').includes('>지금은 가입이 막혀 있어서 초대장을 발급할 수 없어요.<'), '안내 문구는 정해진 글 그대로');
  console.log('── 4. mutation test');
  const mut = async (name, a, b, key) => {
    if (MOD.split(a).length !== 2) { chk(false, name + ' — 바꿀 자리를 못 찾음'); return; }
    const m = await judge(MOD.replace(a, () => b));
    chk(!m[key], name + ' → 빨강');
  };
  await mut('묻지 않고 닫기', "()=>_askInviteClose(true)", "()=>{ ov.style.display='none'; }", 'ask');
  await mut('런처 버튼이 확인 단계로 되돌림', "if(_codeShown){ ov.style.display = 'flex'; return; }", '', 'keep');
  await mut('닫아도 앞 코드를 기억', '_codeShown = false; ov.style', 'ov.style', 'fresh');
  await mut('두 번째 코드가 묻는 화면으로 뜸', "_codeShown = true;\n    _askInviteClose(false);", '_codeShown = true;', 'second');
  await mut('취소한 뒤 온 코드를 안 보임', "document.getElementById('inviteIssuedOverlay').style.display = 'flex';", '', 'late');
  await mut('모름도 막힘으로 봄', "if(m && m.signupOpen === false) _show", 'if(m && !m.signupOpen) _show', 'unknown');
  await mut('막힘을 안 봄', "if(m && m.signupOpen === false) _showInviteStep('inviteClosedStep');", '', 'closed');
  await mut('막힘 거절을 일반 실패로', 'if(userApiMod.isSignupClosed(e))', 'if(false)', 'closedLate');
  console.log('\n' + pass + ' · ' + fail);
  process.exit(fail ? 1 : 0);
})();
