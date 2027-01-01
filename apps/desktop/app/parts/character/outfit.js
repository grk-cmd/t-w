/* outfit.js — 👗 옷 한 벌 규칙(순수 · DOM · 저장 · 서버 없음 · 검사 sim-outfit.js)
   한 벌 = 캐릭터가 입은 꾸미기 파츠 { 카테고리: [entry…] }. entry 는 def.equippedParts 의 것 그대로(id · xf(크기 · 위치 · 색 · 그림) · instances).
   귀 · 책상 · 책상 위 아이템은 옷이 아니다 — 벗기지도 담지도 않는다. 모르는 카테고리도 손대지 않는다.
   deps: entriesForCat · partEntryId · partEntryXf · isDeskPartCat · partCatInfo(premium-assets.js)
   내보냄: window.TwOutfit = { createOutfit(deps) } → { partsOf(def) · countOf(parts) · keep(parts, canWear) · takeOff(def) · putOn(def, parts, canWear) · same(a, b) } */
(function(){
'use strict';

const clone = (v) => JSON.parse(JSON.stringify(v));
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/* 견주기용 모양 — 키 차례 · 안 적힌 기본값이 달라도 같은 옷이면 같은 글 */
function norm(v){
  if(Array.isArray(v)) return v.map(norm);
  if(!isObj(v)) return v;
  const o = {};
  Object.keys(v).sort().forEach(k => { const x = norm(v[k]); if(x !== null && x !== undefined && !(isObj(x) && !Object.keys(x).length)) o[k] = x; });
  return o;
}
const xfKey = (xf) => norm(Object.assign({ scale: 1, pos: [0, 0, 0], rot: [0, 0, 0] }, xf));

/** @param {{ entriesForCat: Function, partEntryId: Function, partEntryXf: Function, isDeskPartCat: (info: object) => boolean, partCatInfo: (cat: string) => (object|null|undefined) }} deps */
function createOutfit(deps){
  const entriesForCat = deps.entriesForCat;
  const partEntryId = deps.partEntryId;
  const partEntryXf = deps.partEntryXf;
  const isDeskPartCat = deps.isDeskPartCat;
  const partCatInfo = deps.partCatInfo;

  const wearCats = (def) => Object.keys((def && def.equippedParts) || {}).filter(cat => partCatInfo(cat) && !isDeskPartCat(partCatInfo(cat)));
  const entryOf = (e) => clone(isObj(e) ? e : { id: partEntryId(e), xf: partEntryXf(e) });

  /* 지금 입은 옷의 사본 */
  function partsOf(def){
    const out = {};
    wearCats(def).forEach(cat => { const list = entriesForCat(def, cat).filter(e => partEntryId(e)).map(entryOf); if(list.length) out[cat] = list; });
    return out;
  }
  const countOf = (parts) => Object.keys(parts || {}).reduce((n, cat) => n + parts[cat].length, 0);

  /* canWear(id) 인 파츠만 남긴 사본과 빠진 id — 저장 · 견주기 · 입기가 같은 것을 쓴다 */
  function keep(parts, canWear){
    const kept = {}, left = [];
    Object.keys(parts).forEach(cat => {
      const list = parts[cat].filter(e => { if(canWear(e.id)) return true; left.push(e.id); return false; }).map(clone);
      if(list.length) kept[cat] = list;
    });
    return { parts: kept, left };
  }

  /* 전부 벗는다 — 맞춰 둔 값은 partXfMemory 에 남겨 낱개로 다시 입어도 그대로다. @return 벗은 옷 */
  function takeOff(def){
    const off = partsOf(def);
    def.partXfMemory = def.partXfMemory || {};
    Object.keys(off).forEach(cat => {
      off[cat].forEach(e => { def.partXfMemory[cat + ':' + e.id] = clone(partEntryXf(e)); });
      delete def.equippedParts[cat];
    });
    return off;
  }
  /* 입은 옷을 벗고 parts 로 갈아입는다. canWear(id) 가 아니라고 한 파츠는 빼고 그 id 를 돌려준다 */
  function putOn(def, parts, canWear){
    takeOff(def);
    def.equippedParts = def.equippedParts || {};
    const k = keep(parts, canWear);
    Object.keys(k.parts).forEach(cat => { const list = k.parts[cat]; def.equippedParts[cat] = list.length === 1 ? list[0] : list; });
    return k.left;
  }

  const keyOf = (parts) => JSON.stringify(Object.keys(parts).sort().map(cat => [cat, parts[cat]
    .map(e => [e.id, xfKey(e.xf), (e.instances || []).map(xfKey)]).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)]));
  const same = (a, b) => keyOf(a) === keyOf(b);

  return { partsOf, countOf, keep, takeOff, putOn, same };
}

const api = { createOutfit };
if(typeof window !== 'undefined') window.TwOutfit = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
