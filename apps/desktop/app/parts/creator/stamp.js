/* stamp.js — 🖼 생성기 이미지 도장: 미리보기 위에 띄운 그림을 옮기고 · 키우고 · 돌린 뒤 얼굴 그림 층에 곡면을 따라 찍는다
   app.js «이미지 도장» 조각을 그대로 옮긴 모듈이다(C 구역 떼기 w4). 동작은 옮기기 전과 같다(바뀐 줄은 입구 가드 넷 · 옛 이야기형 주석 줄이기).
   ・책임: 도장 모드 켜기 · 끄기(setStampMode · clearStampState · cancelStamp) · 그림 불러오기(loadStampFromFile) · 배치 초기화(resetStampPlacement) ·
     찍기(commitStamp — 칠하는 계산은 shared/stamp-project.js · 대칭이면 거울 자리도) · 띄운 그림 손잡이(bindStampOverlay).
   ・받는 deps 11 — 값 CANVAS_SZ · crState(stampMode · stampImg · stampPlace · stampDirty · cBase · cCam · symmetry · crStep …) ·
     paintStrokeMod(같은 광선 _pray · _pndc) · partPaintMod(리깅 맞히기 _picIntersect · 감아 칠하기 _stampWrapFill · UV 배율) ·
     함수 7(_crDropEraser · actC · blit · diagNote · isDrawStep · pushHistory · toast).
   ・내놓는 것: setStampMode · clearStampState · cancelStamp · loadStampFromFile · resetStampPlacement · commitStamp · bindStampOverlay — app.js 는 crStampMod.이름.
     순수 함수 stampCoverage(TwCrStamp.stampCoverage — 찍힘 비율 계산)는 만들기 전에도 쓸 수 있다(검사가 직접 부른다).
   ・입구 전제: 미리보기 캔버스(#creatorPreview)와 도장 요소(#stampOverlay · #stampOverlayImg · 버튼)가 화면에 있어야 한다 — 없으면 아무것도 안 한다.
   ★ 동물 생성기(character/animal.js aCommitStamp)도 같은 shared/stamp-project.js 로 칠한다.
   ⚠️ document · FileReader · Image · addEventListener 는 전역 이름 그대로. 전역 이름은 TwCrStamp(Tw 접두사 #103).
   검사: checks/sim-cr-stamp.js */
