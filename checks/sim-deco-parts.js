/* ═══ 🎁 sim-deco-parts.js — 꾸미기 파츠 표시 켜짐/꺼짐 (2026-09-17 요청 · 시안 확정) ═══════════════════════
   [무엇을 지키나] 설정 › 캐릭터 › «좌석 크기 평준화» 아래 «꾸미기 파츠 표시». 끄면 **내 화면에서만** 나 포함 전 좌석의
     꾸미기 파츠(캐릭터에 붙는 wrapper)가 안 보인다. 책상 위(bone:'desk') 카테고리는 그대로. 서버에 안 쓴다.
   ・1절: 판정 함수를 실제로 돌린다(책상 위만 예외 · 가짜 좌석 traverse).
   [실행] app.js 가 있는 폴더에서. */
'use strict';
const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const fs = require('fs');
const SRC  = _joinRenderer(fs.readFileSync('app.js', 'utf8'));

let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const grabFn = (name) => { const i = SRC.indexOf('function ' + name + '('); if(i < 0) return ''; let k = SRC.indexOf('{', i), d = 0; for(; k < SRC.length; k++){ if(SRC[k] === '{') d++; else if(SRC[k] === '}' && --d === 0) return SRC.slice(i, k + 1); } return ''; };

say('── 1. 상태 · 판정 함수');
{
  const show = grabFn('_decoWrapperShow'), apply = grabFn('applyDecoPartsVisibility');
  chk(!!show && !!apply, '_decoWrapperShow · applyDecoPartsVisibility 가 있다');
  const env = { vis: null };
  const run = new Function('env', show + '\n' + apply +
    "\nconst PART_CATS=[{cat:'hat',bone:'head'},{cat:'wing',bone:'spine'},{cat:'deskitem',bone:'desk'}];" +
    "const isDeskPartCat=(info)=>!!(info&&info.bone==='desk');" +
    "return (v, seat)=>{ decoPartsVisible = v; applyDecoPartsVisibility(seat); return seat; };")(env);
  const mk = (cat, extra) => ({ visible: true, userData: extra ? {} : { __twPartWrap: true, cat } });
  const seat = () => { const w = [mk('hat'), mk('wing'), mk('deskitem'), mk('hat', true), { visible: true, userData: {} }]; return { group: { traverse: (f) => w.forEach(f) }, w }; };
  let s = run(false, seat());
  chk(s.w[0].visible === false && s.w[1].visible === false, '★ 꺼짐: 모자·날개 wrapper 숨김');
  chk(s.w[2].visible === true, '★ 꺼짐이어도 책상 위(deskitem) 는 보인다 — 책상 아이템은 요청 범위 밖');
  chk(s.w[3].visible === true && s.w[4].visible === true, '  표식 없는 오브젝트(본체 메시·동물 귀)는 안 건드린다');
  s = run(true, seat());
  chk(s.w.every(o => o.visible === true), '  켜짐: 전부 보인다');
}


say('\n결과: 통과 ' + pass + ' · 실패 ' + fail);
process.exit(fail ? 1 : 0);
