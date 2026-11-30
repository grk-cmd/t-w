/* ═══ 🔄 sim-item-rot.js — 책상 위 아이템 회전이 저장을 거쳐 살아남는가 (제보 4 · 2026-09-15) ═══
   [무엇을 지키나] 회전 기즈모로 돌린 값이 미리보기엔 남고 실행 화면(저장 → 복원)에선 틀리던 것.
     저장 모델은 `adj.rot`(Y 하나). 기즈모는 X·Z 고리를 숨기고, 저장은 쿼터니언을 YXZ 로 풀어 y 를 읽는다.
   ・1절: three.js 의 오일러 분해(setFromRotationMatrix)를 그대로 옮긴 모델로 **XYZ 는 왜 틀리고 YXZ 는 왜 맞는지**를 보인다.
   ・2절: 진짜 _itemYaw(creator-xform.js) · applyDeskAdj(desk-item-equip.js)를 진짜 three 로 돌려 저장 → 복원 왕복이 같은 회전인지 · mutation test
   ・3절: 진짜 _applyItemGizmoMode 를 가짜 기즈모로 돌려 회전 모드에서 X·Z 고리가 꺼지는지 · mutation test
   [실행] node checks/run.js sim-item-rot */
'use strict';
const fs = require('fs');
const path = require('path');
const read = (f) => { for(const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, path.basename(f)]) if(fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const XF = read('creator/creator-xform.js'), EQ = read('character/desk-item-equip.js');
const threePath = ['vendor/three/three.min.js', 'app/vendor/three/three.min.js', 'three.min.js'].find(p => fs.existsSync(p));
if(!XF || !EQ || !threePath){ console.log('  ? 원본 못 찾음: creator-xform.js · desk-item-equip.js · three.min.js'); process.exit(2); }
const THREE = require(path.resolve(threePath));

let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
function grabFn(src, name){
  const i = src.indexOf('function ' + name + '(');
  if(i < 0) return null;
  let k = src.indexOf('{', i), d = 0;
  for(; k < src.length; k++){
    if(src[k] === '{') d++;
    else if(src[k] === '}' && --d === 0) return src.slice(i, k + 1);
  }
  return null;
}
const fnOf = (src, name) => { const b = grabFn(src, name); return b ? new Function('THREE', b + '\nreturn ' + name + ';')(THREE) : null; };

/* ── 1. 모델 — three.js Euler.setFromRotationMatrix 의 XYZ · YXZ 분기를 그대로 옮겼다 ── */
say('── 1. 순수 Y 회전을 오일러로 되읽으면 XYZ 는 90° 를 넘는 순간 틀리고 YXZ 는 항상 맞다');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 열우선 4x4 의 (행,열) → three 의 m11..m33 이름 그대로 (회전만 쓰므로 3x3)
function rotY(t){ const c = Math.cos(t), s = Math.sin(t); return { m11:c, m12:0, m13:s, m21:0, m22:1, m23:0, m31:-s, m32:0, m33:c }; }
function eulerFrom(m, order){
  const e = { x:0, y:0, z:0 };
  if(order === 'XYZ'){
    e.y = Math.asin(clamp(m.m13, -1, 1));
    if(Math.abs(m.m13) < 0.9999999){ e.x = Math.atan2(-m.m23, m.m33); e.z = Math.atan2(-m.m12, m.m11); }
    else { e.x = Math.atan2(m.m32, m.m22); e.z = 0; }
  }else if(order === 'YXZ'){
    e.x = Math.asin(-clamp(m.m23, -1, 1));
    if(Math.abs(m.m23) < 0.9999999){ e.y = Math.atan2(m.m13, m.m33); e.z = Math.atan2(m.m21, m.m22); }
    else { e.y = Math.atan2(-m.m31, m.m11); e.z = 0; }
  }
  return e;
}
const deg = (r) => Math.round(r * 180 / Math.PI);
const near = (a, b) => Math.abs(a - b) < 1e-6;
const t60 = 60 * Math.PI / 180, t120 = 120 * Math.PI / 180, t170 = 170 * Math.PI / 180;
const xyz60 = eulerFrom(rotY(t60), 'XYZ'), xyz120 = eulerFrom(rotY(t120), 'XYZ');
chk(near(xyz60.y, t60) && near(xyz60.x, 0), 'XYZ · 60° → y=60°, x=0 (90° 안쪽은 rotation.y 도 맞는다 — 그래서 늦게 드러났다)');
chk(near(Math.abs(xyz120.x), Math.PI) && near(xyz120.y, t60), '★ XYZ · 120° → (180°, 60°, 180°) — rotation.y 는 60° 를 돌려준다 (예전 저장값)');
chk(!near(xyz120.y, t120), '  그 60° 로 복원하면 120° 가 아니다 — 거울상 (제보의 «적용 안 됨»)');
for(const t of [t60, t120, t170, -t120]){
  const e = eulerFrom(rotY(t), 'YXZ');
  chk(near(e.y, t) && near(e.x, 0) && near(e.z, 0), 'YXZ · ' + deg(t) + '° → y=' + deg(e.y) + '°, x=z=0 (복원 (0,y,0) 과 같은 회전)');
}

/* ── 2. 저장 → 복원 ── */
say('── 2. 저장(_itemYaw) → 복원(applyDeskAdj) 왕복이 같은 회전이다(진짜 three)');
/* 기즈모가 Y 로 t 만큼 돌린 아이템 → 저장 값 → 새 아이템에 복원 → 같은 방향을 보나 */
function roundTrip(xf, eq, t){
  try{
    const yaw = fnOf(xf, '_itemYaw'), adj = fnOf(eq, 'applyDeskAdj');
    const p = new THREE.Object3D(); p.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t); p.rotation.setFromQuaternion(p.quaternion);
    const rot = yaw(p);
    const q = new THREE.Object3D(); q.userData.adj = { rot }; adj(q);
    return { rot, same: p.quaternion.angleTo(q.quaternion) < 1e-6 };
  }catch(_){ return null; }
}
const deg2 = (r) => Math.round(r * 180 / Math.PI);
for(const t of [t60, t120, t170, -t120]){
  const r = roundTrip(XF, EQ, t);
  chk(!!r && r.same && near(r.rot, t), '★ ' + deg2(t) + '° · 저장 값 ' + (r ? deg2(r.rot) : '?') + '° · 복원하면 같은 회전');
}
{
  const r = roundTrip(XF.replace("setFromQuaternion(p.quaternion, 'YXZ')", "setFromQuaternion(p.quaternion, 'XYZ')"), EQ, t120);
  chk(!!r && !r.same, "mutation test: _itemYaw 를 'XYZ' 로 풀면 120° 가 거울상으로 돌아와 빨강");
  const r2 = roundTrip(XF, EQ.replace('p.rotation.set(0,a.rot||0,0)', 'p.rotation.set(0,0,a.rot||0)'), t120);
  chk(!!r2 && !r2.same, '  mutation test: 복원이 Y 가 아닌 축에 세우면 빨강');
}

