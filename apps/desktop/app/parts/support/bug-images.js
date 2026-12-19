/* bug-images.js — 📎 버그제보 답글 사진 — 고르기 칸 · 줄이기 · 올리기 · 작은 그림 · 크게 보기 (검사 sim-bug-images.js)
   [왜] 운영자가 답변에 «사진 요청» 을 달면 글쓴이가 다음 답글에 사진을 붙인다. 붙여도 되는지는 서버가 정한다(post.canAttach) —
     이 파일은 화면 조각만 만들고, 서버 경로는 모른다(올리기는 부르는 쪽이 넘긴 upload 함수 — bug-api.js uploadImage).
   [줄이기] 원본(JPG · PNG · WEBP · 5MB 까지)을 긴 변 1600px JPG 로. 투명한 곳은 흰 바탕(JPG 는 투명이 없어 검게 나온다).
     줄인 것이 2MB(Storage 규칙 · 서버 상한)를 넘으면 화질을 차례로 낮춘다(bug-board.js BUG_IMG_QUALITY) · 그래도 넘으면 던진다.
   [올리기] 사진마다 한 번만 — 올린 주소는 고르기 칸이 기억해, 답글 등록이 실패한 뒤 다시 눌러도 같은 사진을 또 올리지 않는다.
     올리는 동안은 칸을 잠근다(× · ＋ · 끌어 놓기 막음) — 그새 뺀 사진이 답글에 실리거나 새로 고른 사진이 빠지지 않게.
   [장 수] max 는 서버가 글마다 준 값(post.imageMax) — 앱에 박아 두지 않는다.
   [보이기] 주소는 safeHtml.safeUrl(…, 'image') 를 지난 것만 그린다. 작은 그림 · 크게 보기는 같은 목록(safeList)의 번호를 쓴다.
   ⚠️ 크게 보기(#bbImgView)는 .bb-sim 칸 — ESC 스택(shared/win-stack.js ESC_YIELD_SEL)이 이 칸이 보이는 동안 마이홈을 닫지 않고 양보하고, 여기 키 처리가 닫는다.
   [내보냄] window.TwBugImages = { pickQuality, dataUrlBytes, shrink, createBugImages }
     shrink(file, lib) → Promise<data:image/jpeg> — 브라우저 줄이기(createImageBitmap · canvas). app.js 가 deps.shrink 로 넘긴다(검사는 바꿔 끼운다).
     createBugImages({ lib, safeHtml, shrink, warn }) → { picker(root, errEl, max), thumbsHtml(cid, urls), openViewer(urls, i), closeViewer(), viewerOpen() }
   classic script — bug-board.js 다음 · bug-board-ui.js · app.js 보다 먼저 싣는다. */
