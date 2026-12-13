/* ═══ 📄 sim-license-xlsx.js — 관리자 라이선스 엑셀(xlsx·csv) 일괄 발급 (개정 76 신설) ═══════════════════════
   ・1절: 마크업. 입구 버튼 · 두 번째 창이 #licenseGenOverlay 안 · 파일 칸 형식
   ・2절: 순수 함수 실행 — csv 파싱 · 제목 줄/열 찾기 · 친구코드 후보 · 다시 올린 결과 파일(발급 키 열)
   ・3절: 발급 흐름. 모듈을 가짜 DOM 에서 만들고 csv 를 올려 [발급] 을 누른다: 미리보기만 먼저 · 묻고 나서 서버에 한 번 · note 100자 · 이미 유효한 키 · 키 있는 행은 건너뜀 · 실패하면 다시 누를 수 있다
   ・4절: 만들 때. 버튼을 한 번씩 건다 · window._lxHideWin(만드는 줄 · html 차례는 smoke.js)
   ⚠️ xlsx 읽기/쓰기(_lxReadXlsx · _lxWriteXlsx)는 DOMParser·JSZip 이 있어야 돈다 — 여기서는 모양만 본다.
     실제 왕복은 2026-10-02 에 헤드리스 크로미움 + openpyxl · LibreOffice 로 확인했다(CHECKS.md 개정 76).
   [실행] node checks/run.js sim-license-xlsx */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const HTML = read('desk-companion-prototype.html');
if(!HTML){ say('  ? 원본 못 찾음: desk-companion-prototype.html'); process.exit(2); }
/* 일괄 발급 본문은 관리자 코드 admin 폴더로 옮겼다 — 저장소 루트에서 돌 때도 찾게 자리를 몇 곳 본다 */
const LB = ['admin-license-bulk.js', 'parts/admin/admin-license-bulk.js', 'app/parts/admin/admin-license-bulk.js'].map(read).find(Boolean);
if(!LB){ say('  ? 원본 못 찾음 — admin-license-bulk.js'); process.exit(2); }
const grab = (name) => { const i = LB.indexOf('function ' + name + '('); if(i < 0) return ''; let k = LB.indexOf('{', i), d = 0;
  for(; k < LB.length; k++){ if(LB[k] === '{') d++; else if(LB[k] === '}' && --d === 0) return LB.slice(i, k + 1); } return ''; };

say('── 1. 마크업');
{
  const ov = HTML.indexOf('<div id="licenseGenOverlay"');
  const win = HTML.indexOf('id="licenseXlsxWin"');
  const close = HTML.indexOf('id="licenseGenClose"');
  chk(ov > 0 && win > close && win > ov, '일괄 창은 #licenseGenOverlay 안 · 발급 창 다음(두 번째 자식)');
  const grant = HTML.indexOf('id="licenseGrantMsg"'), open = HTML.indexOf('id="licenseXlsxOpenBtn"'), note = HTML.indexOf('id="licenseGenNote"');
  chk(grant > 0 && open > grant && open < note, '입구 버튼 = 「친구코드로 발급」 바로 아래(메모 칸 앞)');
  chk(/id="licenseXlsxFile" type="file" accept="\.xlsx,\.csv"/.test(HTML), '파일 칸은 .xlsx · .csv');
}

