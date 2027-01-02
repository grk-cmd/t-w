/* 🎀 파츠 붙이기의 캐릭터 몫 — 파츠 GLB 장면을 캐릭터에 붙일 한 벌로 만든다(복제 · 재질 · _col 색 묶음 · _pic 그림칸 ·
   리깅 판정 · 캐릭터 본에 다시 묶기 · 가운데 맞춘 wrapper · 저작 오프셋).
   좌석 몫(장착 차례 · 겹치는 옷 벗기기 · 귀 까닥임 등록 · 애니메이션 · 진단 로그 · 좌석에 저장)은 앱이 한다.
   재질 톤 · 색조는 코어 tone 을 받아 쓰고, 그림칸 규칙은 앱 모듈이라 주입받는다. */

import type { Tone } from './tone';

type Three = any;
type Obj = any;

export interface PartsDeps {
  THREE: Three;
  /** 색 바꾸기(평탄 배율 · 텍스처 파츠 색조) */
  tone: Tone;
  /** 파츠 재질 톤(조명 평탄화) — 썸네일과 같은 함수 */
  applyPartMatTone(m: Obj): void;
  /** 투명 재질의 알파 출력을 불투명으로 — 그리는 차례가 바뀌어도 같게 */
  forceOpaqueAlphaOutput(m: Obj): void;
  /** 그림칸(_pic) 메쉬인가 */
  meshIsPic(o: Obj): boolean;
  /** 그림칸의 진짜 UV 가 두 번째 칸에 있으면 첫 칸으로 옮긴다 — 옮겼으면 true */
  picRepairUV(o: Obj): boolean;
  /** 텍스처가 있는데 첫 UV 칸이 비었나(고치지 않고 알리기만) */
  uvLooksBroken(o: Obj): boolean;
  log?: (msg: string) => void;
  warn?: (msg: string, e?: unknown) => void;
}

export interface PrepareHooks {
  onPicUvRepaired?(mesh: Obj): void;
  onUvBroken?(mesh: Obj): void;
}

/** 카테고리 기본 오프셋 { cat: {x, y, z} } — 눈으로 눌러 맞춰 둔 카테고리 상수 */
export type DefaultOffsets = Record<string, { x: number; y: number; z: number } | undefined>;

export interface RigOptions {
  /** 캐릭터 본에 자동 연결하지 않는 파츠(🧷 단독 부착 등 — 부르는 쪽이 정한다)면 리깅으로 보지 않는다 */
  standalone: boolean;
  /** 같은 리그 계열인가(동물이 아니다) — 본이 1~2개뿐인 파츠를 리깅으로 인정하는 완화 규칙은 같은 계열에만 */
  rigFamilyMatches: boolean;
}

/** 파츠 한 벌의 위치 · 회전 · 크기 · 색 — 저장 칸 그대로 */
export interface PartXf {
  scale: number;
  pos: number[];
  rot: number[];
  color?: Record<string, string>;
  colorHSV?: Record<string, { h?: number; s?: number | null; v?: number | null; rot?: number | boolean }>;
  pic?: unknown;
  /** 기즈모 · 초기화가 쓴 깨끗한 값 — 옛 손보정 판정(이중 보정 되돌리기)을 다시 하지 않는다 */
  aoClean?: boolean;
}
export interface XfOptions {
  defaultXf(): PartXf;
  defaultOffsets: DefaultOffsets;
  /** 그림칸이 있는 wrapper 면 저장된 그림을 얹는다(그림 올리기는 부르는 쪽 몫) */
  applyPic?(wrapper: Obj, pic: unknown): void;
}

const COL_RE = /_col(\d*)/i;
/** 기즈모 자리는 중심만 맞으면 된다 — 좌석마다 도는 길이라 메쉬마다 정점을 이 수까지만 본다 */
const CENTER_SAMPLES = 400;

