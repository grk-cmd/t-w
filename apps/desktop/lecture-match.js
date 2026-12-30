/* lecture-match.js — 🎧 강의 창 알아보기 규칙(순수 · main 쪽) — 앞 창 판정 · 등록 확인 · 등록 창 목록에 쓴다. 렌더러는 결과만 받는다 (검사 sim-lecture-focus.js)
   ・siteTitle(title) — 창 제목 끝의 브라우저 이름을 뗀다(«… - Chrome» 의 Chrome 이 강의 이름으로 걸리지 않게)
   ・hasWord(title, word) — 그 제목에 등록한 말이 있는가(대소문자 · 겹친 공백 · 한글 조합 방식 무시)
   ・matchLecture(list, key, title) — 앞 창에 맞는 등록 한 건 · 없으면 null
   ・cleanWord(s) — 저장할 말(WORD_MIN~WORD_MAX 자) · 못 쓰면 ''
   ・guessWord(title) — 등록 창에 미리 넣는 말(제목의 마지막 토막 — 보통 사이트 이름) · programLabel(name) — 'chrome.exe' → 'Chrome'
   ・checkWord(title, word) — 등록할 말이 되는가 → { word } 또는 { reason: 'word'(글자 수) · 'title'(그 창 제목에 없음) } · windowRow(w) — 등록 창 목록 한 줄 */
'use strict';

const WORD_MIN = 2;    // 한 글자는 아무 제목에나 걸린다
const WORD_MAX = 40;
const LABELS = Object.freeze({ 'chrome.exe': 'Chrome', 'msedge.exe': 'Edge', 'whale.exe': 'Whale', 'firefox.exe': 'Firefox', 'brave.exe': 'Brave', 'opera.exe': 'Opera' });
/* 엣지는 «Microsoft» 뒤에 안 보이는 글자(U+200B)를 넣고, 그 앞에 프로필 이름 · «및 페이지 2개 더» 를 붙인다.
   프로필은 아는 이름만 뗀다 — 아무 토막이나 떼면 프로필이 안 붙는 PC 에서 사이트 이름이 잘린다 */
const EDGE_TAIL = /( 및 페이지 \d+개 더| and \d+ more pages?)?( - (개인|회사|Personal|Work|프로필 \d+|Profile \d+))? - Microsoft\u200b? Edge$/i;
const BROWSER_TAIL = /\s+[-—–]\s+(Google Chrome|Chrome|Whale|네이버 웨일|Mozilla Firefox|Firefox|Brave|Opera)$/i;

const flat = (s) => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim();

function siteTitle(title){
  const t = flat(title);
  return (EDGE_TAIL.test(t) ? t.replace(EDGE_TAIL, '') : t.replace(BROWSER_TAIL, '')).trim();
}
function cleanWord(s){
  const w = flat(s);
  return w.length >= WORD_MIN && w.length <= WORD_MAX ? w : '';
}
function hasWord(title, word){
  const w = cleanWord(word);
  return !!w && siteTitle(title).toLowerCase().includes(w.toLowerCase());
}
function matchLecture(list, key, title){
  if(!key || !title) return null;
  return list.find(r => r.key === key && hasWord(title, r.word)) || null;
}
function guessWord(title){
  const parts = siteTitle(title).split(/\s+[-—–|:]\s+/).filter(Boolean);
  return cleanWord((parts[parts.length - 1] || '').slice(0, WORD_MAX));
}
function programLabel(name){
  const n = String(name || '');
  return LABELS[n.toLowerCase()] || n.replace(/\.exe$/i, '');
}

function checkWord(title, word){
  const w = cleanWord(word);
  if(!w) return { reason: 'word' };
  return hasWord(title, w) ? { word: w } : { reason: 'title' };
}
const windowRow = (w) => ({ name: w.name, path: w.path, title: w.title, site: siteTitle(w.title), label: programLabel(w.name), word: guessWord(w.title) });

module.exports = { siteTitle, hasWord, matchLecture, cleanWord, guessWord, programLabel, checkWord, windowRow, WORD_MIN, WORD_MAX };