(function(){
'use strict';

/* data: 주소의 바이트 수(base64 를 풀었을 때) — 모양이 아니면 -1 */
function dataUrlBytes(u){
  const m = /^data:[^,]*;base64,([A-Za-z0-9+/]*={0,2})$/.exec(String(u || ''));
  if(!m) return -1;
  const b = m[1], pad = b.endsWith('==') ? 2 : b.endsWith('=') ? 1 : 0;
  return Math.floor(b.length * 3 / 4) - pad;
}
/* 화질을 차례로 낮춰 max 바이트 안에 드는 첫 결과. encode(q) → data: 주소. 다 넘으면 null */
function pickQuality(encode, qualities, max){
  for(const q of qualities){
    const u = encode(q), n = dataUrlBytes(u);
    if(n > 0 && n <= max) return u;
  }
  return null;
}
/* 진짜 줄이기 — 그림을 풀어 긴 변을 맞추고 흰 바탕에 그려 JPG 로 */
async function shrink(file, lib){
  const bmp = await createImageBitmap(file);   // 크로미움은 EXIF 방향을 따라 돌려 준다
  try{
    const s = lib.fitSize(bmp.width, bmp.height, lib.BUG_IMG_SIDE);
    if(!s) throw new Error('그림 크기를 읽지 못했어요');
    const c = document.createElement('canvas');
    c.width = s.w; c.height = s.h;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';   // JPG 바탕 — 화면 색(토큰)이 아니라 사진 내용이다
    g.fillRect(0, 0, s.w, s.h);
    g.drawImage(bmp, 0, 0, s.w, s.h);
    const u = pickQuality((q) => c.toDataURL('image/jpeg', q), lib.BUG_IMG_QUALITY, lib.BUG_IMG_OUT_MAX);
    if(!u) throw new Error('줄여도 ' + lib.BUG_IMG_OUT_MAX + '바이트를 넘어요');
    return u;
  }finally{
    bmp.close();
  }
}

/** @param {{
 *   lib: typeof window.TwBugBoard,                                     // 상한 · 문구 · checkPick(bug-board.js)
 *   safeHtml: { text: (s: string) => string, attr: (s: string) => string, safeUrl: (u: string, kind: string) => string },   // TwSafeHtml
 *   shrink: (file: File, lib: object) => Promise<string>,              // 줄이기(TwBugImages.shrink)
 *   warn: (...a: any[]) => void,                                       // 줄이기 실패 기록(console.warn)
 * }} deps */
function createBugImages(deps){
  const lib = deps.lib;
  const safeHtml = deps.safeHtml;
  const shrinkFile = deps.shrink;
  const warn = deps.warn;
  const T = lib.BUG_IMG_TEXT;
  const $ = (id) => document.getElementById(id);
  const esc = safeHtml.attr;   // 속성 · 글 자리 모두(다섯 글자를 엔티티로)

  /* 그려도 되는 주소만 — 작은 그림 · 크게 보기가 같은 번호를 쓴다 */
  const safeList = (urls) => (Array.isArray(urls) ? urls : []).map((u) => safeHtml.safeUrl(u, 'image')).filter(Boolean);

  /* 📎 고르기 칸 — root 안에 그린다. 고른 사진은 바로 줄여 미리 보인다. errEl 에 «왜 못 붙였나» 를 적는다 · max = 붙일 수 있는 장 수(서버 값) */
  function picker(root, errEl, max){
    const items = [];   // { dataUrl, url(올렸으면 주소) }
    let working = 0;    // 줄이는 중인 수
    let sending = false;   // 올리는 중 — 칸을 잠근다
    root.innerHTML = '<div class="bb-att-h">' + safeHtml.text(T.pickHead) + ' <b class="bb-att-n"></b> <small>' + safeHtml.text(T.pickNote(max)) + '</small></div>' +
      '<div class="bb-att-grid"></div>' +
      '<input type="file" class="bb-att-file" accept="' + safeHtml.attr(lib.BUG_IMG_TYPES.join(',')) + '" multiple hidden>';
    const grid = root.querySelector('.bb-att-grid'), input = root.querySelector('.bb-att-file'), nEl = root.querySelector('.bb-att-n');

    function draw(){
      grid.textContent = '';
      items.forEach((it, i) => {
        const cell = document.createElement('div');
        cell.className = 'bb-att-cell';
        const img = document.createElement('img');
        img.src = safeHtml.safeUrl(it.dataUrl, 'image'); img.alt = '붙인 사진 ' + (i + 1);
        const x = document.createElement('button');
        x.type = 'button'; x.className = 'bb-att-x'; x.textContent = '×'; x.title = '사진 빼기';
        x.disabled = sending;
        x.addEventListener('click', () => { if(sending) return; items.splice(items.indexOf(it), 1); draw(); });
        cell.append(img, x);
        grid.appendChild(cell);
      });
      for(let k = 0; k < working; k++){
        const cell = document.createElement('div');
        cell.className = 'bb-att-cell wait';
        cell.textContent = '줄이는 중…';
        grid.appendChild(cell);
      }
      if(!sending && items.length + working < max){
        const add = document.createElement('button');
        add.type = 'button'; add.className = 'bb-att-add'; add.textContent = '＋ 사진 고르기';
        add.title = '여기에 끌어다 놓아도 돼요';
        add.addEventListener('click', () => input.click());
        grid.appendChild(add);
      }
      nEl.textContent = items.length + ' / ' + max;
    }
    /* 하나씩 — 고를 수 없는 파일은 까닭을 적고 건너뛴다 */
    async function add(files){
      if(sending) return;
      errEl.textContent = '';
      for(const f of Array.from(files || [])){
        const why = lib.checkPick(f, items.length + working, max);
        if(why){ errEl.textContent = why; continue; }
        working++; draw();
        try{ items.push({ dataUrl: await shrinkFile(f, lib), url: null }); }
        catch(e){ errEl.textContent = T.unreadable; warn('[버그제보] 사진 줄이기 실패', (e && e.message) || e); }
        finally{ working--; draw(); }
      }
    }
    input.addEventListener('change', () => { const fs = Array.from(input.files || []); input.value = ''; add(fs); });
    root.addEventListener('dragover', (e) => { e.preventDefault(); root.classList.add('drop'); });
    root.addEventListener('dragleave', () => root.classList.remove('drop'));
    root.addEventListener('drop', (e) => { e.preventDefault(); root.classList.remove('drop'); add(e.dataTransfer && e.dataTransfer.files); });
    draw();

    return {
      count: () => items.length,
      busy: () => working > 0,
      /* 아직 안 올린 사진만 차례로 올리고 전부의 주소를 돌려준다. 하나라도 실패하면 던진다(올린 것은 기억 — 다시 누르면 남은 것만) */
      async upload(send, onStep){
        sending = true; draw();
        try{
          for(let i = 0; i < items.length; i++){
            if(items[i].url) continue;
            onStep(i + 1, items.length);
            items[i].url = await send(items[i].dataUrl);
          }
          return items.map((it) => it.url);
        }finally{
          sending = false; draw();
        }
      },
    };
  }

  /* 글쓴이 답글의 작은 그림 줄 — 누르면 크게(data-act="img" · data-cid 로 부르는 쪽이 그 댓글의 주소를 다시 찾는다) */
  function thumbsHtml(cid, urls){
    const list = safeList(urls);
    if(!list.length) return '';
    return '<div class="bb-imgs">' + list.map((u, i) =>
      '<button type="button" class="bb-img" data-act="img" data-cid="' + esc(cid) + '" data-i="' + i + '" title="크게 보기">' +
      '<img src="' + esc(u) + '" alt="첨부 사진 ' + (i + 1) + '" loading="lazy"></button>').join('') + '</div>';
  }

  /* 🔍 크게 보기 — 게시판 안을 덮는 칸(#bbImgView). ◀ ▶ · ← → 로 넘기고 × · Esc · 바깥을 누르면 닫는다 */
  let shown = [], at = 0;
  const viewerOpen = () => { const v = $('bbImgView'); return !!v && v.classList.contains('on') && v.offsetParent !== null; };
  function paint(){
    $('bbImgBig').src = safeHtml.safeUrl(shown[at], 'image');
    $('bbImgBig').alt = '첨부 사진 ' + (at + 1);
    $('bbImgNo').textContent = (at + 1) + ' / ' + shown.length;
    $('bbImgPrev').disabled = at <= 0;
    $('bbImgNext').disabled = at >= shown.length - 1;
  }
  function openViewer(urls, i){
    shown = safeList(urls);
    if(!shown.length) return;
    at = Math.min(Math.max(0, Math.floor(Number(i) || 0)), shown.length - 1);
    paint();
    $('bbImgView').classList.add('on');
    $('bbImgX').focus();
  }
  function closeViewer(){
    const v = $('bbImgView'); if(!v) return;
    v.classList.remove('on');
    $('bbImgBig').removeAttribute('src');
    shown = [];
  }
  const step = (d) => { const n = at + d; if(n >= 0 && n < shown.length){ at = n; paint(); } };
  function bindViewer(){
    const v = $('bbImgView'); if(!v) return;
    $('bbImgPrev').addEventListener('click', () => step(-1));
    $('bbImgNext').addEventListener('click', () => step(1));
    $('bbImgX').addEventListener('click', closeViewer);
    v.addEventListener('click', (e) => { if(e.target === v) closeViewer(); });
    // 캡처 — 마이홈 창의 Esc(win-stack)는 이 칸이 보이는 동안 양보한다
    document.addEventListener('keydown', (e) => {
      if(e.defaultPrevented || !viewerOpen()) return;
      if(e.key === 'Escape'){ e.preventDefault(); closeViewer(); }
      else if(e.key === 'ArrowLeft'){ e.preventDefault(); step(-1); }
      else if(e.key === 'ArrowRight'){ e.preventDefault(); step(1); }
    }, true);
  }
  bindViewer();

  return { picker, thumbsHtml, openViewer, closeViewer, viewerOpen };
}

const out = { pickQuality, dataUrlBytes, shrink, createBugImages };
if(typeof window !== 'undefined') window.TwBugImages = out;
if(typeof module !== 'undefined' && module.exports) module.exports = out;
})();