export function createParts(deps: PartsDeps) {
  const { THREE } = deps;
  if (!THREE) throw new Error('char-core: deps.THREE 가 필요하다');
  if (!deps.tone) throw new Error('char-core: deps.tone 이 필요하다');
  const log = deps.log || ((m: string) => console.log(m));
  const warn = deps.warn || ((m: string, e?: unknown) => console.warn(m, e));
  const cloneScene = (scene: Obj) => (THREE.SkeletonUtils ? THREE.SkeletonUtils.clone(scene) : scene.clone(true));

  /** 메쉬마다 재질 복제 · 톤 · 투명 차례 — 본체와 다중 파츠 인스턴스가 같은 규칙 */
  function prepMaterial(o: Obj): Obj {
    o.castShadow = true;
    o.frustumCulled = false;
    const m = o.material && o.material.clone ? o.material.clone() : o.material;
    o.material = m;
    if (m) {
      deps.applyPartMatTone(m);
      // 투명 재질은 장면에 들어가는 차례에 따라 그려지는 차례가 바뀐다 — 차례와 무관하게 늘 같게
      if (m.transparent) { o.renderOrder = 10; deps.forceOpaqueAlphaOutput(m); }
    }
    return m;
  }
  /** "_col" 은 메쉬 이름 · 재질 이름 어디에 붙어도 — 번호가 없으면 col1 */
  function addColorGroup(groups: Record<string, Obj[]>, o: Obj, m: Obj, meshNameFirst: boolean) {
    const colMatch = (meshNameFirst ? o.name.match(COL_RE) : o.name && o.name.match(COL_RE)) || (m && m.name && m.name.match(COL_RE));
    if (!colMatch) return;
    const key = 'col' + (colMatch[1] || '1');
    if (m && m.color) o.userData.origColor = m.color.getHexString();
    (groups[key] = groups[key] || []).push(o);
  }

  /** 파츠 장면 → 붙일 한 벌. 이 파츠의 모든 본에 _partAdopted 를 찍는다 — 뒤에 붙는 파츠가 이 본을 캐릭터 본으로 오인하지 않게. */
  function prepareScene(scene: Obj, cat: string, hooks: PrepareHooks = {}) {
    const obj = cloneScene(scene);
    const colorGroups: Record<string, Obj[]> = {};
    const picMeshes: Obj[] = [];
    obj.traverse((o: Obj) => {
      if (!o.isMesh) return;
      const m = prepMaterial(o);
      // ⚠️ _pic 은 _col 대상에서 뺀다 — 둘을 걸면 색(곱셈)이 그림 위에 겹쳐 고른 색과 찍히는 색이 어긋난다.
      if (deps.meshIsPic(o)) {
        if (deps.picRepairUV(o) && hooks.onPicUvRepaired) hooks.onPicUvRepaired(o);
        picMeshes.push(o);
        return;
      }
      if (m && m.map && deps.uvLooksBroken(o) && hooks.onUvBroken) hooks.onUvBroken(o);
      addColorGroup(colorGroups, o, m, true);
    });
    obj.name = '__part_' + cat;
    obj.traverse((o: Obj) => { if (o.isBone) { o.userData = o.userData || {}; o.userData._partAdopted = true; } });
    return { obj, colorGroups, picMeshes };
  }

  /** 캐릭터 본 이름 → 본. 다른 파츠가 입양시킨 본(_partAdopted)은 캐릭터 본이 아니다. 같은 이름은 처음 것. */
  function collectCharBones(charRoot: Obj, into: Record<string, Obj> = {}): Record<string, Obj> {
    for (const k in into) delete into[k];
    if (charRoot) charRoot.traverse((o: Obj) => { if (o.isBone && !(o.userData && o.userData._partAdopted) && !into[o.name]) into[o.name] = o; });
    return into;
  }

  /** 캐릭터가 스킨드 메쉬를 쓰는가(파츠 것은 빼고) — 본이 아직 안 보이면 잠시 기다려야 할 캐릭터 */
  function hasSkinnedChar(charRoot: Obj): boolean {
    let has = false;
    if (charRoot) charRoot.traverse((o: Obj) => { if (o.isSkinnedMesh && !String(o.name || '').startsWith('__part')) has = true; });
    return has;
  }

  function skinnedMeshesOf(obj: Obj): Obj[] {
    const out: Obj[] = [];
    obj.traverse((o: Obj) => { if (o.isSkinnedMesh) out.push(o); });
    return out;
  }

  /** 리깅 파츠 판정 — 스킨드 메쉬의 조인트 과반수가 캐릭터 본과 이름이 같다.
      본이 전부 일치하면 개수와 무관하게 리깅(head 하나짜리 모자) — 같은 리그 계열일 때만. */
  function isRiggedPart(skinnedMeshes: Obj[], charBones: Record<string, Obj>, o: RigOptions): boolean {
    return !o.standalone && skinnedMeshes.length > 0 && skinnedMeshes.some((sm) => {
      if (!sm.skeleton) return false;
      const total = sm.skeleton.bones.length;
      const matched = sm.skeleton.bones.filter((b: Obj) => !!charBones[b.name]).length;
      if (total === 0) return false;
      if (matched === total && o.rigFamilyMatches) return true;
      return matched >= Math.max(2, Math.ceil(total / 2));
    });
  }

  /** 리깅 파츠를 캐릭터 본에 다시 묶는다. 캐릭터에 없는 본은 이름이 맞는 가장 가까운 조상 본(없으면 spine · 첫 본) 밑으로 입양.
      boneInverses 는 파츠 값 그대로 — 바인드 공간 스킨 중심(xf 피봇)과 입양한 본을 돌려준다. */
  function rebindRigged(skinnedMeshes: Obj[], charBones: Record<string, Obj>) {
    const bindCenter = new THREE.Vector3();
    let bcCount = 0;
    const adoptedBones: Obj[] = [];
    skinnedMeshes.forEach((sm) => {
      sm.userData._origBind = sm.bindMatrix.clone(); // xf 를 bindMatrix 에 굽기 위해 원본 바인드 보존
      if (sm.geometry) {
        sm.geometry.computeBoundingBox();
        const c0 = sm.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(sm.userData._origBind);
        bindCenter.add(c0);
        bcCount++;
      }
      const src = sm.skeleton;
      const mapped = src.bones.map((b: Obj) => {
        if (charBones[b.name]) return charBones[b.name];
        let host: Obj = null, p = b.parent;
        while (p) { if (p.isBone && charBones[p.name]) { host = charBones[p.name]; break; } p = p.parent; }
        (host || charBones['spine'] || Object.values(charBones)[0])?.add(b);
        b.userData._partAdopted = true;
        adoptedBones.push(b);
        return b;
      });
      sm.bind(new THREE.Skeleton(mapped, src.boneInverses.map((m4: Obj) => m4.clone())), sm.bindMatrix);
      sm.frustumCulled = false;
    });
    if (bcCount) bindCenter.multiplyScalar(1 / bcCount);
    return { bindCenter, adoptedBones };
  }

  /** 화면에 보이는 모양의 상자(월드). 스킨드 메쉬는 본이 옮긴 정점으로, 나머지는 setFromObject 와 같은 규칙으로 잰다.
      ⚠️ r128 의 setFromObject 는 본을 안 본다 — 뼈대(Armature)에 이동값이 있는 GLB 는 그만큼 어긋난 상자가 나온다.
      행렬은 부르는 쪽이 먼저 갱신한다. maxSamples 를 주면 스킨드 메쉬마다 정점을 그 수 안팎으로 건너뛰며 잰다. */
  function visibleBox(root: Obj, maxSamples = Infinity): Obj {
    const box = new THREE.Box3(), one = new THREE.Box3(), v = new THREE.Vector3();
    root.traverse((o: Obj) => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.isSkinnedMesh || !o.skeleton) {
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        box.union(one.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
        return;
      }
      const p = o.geometry.attributes.position;
      const step = Math.max(1, Math.floor(p.count / maxSamples));
      for (let i = 0; i < p.count; i += step) {
        o.boneTransform(i, v.fromBufferAttribute(p, i));
        box.expandByPoint(v.applyMatrix4(o.matrixWorld));
      }
    });
    return box;
  }

  /** 메쉬 중심을 피봇으로 감싼다(회전 · 크기가 중심 기준). 리깅 파츠는 본이 자리를 정하므로 옮기지 않는다. */
  function wrapPart(obj: Obj, cat: string, isRigged: boolean) {
    const bb = new THREE.Box3().setFromObject(obj);
    const center = isRigged ? new THREE.Vector3() : bb.getCenter(new THREE.Vector3());
    if (!isRigged) obj.position.sub(center);
    const wrapper = new THREE.Group();
    wrapper.name = '__partWrap_' + cat;
    wrapper.add(obj);
    wrapper.userData.baseCenter = center.clone();
    return { wrapper, bb, center };
  }

  /** 캐릭터 고유 스킨드 메쉬의 본별 boneInverse(바인드 자세 — 애니메이션과 무관). 파츠 것은 뺀다. */
  function charBoneBindInverses(modelRoot: Obj): Record<string, Obj> {
    const out: Record<string, Obj> = {};
    if (!modelRoot) return out;
    modelRoot.traverse((o: Obj) => {
      if (!o.isSkinnedMesh || !o.skeleton) return;
      if (String(o.name || '').indexOf('__part') === 0) return;
      if (o.userData && o.userData._origBind) return; // 리깅 파츠의 스킨드메시
      let p = o, isPart = false;
      while (p && p !== modelRoot) {
        if (typeof p.name === 'string' && p.name.indexOf('__partWrap_') === 0) { isPart = true; break; }
        p = p.parent;
      }
      if (isPart) return;
      const sk = o.skeleton;
      (sk.bones || []).forEach((b: Obj, i: number) => {
        if (!b || !b.name || out[b.name]) return;
        const inv = sk.boneInverses && sk.boneInverses[i];
        if (inv) out[b.name] = inv;
      });
    });
    return out;
  }

  /** 예전에 유저가 «떠 있는 걸 눌러 맞춰 둔» xf.pos 인가 — 저작 오프셋 방향으로 절반 넘게 되밀어 둔 값 */
  function isLegacyAuthorCompensation(pos: unknown[] | null | undefined, ao: Obj): boolean {
    if (!ao || !pos) return false;
    const L2 = ao.lengthSq();
    if (!(L2 > 1e-6)) return false;
    const dot = (+(pos[0] as number) || 0) * ao.x + (+(pos[1] as number) || 0) * ao.y + (+(pos[2] as number) || 0) * ao.z;
    return -dot / L2 >= 0.5;
  }

  /** 저작 오프셋 — «캐릭터에 씌운 채 저작된 파츠»가 본에 붙으면 그만큼 떠오른다. 그 상쇄량(없으면 null).
      판정: 본이 퍼진 범위가 파츠보다 크고 · 파츠가 원점에서 멀고 · 가장 가까운 본이 원점보다 훨씬 가깝다. 바인드 자세로 잰다. */
  function computeAuthorOffset(bb: Obj, center: Obj, bone: Obj, modelRoot: Obj, cat: string, charBones: Record<string, Obj>, defaultOffsets: DefaultOffsets): Obj {
    try {
      if (!bb || bb.isEmpty() || !center || !bone || !modelRoot) return null;
      const size = bb.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z);
      if (!(maxDim > 1e-6)) return null;
      modelRoot.updateMatrixWorld(true);
      const bp = new THREE.Vector3();
      const binds = charBoneBindInverses(modelRoot);
      const m4 = new THREE.Matrix4();
      const bonePos = (nm: string, cb: Obj) => {
        const inv = binds[nm];
        if (inv) return bp.setFromMatrixPosition(m4.copy(inv).invert());
        cb.getWorldPosition(bp); modelRoot.worldToLocal(bp); return bp; // 스키닝 없는 캐릭터
      };
      let dNear = Infinity, nearName = '', boneSpread = 0;
      for (const nm in charBones || {}) {
        const cb = charBones[nm];
        if (!cb) continue;
        bonePos(nm, cb);
        const bl = bp.length();
        if (bl > boneSpread) boneSpread = bl;
        const dd = center.distanceTo(bp);
        if (dd < dNear) { dNear = dd; nearName = nm; }
      }
      if (!isFinite(dNear)) return null;
      const dOrigin = center.length();
      const ok = boneSpread > maxDim * 0.5 && dOrigin > maxDim * 0.5 && dNear < dOrigin * 0.5;
      if (!ok) {
        if (dOrigin > maxDim * 0.5) log('[파츠 저작오프셋] ' + cat + ' — 보정 안 함(원점 기준 저작으로 판정). '
          + '최근접본 ' + (nearName || '?') + '까지 ' + dNear.toFixed(3) + ' / 원점거리 ' + dOrigin.toFixed(3)
          + ' (임계 ' + (dOrigin * 0.5).toFixed(3) + ') / 본 퍼짐 ' + boneSpread.toFixed(3) + ' / 파츠크기 ' + maxDim.toFixed(3));
        return null;
      }
      const boneLocal = bone.getWorldPosition(new THREE.Vector3());
      modelRoot.worldToLocal(boneLocal);
      // 바인드 자세로 환산 — 지금 자세로 재면 숨쉬기 · 고개짓 기울기가 오프셋에 굳어 실행 화면에서만 어긋난다
      const bindInv = binds[bone.name];
      let want;
      if (bindInv) want = center.clone().applyMatrix4(bindInv);
      else { want = modelRoot.localToWorld(center.clone()); bone.worldToLocal(want); }
      const off = center.clone().sub(want);
      if (!isFinite(off.x) || !isFinite(off.y) || !isFinite(off.z)) return null;
      // 카테고리 상수가 이미 같은 양을 눌러 맞춰 뒀으면 또 상쇄하면 이중 보정 — 손대지 않는다
      const dOff = defaultOffsets[cat];
      if (dOff && isLegacyAuthorCompensation([dOff.x, dOff.y, dOff.z], off)) {
        log('[파츠 저작오프셋] ' + cat + ' — PART_DEFAULT_OFFSET(' + dOff.x + ', ' + dOff.y + ', ' + dOff.z + ')이 이미 '
          + '같은 양을 눌러 맞춰둔 카테고리라 보정 생략(이중 보정 방지). 계산된 상쇄량은 '
          + '(' + off.x.toFixed(3) + ', ' + off.y.toFixed(3) + ', ' + off.z.toFixed(3) + ')');
        return null;
      }
      log('[파츠 저작오프셋] ' + cat + ' — 캐릭터에 씌운 채 저작된 파츠로 판정, 상쇄 적용 '
        + '(' + off.x.toFixed(3) + ', ' + off.y.toFixed(3) + ', ' + off.z.toFixed(3) + ') | '
        + '파츠중심 (' + center.x.toFixed(3) + ', ' + center.y.toFixed(3) + ', ' + center.z.toFixed(3) + ') / '
        + '부착본 ' + (bone.name || '?') + ' (' + boneLocal.x.toFixed(3) + ', ' + boneLocal.y.toFixed(3) + ', ' + boneLocal.z.toFixed(3) + ') / '
        + '최근접본 ' + (nearName || '?') + '까지 ' + dNear.toFixed(3) + ' < 원점거리 ' + dOrigin.toFixed(3) + '×0.5 '
        + '/ 파츠크기 ' + maxDim.toFixed(3));
      return off;
    } catch (e) {
      warn('[파츠 저작오프셋] 계산 실패 — 보정 생략', e);
      return null;
    }
  }

  /** 리깅 파츠 wrapper 를 캐릭터 루트에 단 뒤 — 기즈모가 옷 위에 붙게 스킨 메쉬의 실제(자세 반영) 중심을 부모 로컬로 */
  function riggedBaseCenter(wrapper: Obj, skinnedMeshes: Obj[], charRoot: Obj): Obj {
    charRoot.updateWorldMatrix(true, true); // 본도 charRoot 아래 — 같이 갱신한다
    wrapper.updateMatrixWorld(true);
    const skinBB = new THREE.Box3();
    skinnedMeshes.forEach((sm) => skinBB.union(visibleBox(sm, CENTER_SAMPLES)));
    if (skinBB.isEmpty()) return null;
    const local = skinBB.getCenter(new THREE.Vector3()).clone();
    charRoot.worldToLocal(local);
    return local;
  }

  /** 다중 파츠의 추가 인스턴스 하나 — 같은 GLB 복제 · 재질 · 자기만의 _col 묶음 · 가운데 맞춘 wrapper(그림칸은 없다) */
  function prepareExtra(scene: Obj, cat: string, i: number) {
    const obj = cloneScene(scene);
    const colorGroups: Record<string, Obj[]> = {};
    obj.traverse((o: Obj) => {
      if (!o.isMesh) return;
      const m = prepMaterial(o);
      addColorGroup(colorGroups, o, m, false);
    });
    obj.name = '__part_' + cat + '_i' + i;
    const bb = new THREE.Box3().setFromObject(obj);
    const center = bb.getCenter(new THREE.Vector3());
    obj.position.sub(center);
    const wrapper = new THREE.Group();
    wrapper.name = '__partWrap_' + cat + '_i' + i;
    wrapper.add(obj);
    wrapper.userData.baseCenter = center.clone();
    return { wrapper, obj, colorGroups };
  }

  /** wrapper 하나에 xf 를 건다(붙일 때 · 슬라이더 · 기즈모).
      리깅 파츠는 bindMatrix 에 굽고(본이 자리를 정한다), 아니면 기준점 − 저작 오프셋 + 카테고리 상수 + xf.
      wrapper.userData.animalHeadDy 는 부르는 쪽이 정한 세로 보정(없으면 0). */
  function applyXfToWrapper(wrp: Obj, xf: PartXf | null | undefined, cat: string, o: XfOptions): void {
    if (!wrp || !wrp.userData || !wrp.userData.baseCenter) return;
    if (!xf) xf = o.defaultXf();
    const ahdy = +wrp.userData.animalHeadDy || 0;
    const rot = xf.rot as [number, number, number], pos = xf.pos as [number, number, number];
    if (wrp.userData.rigged) {
      const bc = wrp.userData.rigBindCenter || new THREE.Vector3();
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2]));
      const M = new THREE.Matrix4().compose(
        new THREE.Vector3(bc.x + pos[0], bc.y + pos[1] + ahdy, bc.z + pos[2]),
        q,
        new THREE.Vector3(xf.scale, xf.scale, xf.scale),
      ).multiply(new THREE.Matrix4().makeTranslation(-bc.x, -bc.y, -bc.z));
      (wrp.userData.rigSkinnedMeshes || []).forEach((sm: Obj) => {
        if (sm.userData._origBind) sm.bindMatrix.copy(M).multiply(sm.userData._origBind);
      });
      const c = wrp.userData.baseCenter || new THREE.Vector3();
      wrp.position.set(c.x + pos[0], c.y + pos[1] + ahdy, c.z + pos[2]); // 기즈모도 같이 따라오게
      wrp.rotation.set(rot[0], rot[1], rot[2]);
      wrp.scale.setScalar(xf.scale);
    } else {
      const c = wrp.userData.baseCenter;
      wrp.position.copy(c);
      const ao = wrp.userData.authorOff || null;
      if (ao) wrp.position.sub(ao);
      const dOff = o.defaultOffsets[cat];
      if (dOff) { wrp.position.x += dOff.x; wrp.position.y += dOff.y; wrp.position.z += dOff.z; }
      /* 예전에 «떠 있는 걸 눌러 맞춰 둔» xf.pos 는 이중 보정이라 되돌린다.
         ⚠️ 판정은 wrapper 마다 한 번만(캐시) — 끌 때마다 다시 판정하면 드래그 도중 뒤집혀 파츠가 크게 튄다.
         기즈모가 값을 새로 쓸 때만 부르는 쪽이 false 로 내린다. */
      if (wrp.userData._aoLegacy === undefined) wrp.userData._aoLegacy = !!(ao && !xf.aoClean && isLegacyAuthorCompensation(pos, ao));   // aoClean = 기즈모 · 초기화가 쓴 깨끗한 값(다른 좌석에서도 다시 판정하지 않는다)
      const legacy = wrp.userData._aoLegacy;
      wrp.position.x += pos[0] + (legacy ? ao.x : 0);
      wrp.position.y += pos[1] + (legacy ? ao.y : 0) + ahdy;
      wrp.position.z += pos[2] + (legacy ? ao.z : 0);
      wrp.rotation.set(rot[0], rot[1], rot[2]);
      wrp.scale.setScalar(xf.scale);
    }
    wrp.updateMatrix();
    wrp.updateMatrixWorld(true);
    // 색 묶음(인스턴스마다 독립) — 텍스처 메쉬는 덮어쓰지 않고 색조만, 단색은 색 + 같은 평탄 배율의 emissive
    if (xf.color && wrp.userData.colorGroups) {
      for (const key in wrp.userData.colorGroups) {
        const c = xf.color[key];
        if (c) wrp.userData.colorGroups[key].forEach((m: Obj) => deps.tone.tintPartMesh(m, c, xf!.colorHSV && xf!.colorHSV[key]));
      }
    }
    if (o.applyPic) o.applyPic(wrp, xf.pic);
  }

  return {
    applyXfToWrapper,
    prepareScene,
    collectCharBones,
    hasSkinnedChar,
    skinnedMeshesOf,
    isRiggedPart,
    rebindRigged,
    visibleBox,
    wrapPart,
    charBoneBindInverses,
    isLegacyAuthorCompensation,
    computeAuthorOffset,
    riggedBaseCenter,
    prepareExtra,
  };
}

export type Parts = ReturnType<typeof createParts>;