say('── 2. 순수 함수 실행');
{
  const consts = (LB.match(/const LX_MAX_ROWS = \d+;[\s\S]*?const LX_CODE_RE = [^\n]+\n/) || [''])[0];
  const fns = ['_lxParseCsv', '_lxMapRows', '_lxCandidates'].map(grab);
  chk(!!consts && fns.every(Boolean), '함수 셋 · 상수를 찾았다');
  const L = new Function(consts + fns.join('\n') + '\nreturn { _lxParseCsv, _lxMapRows, _lxCandidates };')();
  const g = L._lxParseCsv('친구코드,메모\r\nMATE-AAAA,"쉼표, 있음"\n"bbbb","따옴표 ""안"""\n\n,빈 코드\n');
  chk(g.length === 5 && g[1][1] === '쉼표, 있음' && g[2][1] === '따옴표 "안"' && g[2][0] === 'bbbb', 'csv — 따옴표·쉼표·"" · CRLF');
  chk(L._lxParseCsv('a\tb\nc\td')[1][1] === 'd', 'csv — 쉼표 없고 탭이면 탭으로 가른다');
  let m = L._lxMapRows(g);
  chk(m.header && m.codeCol === 0 && m.memoCol === 1 && m.data.length === 3, '제목 줄 · 빈 줄은 건너뜀(자료 3행)');
  chk(m.data[2].code === '' && m.data[2].memo === '빈 코드' && m.data[2].line === 5, '빈 코드 행은 남는다(키만 발급) · 행 번호는 파일 기준');
  m = L._lxMapRows([['메모', '친구코드'], ['x', 'COZY-1234']]);
  chk(m.codeCol === 1 && m.memoCol === 0 && m.data[0].code === 'COZY-1234', '열 순서가 바뀌어도 제목으로 찾는다');
  m = L._lxMapRows([['MATE-9K2M', 'a'], ['4HTR', 'b']]);
  chk(m.header === null && m.data.length === 2 && m.data[0].line === 1, '첫 줄이 친구코드처럼 생기면 제목 없음으로 본다');
  m = L._lxMapRows([['친구코드', '메모', '발급 키', '결과', '사유'], ['MATE-9K2M', '', 'AAAA-BBBB-CCCC-DDDD', '수령함 발송', ''], ['MATE-ZZZZ', '', '', '건너뜀', '']]);
  chk(m.keyCol === 2 && m.data[0].hasKey === true && m.data[1].hasKey === false, '다시 올린 결과 파일 — «발급 키» 가 찬 행을 알아본다');
  chk(JSON.stringify(L._lxCandidates(' 9k2m ')) === '["MATE-9K2M","COZY-9K2M"]' && JSON.stringify(L._lxCandidates('mate-9k2m')) === '["MATE-9K2M"]'
    && L._lxCandidates('').length === 0, '친구코드 후보 — 단건 발급과 같은 규칙(뒷 4자리 → MATE·COZY)');
}

/* 모듈을 가짜 DOM 에서 만들고, csv 를 파일 칸에 올린 뒤 [발급] 을 누른다(clicks 번). 서버 · 확인 창 · 오류 번호를 적는다 */
async function bulk(src, o){
  const els = {};
  const el = (id) => els[id] || (els[id] = { id, style:{}, value:'', checked:false, disabled:false, textContent:'', innerHTML:'', files:null,
    parentElement:null, firstElementChild:null, offsetWidth:300, clientWidth:900, _on:{}, addEventListener(t, f){ (this._on[t] = this._on[t] || []).push(f); }, click(){} });
  const doc = { addEventListener(){}, getElementById: el };
  const log = { preview: [], issue: [], asks: 0, notes: [], win: {}, els };
  const adminApi = {
    previewLicenses: async (codes) => { log.preview.push(codes); if(o.previewFails) throw new Error('net'); return codes.map(c => ({ friendCode: c, found: c === 'MATE-AAAA' || c === 'MATE-VVVV', name: 'n', hasValid: c === 'MATE-VVVV' })); },
    issueLicenses: async (grants, re) => { log.issue.push([grants, re]); if(o.issueFails && log.issue.length === 1) throw new Error('net'); return grants.map((g, i) => ({ ok: true, key: 'K' + i })); },
    notifyFail: (e, a, f) => f(),
  };
  const win = log.win; win.focus = () => {};
  const prevConfirm = global.confirm; global.confirm = () => { log.asks++; return o.confirm !== false; };
  try{
    const api = new Function('document', 'window', 'module', 'var TwNav = { ADMIN_EXIT_EVENT: "tw-admin-exit" };\n' + src + '\nreturn window.TwAdminLicenseBulk;')(doc, win, undefined);
    const noop = () => {};
    log.out = api.createAdminLicenseBulk({ escHtml: s => String(s), toast: noop, adminApi, apiErrors: {}, notifyError: (c) => log.notes.push(c), renderLicenseGenList: noop, downloadBlob: noop, srFmtDate: () => '' });
    if(o.csv == null) return log;
    const buf = Buffer.from(o.csv, 'utf8');
    el('licenseXlsxFile').files = [{ name: 'a.csv', arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length) }];
    for(const f of el('licenseXlsxFile')._on.change || []) f();
    for(let i = 0; i < 10; i++) await new Promise(r => setImmediate(r));
    log.issueBeforeRun = log.issue.length;
    for(let k = 0; k < (o.clicks || 1); k++){ for(const f of el('licenseXlsxRunBtn')._on.click || []) await f(); }
    return log;
  }finally{ global.confirm = prevConfirm; }
}
const LONG = 'x'.repeat(150);
const CSV = '친구코드,메모\nMATE-AAAA,' + LONG + '\n,키만\nMATE-VVVV,v\nMATE-ZZZZ,z\n';
const CSV_RESULT = '친구코드,메모,발급 키,결과,사유\nMATE-AAAA,,AAAA-BBBB-CCCC-DDDD,수령함 발송,\n,새 줄,,,\n';
async function flowRows(src){
  const rows = [];
  const t = (ok, msg) => rows.push([!!ok, msg]);
  try{
    const a = await bulk(src, { csv: CSV });
    const g = (a.issue[0] || [[]])[0];
    t(a.preview.length === 1 && a.preview[0].join() === 'MATE-AAAA,MATE-VVVV,MATE-ZZZZ' && a.issueBeforeRun === 0, '파일을 올리면 서버 미리보기만 한 번(코드 셋) · 발급은 아직 0');
    t(a.asks === 1 && a.issue.length === 1, '[발급] 은 한 번 묻고 서버에 한 번(줄마다 따로 보내지 않는다)');
    t(g.length === 2 && g[0].friendCode === 'MATE-AAAA' && g[0].note.length === 100 && !('friendCode' in g[1]) && g[1].note === '엑셀 일괄 · 키만', '  친구코드 줄 · 키만 줄 · note 는 100자로 자른다 · 없는 사람 · 이미 유효한 키(MATE-VVVV) 줄은 안 보낸다');
    const n = await bulk(src, { csv: CSV, confirm: false });
    t(n.asks === 1 && n.issue.length === 0, '  묻는 창에서 [취소] 면 서버에 안 보낸다');
    const e = await bulk(src, { csv: '친구코드,메모\nMATE-AAAA,a\n', issueFails: true, clicks: 2 });
    t(e.notes.join() === 'E-ADM-21' && e.issue.length === 2 && JSON.stringify(e.issue[0]) === JSON.stringify(e.issue[1]), '발급이 실패하면 E-ADM-21 · 미리보기 그대로라 다시 누르면 같은 내용으로 다시 보낸다');
    const p = await bulk(src, { csv: '친구코드,메모\nMATE-AAAA,a\n', previewFails: true, clicks: 1 });
    t(p.notes.join() === 'E-ADM-28' && p.issue.length === 0, '미리보기가 실패하면 E-ADM-28 · 친구코드 줄은 발급하지 않는다');
    const r = await bulk(src, { csv: CSV_RESULT });
    const rg = (r.issue[0] || [[]])[0];
    t(rg.length === 1 && rg[0].note === '엑셀 일괄 · 새 줄', '다시 올린 결과 파일: 키가 이미 있는 행은 다시 만들지 않는다');
  }catch(err){ t(false, '발급 흐름을 돌리다 던짐: ' + String(err && err.message || err).slice(0, 120)); }
  return rows;
}

