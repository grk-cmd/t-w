/* sim-copy-result.js — 📋 복사 단추: 정말 복사됐을 때만 «복사했어요»
   navigator.clipboard.writeText 는 약속(Promise)으로 실패를 알린다 — 기다리지 않으면 실패해도 성공 안내가 뜬다.
   각 파일의 처리기를 잘라 실제로 불러 본다: 끝나기 전 · 성공 · 거절(창 초점 없음 등).
   [실행] node checks/run.js sim-copy-result */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const chk = (ok, msg) => { ok ? pass++ : fail++; console.log('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (n, dir) => [n, 'parts/' + dir + '/' + n, 'app/parts/' + dir + '/' + n].map((f) => { try { return fs.readFileSync(f, 'utf8'); } catch (_) { return null; } }).find(Boolean);

/* 처리기: from 부터 to 까지(to 포함) 자른 글 · run: 그 글 뒤에서 처리기를 부르는 글 */
const COPIES = [
  { name: '초대 코드', file: ['license-gate.js', 'account'], from: "copyBtn.addEventListener('click', ", to: '\n    });', run: '', ok: '초대 코드를 복사했어요', bad: '복사에 실패했어요. 직접 선택해서 복사해 주세요', await: 'await ' },
  { name: '라이선스 키 발급(관리자)', file: ['admin-license.js', 'admin'], from: "$('licenseGenCopyBtn').onclick = ", to: '\n};', run: '; copyBtn.onclick();', ok: '복사됐어요', bad: '복사 실패: 직접 드래그해서 복사해 주세요', await: 'await ' },
  { name: '책상 · 아이템 코드(관리자)', file: ['admin-asset.js', 'admin'], from: "document.getElementById('assetGenCopy').onclick=", to: '\n', run: '; copyBtn.onclick();', ok: '복사했어요', bad: '복사하지 못했어요', await: 'await ' },
  { name: '커미션 캐릭터 코드(관리자)', file: ['admin-asset.js', 'admin'], from: "document.getElementById('commGenCopy').onclick=", to: '\n', run: '; copyBtn.onclick();', ok: '복사했어요', bad: '복사하지 못했어요', await: 'await ' },
  { name: '우편의 라이선스 키', file: ['myhome-inbox.js', 'myhome'], from: 'function _bindExtLinks(root){', to: '\n}', run: '; _bindExtLinks(copyBtn);', ok: '라이선스 키를 복사했어요', bad: '복사 실패: 직접 선택해 복사해 주세요', await: 'await ' },
  { name: '친구 탭 내 코드', file: ['myhome-ui.js', 'myhome'], from: "if(copyBtn) copyBtn.addEventListener('click', ", to: '\n  });', run: '', ok: '코드를 복사했어요', bad: '복사하지 못했어요', then: true },
  { name: '플레이리스트 주소', file: ['playlist.js', 'status'], from: 'async function _plOpenExternal(i){', to: '\n}', run: '; _plOpenExternal(0);', ok: '주소를 복사했어요', bad: '열지 못했어요', await: 'await ' },
];
const cut = (src, c) => {
  const i = src.indexOf(c.from), j = src.indexOf(c.to, i);
  return i < 0 || j < 0 || src.indexOf(c.from, i + 1) >= 0 ? null : src.slice(i, j + c.to.length);
};
const settle = () => new Promise((r) => setImmediate(r));

async function press(body, c, how) {
  const toasts = [], copied = [];
  let end;
  const keyEl = { dataset: { key: 'K-1' } };
  const ev = { target: { closest: (s) => s === '.lic-key' ? keyEl : null }, preventDefault() {}, stopPropagation() {} };
  const copyBtn = { onclick: null, addEventListener: (t, fn) => { fn(ev); } };
  const document = { getElementById: (id) => /Copy$/.test(id) ? copyBtn : { textContent: 'K-1', value: 'K-1', select() {} } };
  const nav = { clipboard: { writeText: (t) => { copied.push(t); return new Promise((ok, no) => { end = how === 'ok' ? ok : () => no(new Error('NotAllowedError')); }); } } };
  new Function('copyBtn', '$', 'document', 'navigator', 'window', 'toast', '_plItems', body + c.run)(
    copyBtn, () => Object.assign(copyBtn, { textContent: 'K-1' }), document, nav, {}, (m) => toasts.push(m), () => [{ id: 'v', url: 'K-1' }]);
  await settle();
  const before = toasts.length;
  end(); await settle();
  return { before, toasts, copied };
}
async function judge(body, c) {
  try {
    const y = await press(body, c, 'ok'), n = await press(body, c, 'bad');
    return { wait: y.before === 0 && n.before === 0, ok: y.copied.join() === 'K-1' && y.toasts.join() === c.ok, bad: n.toasts.join() === c.bad };
  } catch (e) { return { err: String(e && e.message || e) }; }
}

(async () => {
  process.on('unhandledRejection', () => {});   // 고치기 전 모양(mutation)은 거절을 아무도 받지 않는다
  for (const c of COPIES) {
    const src = read(...c.file), body = src && cut(src, c);
    if (!body) { chk(false, c.name + ' — 처리기를 못 찾음: ' + c.file[0]); continue; }
    const j = await judge(body, c);
    chk(j.wait && j.ok, c.name + ' — 복사가 끝난 뒤에 «' + c.ok + '»' + (j.err ? ' · ' + j.err : ''));
    chk(j.bad, '  ★ 거절되면 «' + c.bad + '» 만');
    const old = c.then ? body.replace(/\(\)=>toast\('복사하지 못했어요'\)/, '()=>{}') : body.replace(c.await + 'navigator', 'navigator');
    const m = await judge(old, c);
    chk(old !== body && !m.err && !m.bad, '  mutation: ' + (c.then ? '실패를 말하지 않음' : '기다리지 않음') + ' → 빨강');
  }
  console.log('\n' + pass + ' · ' + fail);
  process.exit(fail ? 1 : 0);
})();