/* ── 3. 기즈모 ── */
say('── 3. 회전 모드에서는 Y 고리만 보인다(진짜 _applyItemGizmoMode)');
function gizmo(xf){
  try{
    const f = fnOf(xf, '_applyItemGizmoMode'), out = {};
    for(const mode of ['rotate', 'translate', 'scale']){ const g = { setMode(m){ this.mode = m; } }; f(g, mode); out[mode] = g; }
    return out;
  }catch(_){ return null; }
}
const ok3 = (G) => !!G && G.rotate.mode === 'rotate' && G.rotate.showX === false && G.rotate.showZ === false && G.rotate.showY === true
  && ['translate', 'scale'].every(m => G[m].mode === m && G[m].showX === true && G[m].showZ === true && G[m].showY === true);
chk(ok3(gizmo(XF)), '★ rotate 면 X·Z 고리를 끄고 Y 만 · 이동 · 크기는 세 축 다(모드도 그대로 건다)');
chk(!ok3(gizmo(XF.replace('g.showX = !rot; g.showZ = !rot;', 'g.showX = true; g.showZ = true;'))), '  mutation test: 회전 모드에서 X·Z 고리를 안 끄면 빨강');

say('');
say('통과 ' + pass + ' · 실패 ' + fail);
process.exit(fail ? 1 : 0);
