/* myhome-preset.js — 👑 디자인 프리셋 규칙: «지금 디자인 → 칸» · 저장본 씻기 · 그림 키 (검사 sim-myhome-preset.js)
   [왜] 이 판단이 디자인 스튜디오(myhome-edit.js)의 저장 · 불러오기 · 이름 고치기 · 칸 그리기 · IMG 올리기에 흩어져 있었다.
     한쪽만 고치면 칸에 담는 것과 칸에서 꺼내는 것이 어긋난다(그림 키를 하나 빠뜨리면 칸끼리 같은 파일을 덮는다).
   ★ 칸 한 벌 = 색 + 그림(theme 의 그림 키 · 바깥 배경 bg.img) 통째. 그림까지 담은 칸은 img:true 표시를 단다.
     고르면 페이지 몫(page = { avatar, stickers })도 담는다 — 적용하면 사진 · 스티커가 통째로 갈린다.
   ★ 칸 → 지금 디자인(적용)은 서버가 한 번에 한다(POST …/presets/{i}/apply — myhome-store.js applyPreset). 규칙은 예전 앱 규칙 그대로:
     img:true 칸은 색 · 그림 통째 · 표시가 없는 칸은 색만 갈고 지금 그림을 둔다 · 몫이 있으면 사진 · 스티커 통째.
   ★ 그림은 서버에 올릴 때마다 새 주소를 받는다(상태 주인 myhome-store.js upload) — 칸마다 다른 파일 이름을 만들 필요가 없다(예전 uploadSlot 은 걷었다).
   ⚠️ 옛 앱의 씻기는 bg 의 그림과 img 표시를 버린다 — 옛 앱이 새 저장본을 읽으면 그 칸은 «색만» 칸으로 보인다(깨지지 않는다).
   ★ 순수 함수만 — DOM · firebase · _myHomeData 를 모른다. 받은 값을 고치지 않고 새 값을 돌려준다.
   받는 것 없음(실릴 때 바로 만든다). 내보냄: window.TwMyHomePreset = { MAX, NAME_MAX, imgKeyOf, imgKeys, normalize, cur, snapshot }.
   app.js · myhome-edit.js 보다 먼저 싣는 classic script. */
(function(){

const MAX = 3;        // 칸 수
const NAME_MAX = 8;   // 칸 이름 — 세 칸이 340px 안에 나란히 서므로 길면 잘린다

/* 디자인 스튜디오 항목(_MH_DS_ROWS 의 한 줄) → 그 항목 그림이 들어가는 theme 키 */
function imgKeyOf(row){ return row.imgKey || (row.key + 'Img'); }
/* 그림 키 집합 — 항목 표에서 뽑는다. 여기에 다시 적으면 항목이 늘 때 한쪽만 고쳐진다 */
function imgKeys(rows){
  const s = new Set();
  Object.keys(rows || {}).forEach(tab=>{
    (rows[tab] || []).forEach(row=>{ if(row && row.img && !row.group) s.add(imgKeyOf(row)); });
  });
  return s;
}
/* 그림 값으로 칸에 담을 수 있는가 — Storage 주소만. data: 글(옛 base64 그림 · 저장 전 바깥 그림)은 칸마다 복사되면 홈 노드가 몇 배로 커진다 */
function _storable(v){ return typeof v === 'string' && !!v && v.indexOf('data:') !== 0; }
/* 바깥 배경 한 벌 — 그림이 있으면 그림(color 와 배타), 없으면 색, 둘 다 없으면 null */
function _bgOf(bg, withImg){
  if(!bg) return null;
  if(withImg && _storable(bg.img)) return { img: bg.img };
  return bg.color ? { color: bg.color } : null;
}
/* 저장본을 늘 MAX 칸 배열로 씻는다.
   ⚠️ Realtime DB 는 빈 자리가 있는 배열을 {0:…, 2:…} 객체로 돌려준다 — 배열로 단정하면 두 칸만 저장한 사람의 목록이 사라진다. */
function normalize(raw){
  const out = new Array(MAX).fill(null);
  if(!raw || typeof raw !== 'object') return out;
  for(let i = 0; i < MAX; i++){
    const p = raw[i];
    if(!p || typeof p !== 'object') continue;
    const withImg = p.img === true;
    out[i] = {
      name : String(p.name || '').slice(0, NAME_MAX),
      theme: (p.theme && typeof p.theme === 'object') ? p.theme : {},
      bg   : _bgOf(p.bg, withImg),
    };
    if(withImg) out[i].img = true;
    if(p.page && typeof p.page === 'object') out[i].page = _pageOf(p.page);
  }
  return out;
}
/* 페이지 몫 한 벌 — 사진 주소(없으면 null) · 스티커 {sid:…}. 키 차례는 myhome-api.js presetsOf 와 같다(저장본 견주기가 글로 견준다) */
function _pageOf(pg){
  return {
    avatar : _storable(pg.avatar) ? pg.avatar : null,
    stickers: (pg.stickers && typeof pg.stickers === 'object' && !Array.isArray(pg.stickers)) ? JSON.parse(JSON.stringify(pg.stickers)) : {},
  };
}
/* 고른 칸 번호 — 틀린 값이면 0 */
function cur(raw){
  const n = parseInt(raw, 10);
  return (n >= 0 && n < MAX) ? n : 0;
}
/* 지금 디자인(home = { theme, bg, avatar, stickers }) → 칸 한 벌 — 색과 그림(Storage 주소) 통째.
   withPage 면 사진 · 스티커도 — 아직 안 올린 사진(data: 미리보기)은 «사진 없음» 으로 담지 않고 스티커는 Storage 주소인 것만 */
function snapshot(home, keys, name, withPage){
  const h = home || {};
  const t = h.theme || {};
  const theme = {};
  Object.keys(t).forEach(k=>{ if(t[k] && (!keys.has(k) || _storable(t[k]))) theme[k] = t[k]; });
  const out = {
    name : name || '',
    theme,
    bg   : _bgOf(h.bg, true),
    img  : true,
  };
  if(withPage === true){
    const st = {};
    const src = (h.stickers && typeof h.stickers === 'object') ? h.stickers : {};
    Object.keys(src).forEach(sid=>{ if(src[sid] && _storable(src[sid].img)) st[sid] = src[sid]; });
    out.page = _pageOf({ avatar: h.avatar, stickers: st });
  }
  return out;
}
const api = { MAX, NAME_MAX, imgKeyOf, imgKeys, normalize, cur, snapshot };
if(typeof window !== 'undefined') window.TwMyHomePreset = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
