/* gacha-album.js — 🎰 도감 규칙(꾸미기 창 «도감» 탭) — 어떤 도감이 있는지 · 몇 개 모았는지 · 줄에 보일 그림 · 페이지.
   ★ 시즌 이름 · 이름표 · 돌아오는 달의 정본이다 — gacha.js(뽑기 풀 · 서버 시즌 · 뽑기 창 글)도 여기를 읽는다. 시즌을 더하면 여기 한 곳만.
   순수 함수다(DOM · firebase · 저장 없음). 화면은 gacha.js 가 그린다.
   ★ 쪽 수 · 쪽 번호 바로잡기는 꾸미기 창 파츠 칸과 같은 한 벌(shared/paging.js — html 이 이 파일보다 먼저 싣는다) — 그대로 내놓는다.
   ★ 도감 = «⭐ 상시» 하나 + 시즌(봄 · 여름 · 가을 · 겨울) — 파츠가 하나라도 있는 것만 줄을 세운다.
     파츠의 rec.season 이 비면 상시, 아는 시즌 이름이면 그 시즌이다. 모르는 이름은 어느 도감에도 넣지 않는다
     (뽑기 풀도 아는 시즌만 돈다 — 넣으면 영영 못 모으는 칸이 생긴다).
   ★ 줄 그림 셋은 **뽑은 파츠에서만** 고른다 — 안 뽑은 파츠의 그림은 도감 안에서도 «???» 로 가린다.
   검사: checks/sim-gacha-album.js */
(function(){

const paging = TwPaging;   // 📄 쪽 수 · 쪽 번호 바로잡기(shared/paging.js — 먼저 싣는 아래층 · 순수)

const ALBUM_KEYS = Object.freeze(['', 'spring', 'summer', 'autumn', 'winter']);   // 줄 순서 — '' = 상시
const ALBUM_LABEL = Object.freeze({ '':'⭐ 상시', spring:'🌸 봄', summer:'🌊 여름', autumn:'🍂 가을', winter:'❄ 겨울' });
const ALBUM_MONTH = Object.freeze({ spring:'3월', summer:'6월', autumn:'9월', winter:'12월' });   // 안 뽑은 칸 «n월에 돌아옴»
const ALBUM_THUMBS = 3;

function isAlbumKey(key){ return typeof key === 'string' && ALBUM_KEYS.includes(key); }

/* 시즌 밖 파츠가 가챠에 다시 나오는 달 — 뽑기 풀은 지금 시즌 파츠만 돈다(gacha.js _poolFor).
   상시 · 모르는 시즌 · 지금 시즌이거나, 지금 시즌을 모르면(null) '' — 모르는 채로 «n월에 돌아옴» 을 말하지 않는다. */
function offSeasonMonth(partSeason, seasonNow){
  if(!partSeason || !isAlbumKey(partSeason) || !isAlbumKey(seasonNow) || partSeason === seasonNow) return '';
  return ALBUM_MONTH[partSeason];
}

/* 덜 모은 시즌 밖 파츠 안내 한 줄 — 도감 칸 풀이 · 꾸미기 창 🔒 색상 줄이 같이 쓴다(month 가 비면 '') */
function offSeasonNote(month){
  return month ? '지금은 가챠에 안 나와요 — ' + month + ' 시즌에 다시 나와요' : '';
}

/* 뽑기 창 «컴플리트» 글 — 빈 것은 이번 시즌 풀뿐이다. 덜 모은 다른 시즌 파츠(laterSeasons — 그 파츠들의 season)가 있으면
   그 시즌에 다시 나온다고 같이 말한다(«컴플리트» 를 보고 다른 시즌 칸까지 다 모은 줄 알지 않게). */
function seasonCompleteText(seasonNow, laterSeasons){
  const label = (seasonNow && isAlbumKey(seasonNow)) ? ALBUM_LABEL[seasonNow] : '';
  const later = ALBUM_KEYS.filter(k => offSeasonMonth(k, seasonNow) && (laterSeasons || []).includes(k));
  return (label ? '이번 시즌(' + label + ') 가챠는 컴플리트예요.' : '지금 나오는 가챠는 컴플리트예요.')
    + '\n티켓은 그대로 보관돼요. 다음 시즌에 쓸 수 있어요.'
    + (later.length ? '\n덜 모은 파츠는 그 시즌에 다시 나와요 — ' + later.map(k => ALBUM_LABEL[k] + '(' + ALBUM_MONTH[k] + ')').join(' · ') : '');
}

/* 그 도감에 드는 파츠 — 등록 순서(order)대로 */
function albumParts(parts, key){
  if(!isAlbumKey(key)) return [];
  return (parts || []).filter(p => p && (p.season || '') === key)
    .sort((a, b) => (a.order | 0) - (b.order | 0));
}

/* 도감 줄 목록 — count(id) 는 뽑은 수. 파츠가 없는 도감은 뺀다. */
function albumList(parts, count){
  const out = [];
  ALBUM_KEYS.forEach(key => {
    const list = albumParts(parts, key);
    if(!list.length) return;
    const owned = list.filter(p => (count(p.id) | 0) > 0);
    out.push({ key, label: ALBUM_LABEL[key], total: list.length, owned: owned.length, thumbs: owned.slice(0, ALBUM_THUMBS) });
  });
  return out;
}

/* 모은 비율(0~100 정수) — 진행 막대 폭 */
function albumPct(owned, total){
  if(!(total > 0)) return 0;
  return Math.max(0, Math.min(100, Math.round((owned | 0) * 100 / total)));
}

/* 📄 페이지 — 몇 쪽인지 · 쪽 번호 바로잡기는 공용(paging) · 그 파츠가 있는 쪽 */
const pageCount = paging.pageCount;
const clampPage = paging.clampPage;
function pageOf(list, id, size){
  const at = (list || []).findIndex(p => p.id === id);
  return at < 0 ? -1 : Math.floor(at / size);
}

const api = { ALBUM_KEYS, ALBUM_LABEL, ALBUM_MONTH, ALBUM_THUMBS, isAlbumKey, offSeasonMonth, offSeasonNote, seasonCompleteText, albumParts, albumList, albumPct, pageCount, clampPage, pageOf };
if(typeof window !== 'undefined') window.TwGachaAlbum = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
