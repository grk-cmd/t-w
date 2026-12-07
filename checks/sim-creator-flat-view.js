/* ═══ 💡 sim-creator-flat-view.js — 표정 그리기 «원색 보기» (2026-10-09 신설 · 시안 A) ═══════════════════
   제보: 표정에 흰색 같은 밝은 색을 칠하면 조명 때문에 칠했는지 알기 어렵다.
   ・1절: flatAmbient — 앰비언트 + FLAT_EMISSIVE = 1 (캐릭터 코어 빌드 사본의 조명 예산으로 계산)
   ・2절: 버튼 상태 — 켬/끔 · aria-pressed · 글 표시 · 그리기 단계 밖이면 숨기고 끔
   ⚠️ 실제 화면은 2026-10-09 헤드리스 크로미움에서 확인했다(흰 칠 255,251,245 → 원색 보기 255,255,255 ·
     2단계에서만 버튼 · 4단계로 가면 꺼짐 · 페이지 오류 0).
   [실행] creator-flat-view.js 가 있는 폴더에서. */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const need = ['creator-flat-view.js'];
const SRC = {};
for(const f of need){ SRC[f] = read(f); if(SRC[f] == null){ say('  ? 원본 못 찾음 — ' + f); process.exit(2); } }
const win = {};
new Function('window', 'module', SRC['creator-flat-view.js'])(win, undefined);
const M = win.CreatorFlatView;
/* 절마다 따로 — 옛 코드(모듈 없음)에 대면 멈추지 않고 그 절을 빨강 하나로 센다 */
const sec = (title, fn) => { say(title); try{ fn(); }catch(e){ chk(false, '이 절을 못 돌았다 — ' + e.message); } };

sec('── 1. flatAmbient', () => {
  /* 조명 예산은 캐릭터 코어(lighting.ts) — 앱이 싣는 빌드 사본으로 계산한다 */
  const coreSrc = ['vendor/char-core/char-core.iife.js', 'app/vendor/char-core/char-core.iife.js'].map(read).find(Boolean);
  const core = new Function(coreSrc + '\nreturn TwCharCore;')();
  const FE = core.flatEmissive(core.MAIN_LIGHT_INT, core.FILL_LIGHT_MUL, core.TONE_FRONT_TOTAL);
  chk(FE > 0 && FE < 1 && FE === core.FLAT_EMISSIVE, `준비 — 코어 조명 예산에서 FLAT_EMISSIVE = ${FE.toFixed(4)}`);
  chk(Math.abs(M.flatAmbient(FE) + FE - 1) < 1e-9, '앰비언트 + emissive = 1 — 칠한 텍스처 값이 그대로 나온다');
  chk(M.flatAmbient(1.4) === 0 && M.flatAmbient(NaN) === 1 && M.flatAmbient(0) === 1, 'emissive 가 1 을 넘거나 망가진 값이어도 음수 · NaN 을 내지 않는다');
});

sec('── 2. 버튼 상태', () => {
  function el(){
    const cls = new Set(), attrs = {};
    return { style: { display: 'none' }, title: '', classList: { toggle(c, v){ v ? cls.add(c) : cls.delete(c); }, has: (c) => cls.has(c) },
      setAttribute(k, v){ attrs[k] = v; }, getAttribute: (k) => attrs[k] };
  }
  const btn = el(), badge = el(); let calls = [];
  const fv = M.createCreatorFlatView({ btn, badge, onChange: (on) => calls.push(on) });
  chk(!fv.isOn() && btn.getAttribute('aria-pressed') === 'false' && badge.style.display === 'none', '처음은 꺼짐 · 표시 없음');
  fv.show(true);
  chk(btn.style.display === '', '그리기 단계면 버튼이 보인다');
  fv.toggle();
  chk(fv.isOn() && btn.classList.has('on') && btn.getAttribute('aria-pressed') === 'true', '누르면 켜짐 · 눌린 모양 · aria-pressed');
  chk(badge.style.display === 'block', '켜져 있는 동안은 글로 «원색 보기» (색만으로 상태를 말하지 않는다)');
  chk(/원래 조명/.test(btn.title), '켜졌을 때 툴팁은 «원래 조명으로»');
  chk(calls.join() === 'true', '바뀔 때 조명을 다시 맞추라고 한 번 부른다');
  fv.set(true);
  chk(calls.length === 1, '같은 값이면 다시 부르지 않는다');
  fv.show(false);
  chk(!fv.isOn() && btn.style.display === 'none' && badge.style.display === 'none' && calls.join() === 'true,false', '그리기 단계 밖이면 숨기고 끈다(색상 · 책상 화면에 원색이 남지 않게)');
  const bare = M.createCreatorFlatView({});
  bare.toggle(); bare.show(false);
  chk(!bare.isOn(), '요소가 없어도 멈추지 않는다');
});

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