(function(){

/* 찍힘 비율 — 그림이 보이는 격자점 가운데 얼굴에 못 닿은 점의 비율.
   [왜] 상자 전체로 세면 투명한 둘레가 얼굴 밖에 걸친 만큼 «n%만 찍힘» 이 떠서, 보이는 그림은 다 찍혀도 덜 찍힌 것처럼 보였다.
   격자점 (i,j) 는 그림에서 둘레 반 칸 사각형을 맡고, 그 안에 알파 STAMP_ALPHA_MIN 이상인 픽셀이 하나라도 있으면 «보이는 점».
   hits: (N+1)² 칸 · 맞으면 값 · 못 맞으면 null. src: RGBA 바이트(imgW×imgH). 보이는 점이 없으면 ratio 0(찍어도 남는 게 없다). */
const STAMP_ALPHA_MIN = 8;   // 이 알파 밑은 «안 보임»(PNG 둘레의 거의 투명한 번짐)
function stampCoverage(hits, N, src, imgW, imgH){
  let visible = 0, missed = 0;
  for(let j = 0; j <= N; j++){
    const y0 = Math.max(0, Math.floor((j - 0.5) / N * imgH)), y1 = Math.min(imgH, Math.ceil((j + 0.5) / N * imgH));
    for(let i = 0; i <= N; i++){
      const x0 = Math.max(0, Math.floor((i - 0.5) / N * imgW)), x1 = Math.min(imgW, Math.ceil((i + 0.5) / N * imgW));
      let seen = false;
      for(let y = y0; y < y1 && !seen; y++){
        for(let x = x0; x < x1; x++){ if(src[(y * imgW + x) * 4 + 3] >= STAMP_ALPHA_MIN){ seen = true; break; } }
      }
      if(!seen) continue;
      visible++;
      if(!hits[j * (N + 1) + i]) missed++;
    }
  }
  return { visible, missed, ratio: visible ? missed / visible : 0 };
}

function createCrStamp(deps){
const CANVAS_SZ = deps.CANVAS_SZ;
const _crDropEraser = deps._crDropEraser;
const actC = deps.actC;
const blit = deps.blit;
const diagNote = deps.diagNote;   // 진단 기록 한 줄 — 설치본은 콘솔을 못 봐서 찍은 결과를 제보 기록으로 가른다
const crState = deps.crState;
const isDrawStep = deps.isDrawStep;
const paintStrokeMod = deps.paintStrokeMod;
const partPaintMod = deps.partPaintMod;
const pushHistory = deps.pushHistory;
const toast = deps.toast;
/* 도장 상수 */
const STAMP_FIRST_W = 0.4;                  // 처음 불러온 도장 너비 = 미리보기 짧은 변 × 이 값
const STAMP_GRID = 28;                      // 얼굴 밖 비율 · 안 보이는 둘레를 재는 화면 격자 N×N(보이는 면은 격자로 칠하지 않는다)
const STAMP_SKIP_RATIO = 0.9, STAMP_WARN_RATIO = 0.2;   // 얼굴 밖 격자점 비율 — 이 이상이면 안 찍음 / 넘으면 «잘렸어요»
const STAMP_ROT_SNAP_DEG = 15;              // Shift 회전 단위
const STAMP_MIN_PX = 20;                    // 모서리로 줄일 때 최소 크기(px)
/* === 이미지 도장 (절충안: 떠 있는 미리보기 → Z 또는 ✓로 확정 박기) =================
   흐름:
   1) 이미지 불러오면 캔버스 위에 떠 있는 오버레이로 표시. 4코너 핸들로 비례 크기, 회전 손잡이로 회전, 본체 드래그로 이동.
   2) Z 또는 ✓ 박기 → 현재 위치/크기/회전 그대로 face에 박힘. 곡면 왜곡은 격자 raycast로 자연스럽게.
   3) ESC 또는 ✕ 취소 → 박지 않고 빠져나옴.
   대칭 ON이면 박을 때 거울 위치에도 동시 박힘.
=========================================================================== */
function stampOverlayEl(){return document.getElementById('stampOverlay');}
function refreshStampOverlay(){
  const ov=stampOverlayEl(); if(!ov||!crState.stampMode||!crState.stampImg){if(ov)ov.style.display='none';return;}
  // 오버레이의 부모는 .decor-left지만 stampPlace.cx/cy는 캔버스 기준 좌표 → 캔버스의 부모 내 오프셋을 더해야 일치
  const cv=document.getElementById('creatorPreview');
  const ox=cv.offsetLeft, oy=cv.offsetTop;
  ov.style.display='block';
  ov.style.left=(ox+crState.stampPlace.cx-crState.stampPlace.w/2)+'px';
  ov.style.top=(oy+crState.stampPlace.cy-crState.stampPlace.h/2)+'px';
  ov.style.width=crState.stampPlace.w+'px';
  ov.style.height=crState.stampPlace.h+'px';
  ov.style.transform=`rotate(${crState.stampPlace.rot}rad)`;
}
function setStampMode(on){
  crState.stampMode=on;
  const sb=document.getElementById('stampBtn'); if(sb)sb.classList.toggle('on',on);
  const sp=document.getElementById('stampPanel'); if(sp)sp.style.display=on?'flex':'none';
  if(on){ _crDropEraser();
    // 이전에 불러둔 이미지가 있으면 버튼 다시 노출 (모드 OFF→ON 복귀 시 이미지 유지)
    if(crState.stampImg){
      const sa=document.getElementById('stampApply'); if(sa)sa.style.display='inline-block';
      const sc=document.getElementById('stampCancel'); if(sc)sc.style.display='inline-block';
      const sr=document.getElementById('stampReset'); if(sr)sr.style.display='inline-block';
    }
  }
  refreshStampOverlay();
  const cv=document.getElementById('creatorPreview'); if(cv)cv.style.cursor=isDrawStep()?'crosshair':'default';
}
/* 도장 UI 상태만 초기화(패널 닫기 등) — 생성기를 닫을 때 사용.
   ★ 이미지·위치/크기/회전(stampImg/stampPlace/stampDirty)은 일부러 안 지움 — 다음에 새 캐릭터를
   만들거나 다른 캐릭터를 수정할 때도 방금 불러온 도장 이미지와 그 배치를 그대로 기억해뒀다가
   바로 다시 쓸 수 있게 하기 위함(요청사항). 완전히 새로 지우고 싶으면 도장 패널의 "취소" 버튼 사용. */
function clearStampState(){
  crState.stampMode=false;
  const sa=document.getElementById('stampApply'); if(sa)sa.style.display='none';
  const sc=document.getElementById('stampCancel'); if(sc)sc.style.display='none';
  const sr=document.getElementById('stampReset'); if(sr)sr.style.display='none';
  const sb=document.getElementById('stampBtn'); if(sb)sb.classList.remove('on');
  const sp=document.getElementById('stampPanel'); if(sp)sp.style.display='none';
  const ov=document.getElementById('stampOverlay'); if(ov)ov.style.display='none';
}
function loadStampFromFile(file){
  if(!file||!file.type||!file.type.startsWith('image/'))return;
  /* 입구 전제 — 생성기 화면(미리보기 · 띄운 그림 · 버튼)이 있어야 한다. 예전엔 생성기 흐름이 말없이 보장했다(없으면 onload 에서 던졌다). */
  if(!document.getElementById('creatorPreview')||!document.getElementById('stampOverlayImg')||!document.getElementById('stampApply')||!document.getElementById('stampCancel')) return;
  const r=new FileReader();
  r.onload=ev=>{ const im=new Image(); im.onload=()=>{ crState.stampImg=im;
    const th=document.getElementById('stampThumb'); if(th){ th.src=ev.target.result; th.style.display='inline-block'; }
    document.getElementById('stampOverlayImg').src=ev.target.result;
    document.getElementById('stampApply').style.display='inline-block';
    document.getElementById('stampCancel').style.display='inline-block';
    { const sr=document.getElementById('stampReset'); if(sr) sr.style.display='inline-block'; }
    // 사용자가 이전에 변형(크기/회전)을 만진 상태(stampDirty)면 그대로 유지 → 이미지만 교체. 늘어남 OK(b안).
    if(!crState.stampDirty){
      const cv=document.getElementById('creatorPreview'), r2=cv.getBoundingClientRect();
      crState.stampPlace.aspect = im.naturalWidth/Math.max(1,im.naturalHeight);
      const baseW = Math.min(r2.width, r2.height) * STAMP_FIRST_W;
      crState.stampPlace.w = baseW; crState.stampPlace.h = baseW / crState.stampPlace.aspect;
      crState.stampPlace.cx = r2.width/2; crState.stampPlace.cy = r2.height/2; crState.stampPlace.rot=0;
    } else {
      // 새 이미지의 aspect만 갱신 (코너 핸들 Shift 비례 복귀 시 새 이미지의 원본 비율 기준)
      crState.stampPlace.aspect = im.naturalWidth/Math.max(1,im.naturalHeight);
    }
    if(!crState.stampMode) setStampMode(true);
    refreshStampOverlay();
  }; im.src=ev.target.result; };
  r.readAsDataURL(file);
}
/* 도장 변형 초기화 — resetStampPlacement() 는 크기 · 회전만(위치 유지 · 띄운 그림의 ↺ 손잡이),
   (true) 는 위치까지 화면 가운데로(패널의 [↺ 초기화] — 도장이 미리보기 밖으로 나가면 손잡이도 같이 나가 누를 수 없어서). */
function resetStampPlacement(alsoPos){
  if(!crState.stampImg) return;
  if(!document.getElementById('creatorPreview')) return;   // 입구 전제 — 미리보기 캔버스
  const cv=document.getElementById('creatorPreview'), r=cv.getBoundingClientRect();
  crState.stampPlace.aspect = crState.stampImg.naturalWidth/Math.max(1,crState.stampImg.naturalHeight);
  const baseW = Math.min(r.width, r.height) * STAMP_FIRST_W;
  crState.stampPlace.w = baseW; crState.stampPlace.h = baseW / crState.stampPlace.aspect;
  crState.stampPlace.rot = 0;
  // ★ 값은 loadStampFromFile 의 첫 배치와 같아야 한다 — "처음 불러온 상태"가 이 버튼의 약속이다.
  if(alsoPos){ crState.stampPlace.cx = r.width/2; crState.stampPlace.cy = r.height/2; }
  crState.stampDirty = false;   // 초기화했으니 dirty 해제 → 다음 이미지 로드 시 또 디폴트로
  refreshStampOverlay();
}

/* 찍기 — 화면에 띄운 도장을 얼굴 그림 층에. 칠하는 계산은 shared/stamp-project.js */
function commitStamp(){
  if(!crState.stampImg||!crState.cBase||!crState.cBase.face)return;
  if(!document.getElementById('creatorPreview')) return;   // 입구 전제 — 미리보기 캔버스
  const cv=document.getElementById('creatorPreview'), r=cv.getBoundingClientRect();
  const face=crState.cBase.face, N=STAMP_GRID, W=r.width, H=r.height;
  const place=Object.assign({}, crState.stampPlace);
  /* 얼굴은 리깅이라 기본 레이캐스트는 바인드 포즈를 맞힌다 — 지금 자세로 맞히는 _picIntersect(앞면만)를 쓴다. */
  const cast=(x,y)=>{
    paintStrokeMod._pndc.x=(x/W)*2-1; paintStrokeMod._pndc.y=-(y/H)*2+1;
    paintStrokeMod._pray.setFromCamera(paintStrokeMod._pndc,crState.cCam);
    const h=partPaintMod._picIntersect(paintStrokeMod._pray.ray, [face]);
    return h&&h.uv ? {x:h.uv.x, y:h.uv.y, p:h.point.clone(), m:face} : null;
  };
  // 감아 칠하기 — 턱 밑처럼 정면에서 못 맞힌 칸을 이웃에서부터 이어 채운다(part-paint _stampWrapFill)
  const wrapCtr=partPaintMod._stampWrapCenter(face);
  const wrap=(hits,n,missed)=>partPaintMod._stampWrapFill(hits, n, missed, [face], wrapCtr);
  const grid=TwStampProject.gridHits({N, place, cast, wrap, wrapMesh:face});
  pushHistory();
  const imgW=crState.stampImg.naturalWidth, imgH=crState.stampImg.naturalHeight;
  const _sc=document.createElement('canvas'); _sc.width=imgW; _sc.height=imgH;
  _sc.getContext('2d').drawImage(crState.stampImg,0,0);
  const srcD=_sc.getContext('2d').getImageData(0,0,imgW,imgH).data;
  /* 보이는 그림의 얼굴 밖 비율 — 거의 다(90%) 놓쳤으면 찍지 않고, 20% 넘게 놓쳤으면 잘렸다고 알린다(화면에선 잘 올린 것처럼 보여 원인을 모른다). */
  const cov = stampCoverage(grid.hits, N, srcD, imgW, imgH);
  const _note = (tail) => diagNote('[도장] 보이는 점 ' + cov.visible + ' · 얼굴 밖(뒷면 포함) ' + cov.missed + ' (' + Math.round(cov.ratio*100) + '%) · 감아 칠함 ' + grid.wrapN + ' · ' + tail);
  if(cov.ratio >= STAMP_SKIP_RATIO){
    _note('안 찍음');
    toast('도장이 캐릭터 밖에 있어요. 얼굴 위로 옮겨주세요');
    return;   // 거의 다 놓쳤으면 찍지 않는다(엉뚱한 자국만 남는 걸 방지)
  }
  if(cov.ratio > STAMP_WARN_RATIO) toast('도장 일부가 얼굴을 벗어나 잘렸어요 ('+Math.round((1-cov.ratio)*100)+'%만 찍힘)');
  const dstCtx=actC().getContext('2d');
  /* 도장은 오프스크린에 다 조립한 뒤 얼굴 캔버스에 source-over 로 딱 한 번 얹는다 — 삼각형마다 바로 그리면 겹친 띠에서 알파가 두 번 쌓여
     격자 · 빗금 자국이 생긴다. 거울(대칭) 도장도 같은 오프스크린에. */
  const stampOff=document.createElement('canvas');
  stampOff.width=CANVAS_SZ; stampOff.height=CANVAS_SZ;
  const ctx=stampOff.getContext('2d');
  const dstImg=ctx.createImageData(CANVAS_SZ,CANVAS_SZ);
  const passes=[{place, hits:grid.hits, src:{data:srcD, w:imgW, h:imgH}}];
  // 대칭: 미리보기 가운데 세로선에 비친 자리에 그림을 뒤집어 한 번 더.
  // ★ 단, 도장이 중앙 부근이면 미러본이 원본과 겹쳐 "반전 이중상"이 되므로 생략 —
  //   감은눈처럼 얼굴 전체를 덮는 이미지를 중앙에 찍는 경우가 여기 해당.
  if(crState.symmetry && Math.abs(place.cx - W/2) >= place.w*0.5){
    const mp=Object.assign({}, place, {cx:W-place.cx, rot:-place.rot});
    passes.push({place:mp, hits:TwStampProject.gridHits({N, place:mp, cast, wrap, wrapMesh:face}).hits, src:TwStampProject.mirrorImage(passes[0].src)});
  }
  /* 안 보이는 둘레를 먼저, 보이는 면을 나중에 — 추정한 값이 보이는 면을 덮지 않게 */
  let seamDrop=0, painted=0;
  passes.forEach(q=>{ seamDrop+=TwStampProject.paintHidden({dst:dstImg.data, size:CANVAS_SZ, hits:q.hits, N, src:q.src, uvScale:partPaintMod._wdPicUvScale}); });
  const meshes=[partPaintMod._stampMesh(face, true)];
  passes.forEach(q=>{ painted+=TwStampProject.paintVisible({dst:dstImg.data, size:CANVAS_SZ, place:q.place, src:q.src, view:crState.cCam.matrixWorldInverse.elements, proj:crState.cCam.projectionMatrix.elements, W, H, meshes}); });
  // ★ 조립 끝 — 얼굴 캔버스에 source-over로 딱 한 번 얹는다. 여기서만 알파가 합성되므로
  //   반투명 PNG도 원본 그대로의 농도로 찍힌다.
  ctx.putImageData(dstImg,0,0);        // 래스터 결과 → 오프스크린
  dstCtx.save();
  dstCtx.globalCompositeOperation='source-over';
  dstCtx.imageSmoothingEnabled=true;
  dstCtx.drawImage(stampOff,0,0);      // 얼굴 캔버스에 딱 한 번 합성 (여기서만 알파 합성)
  dstCtx.restore();
  if(crState.crStep===3)crState.blinkEdited=true;
  blit();
  _note('보이는 면에 칠한 점 ' + painted + ' · 둘레에서 버린 삼각형 ' + seamDrop + '(대칭 포함) · 찍음');
  // 모드·이미지·위치 모두 유지 → 같은 이미지로 다른 위치에 연속 찍기 가능. 종료는 ESC/✕/다른 도구 선택/단계 이동으로.
}
function cancelStamp(){ setStampMode(false); }

/* 오버레이 조작: 이미지 본체 드래그=이동, 코너=비례 크기, 회전 손잡이=회전 */
function bindStampOverlay(){
  const ov=document.getElementById('stampOverlay');
  const img=document.getElementById('stampOverlayImg');
  const cv=document.getElementById('creatorPreview');
  if(!ov||!img||!cv) return;   // 입구 전제 — 띄운 그림 · 미리보기 캔버스가 없으면 손잡이를 달지 않는다
  let drag=null;   // {type:'move'|'tl'|'tr'|'bl'|'br'|'rot', startX,startY, ...}
  function pos(e){const r=cv.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};}
  img.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();
    const p=pos(e); drag={type:'move',sx:p.x,sy:p.y,ox:crState.stampPlace.cx,oy:crState.stampPlace.cy};
    img.setPointerCapture(e.pointerId);
  });
  ['tl','tr','bl','br'].forEach(corner=>{
    const h=ov.querySelector('.stamp-h-'+corner);
    h.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();
      const p=pos(e);
      // 대각 반대편 코너를 고정점으로 잡음. 회전을 고려해 *로컬* 좌표에서 계산
      // sx = corner의 로컬 x 부호 (-0.5 = 왼쪽 코너, +0.5 = 오른쪽), sy도 같은 식
      const sx=(corner==='tl'||corner==='bl')?-0.5:0.5;
      const sy=(corner==='tl'||corner==='tr')?-0.5:0.5;
      // 화면(부모) 좌표계에서 고정점(대각 반대편 코너)의 위치를 계산
      const cs=Math.cos(crState.stampPlace.rot), sn=Math.sin(crState.stampPlace.rot);
      const fxL=-sx*crState.stampPlace.w, fyL=-sy*crState.stampPlace.h;   // 고정점의 로컬 좌표
      const fixedX=crState.stampPlace.cx + fxL*cs - fyL*sn;
      const fixedY=crState.stampPlace.cy + fxL*sn + fyL*cs;
      drag={type:corner, sx, sy, fixedX, fixedY, oAspect: crState.stampPlace.aspect||(crState.stampPlace.w/Math.max(1,crState.stampPlace.h))};
      h.setPointerCapture(e.pointerId);
    });
  });
  const rh=ov.querySelector('.stamp-h-rot');
  rh.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();
    const p=pos(e); const ang=Math.atan2(p.y-crState.stampPlace.cy,p.x-crState.stampPlace.cx);
    drag={type:'rot',startAng:ang,oRot:crState.stampPlace.rot};
    rh.setPointerCapture(e.pointerId);
  });
  // 회전 손잡이 옆 ↺: 크기/회전 디폴트로(위치 유지). stampDirty 해제하여 다음 이미지 로드 시에도 디폴트로 들어옴.
  const rs=ov.querySelector('.stamp-h-reset');
  if(rs){ rs.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();});
    rs.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();resetStampPlacement();}); }
  function onMove(e){ if(!drag)return; const p=pos(e);
    if(drag.type==='move'){
      crState.stampPlace.cx=drag.ox+(p.x-drag.sx); crState.stampPlace.cy=drag.oy+(p.y-drag.sy);
      // Shift = 캔버스 가로 중앙선으로 자동 스냅, y만 따라감
      if(e.shiftKey){ const cv=document.getElementById('creatorPreview'); crState.stampPlace.cx=cv.getBoundingClientRect().width/2; }
    }
    else if(drag.type==='rot'){ const ang=Math.atan2(p.y-crState.stampPlace.cy,p.x-crState.stampPlace.cx);
      let r=drag.oRot+(ang-drag.startAng);
      if(e.shiftKey){ const step=STAMP_ROT_SNAP_DEG*Math.PI/180; r=Math.round(r/step)*step; }   // 15도 스냅
      crState.stampPlace.rot=r;
      crState.stampDirty=true;
    }
    else { // 코너 자유변형: 대각 반대편 코너(fixedX/fixedY)를 고정점으로 잡고 마우스 위치가 새 코너
      // 마우스 위치를 *고정점 기준 로컬 좌표*로 변환(회전 역적용)해서 폭/높이 추출
      const cs=Math.cos(-crState.stampPlace.rot), sn=Math.sin(-crState.stampPlace.rot);
      const dx=p.x-drag.fixedX, dy=p.y-drag.fixedY;
      const localX=dx*cs - dy*sn;   // 고정점→마우스 방향의 로컬 x (드래그 코너의 부호와 같은 방향이어야 양수)
      const localY=dx*sn + dy*cs;
      // 드래그 코너의 부호(sx,sy = ±0.5). 반대편 부호로 곱해 폭/높이의 절댓값 추출
      let newW=Math.abs(localX), newH=Math.abs(localY);
      newW=Math.max(STAMP_MIN_PX,newW); newH=Math.max(STAMP_MIN_PX,newH);
      // Shift: 비례 고정 (큰 변화량 쪽 비율 따라 양 축 같이)
      if(e.shiftKey){
        const ar=drag.oAspect;
        // newW/newH 중 ar에서 더 멀어진 쪽을 우선 — 사용자 의도에 가까움
        if(newW/newH > ar) newH=newW/ar; else newW=newH*ar;
      }
      crState.stampPlace.w=newW; crState.stampPlace.h=newH;
      // 새 중심: 고정점에서 *드래그 코너 방향*으로 (w/2, h/2)만큼 떨어진 곳의 반대 = 고정점에서 중심까지 (sx*w, sy*h) 만큼 (로컬)에 회전 적용
      const cs2=Math.cos(crState.stampPlace.rot), sn2=Math.sin(crState.stampPlace.rot);
      const cxL=drag.sx*newW, cyL=drag.sy*newH;
      crState.stampPlace.cx=drag.fixedX + cxL*cs2 - cyL*sn2;
      crState.stampPlace.cy=drag.fixedY + cxL*sn2 + cyL*cs2;
      crState.stampDirty=true;
    }
    refreshStampOverlay();
  }
  function onUp(){ drag=null; }
  addEventListener('pointermove',onMove);
  addEventListener('pointerup',onUp);
  addEventListener('pointercancel',onUp);
}


return {
  bindStampOverlay,
  cancelStamp,
  clearStampState,
  commitStamp,
  loadStampFromFile,
  resetStampPlacement,
  setStampMode,
};
}

const api = { createCrStamp, stampCoverage };
if(typeof window !== 'undefined') window.TwCrStamp = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