(async () => {
say('── 3. 발급 흐름: 모듈을 실제로 돌린다');
(await flowRows(LB)).forEach(([ok, msg]) => chk(ok, msg));
{
  const breaks = [
    ['note 를 자르지 않음', LB.replace('r.memo ? r.memo.slice(0, LX_NOTE_MAX) :', 'r.memo ? r.memo :')],
    ['묻지 않고 보냄', LB.replace('if(!confirm(', 'if(false && !confirm(')],
    ['이미 유효한 키를 못 봄', LB.replace('r.hasValid = !!h.hasValid;', 'r.hasValid = false;')],
    ['키 있는 행을 다시 만듦', LB.replace("if(d.hasKey) r.base = 'haskey';", '')],
  ];
  for(const [name, b] of breaks){
    const red = b !== LB && (await flowRows(b)).some(([ok]) => !ok);
    chk(red, '  mutation test: ' + name + ' → 빨강' + (b !== LB ? '' : ' (바꿀 글을 못 찾음)'));
  }
}

say('── 4. 만들 때: 가짜 DOM 에서 버튼이 걸리고 window._lxHideWin 이 생긴다');
{
  const m = await bulk(LB, {});
  const els = m.els;
  chk(m.out && typeof m.out === 'object' && !Object.keys(m.out).length, '만들면 빈 객체를 돌려준다(밖에서 부르는 이름 없음)');
  chk(typeof m.win._lxHideWin === 'function', '만들 때 window._lxHideWin 을 건다(발급 창을 다시 열 때 부름)');
  chk((els.licenseXlsxOpenBtn._on.click || []).length === 1 && (els.srGrantBtn._on.click || []).length === 1 && (els.srGrantCode._on.keydown || []).length === 1,
    '만들 때 버튼을 한 번씩 건다 — 일괄 발급 입구 · 시크릿룸 발급 · 코드 칸 Enter');
}

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
})().catch((e) => { say('  ✗ 검사가 던졌다: ' + (e && e.stack || e)); process.exit(1); });
