/* lecture-store.js — 🎧 등록한 강의 저장(userData/focus-lectures.json · 이 PC 에만)
   ・한 건: { key, name, word } — key 판정 축(예: 'win:chrome.exe') · name 표시용 실행 파일 이름 · word 창 제목에서 찾을 말. 창 제목은 저장하지 않는다.
   ・내놓는 것: createLectureStore({ fs, file, log }) → { list(), add(rec), remove(i), blocked() } — add · remove 는 { ok, reason } (reason: 'blocked' · 'full' · 'same' · 'write' · 'bad').
   ⚠️ 파일이 있는데 못 읽으면 막힌 상태(blocked)로 둔다 — 빈 목록으로 덮어쓰면 등록한 것이 사라진다.
   ⚠️ 저장에 실패하면 목록도 되돌린다 — 화면에만 있고 다시 켜면 사라지는 등록을 만들지 않는다.
   검사: checks/sim-lecture-focus.js */
'use strict';

const LECTURE_MAX = 3;

const isRec = (r) => !!r && ['key', 'name', 'word'].every(k => typeof r[k] === 'string' && r[k]);

function createLectureStore(deps){
  const fs = deps.fs, file = deps.file, log = deps.log;
  let items = [], bad = false;
  try{
    const arr = JSON.parse(fs.readFileSync(file, 'utf8'));
    if(!Array.isArray(arr) || !arr.every(isRec)) throw new Error('모양이 다름');
    items = arr.slice(0, LECTURE_MAX);
  }catch(err){
    if(!err || err.code !== 'ENOENT'){
      bad = true;
      log('[강의] 등록한 강의를 읽지 못함: ' + (err && (err.code || err.name)));   // message 는 적지 않는다 — JSON 오류 글에 파일 내용(등록한 말)이 들어간다
    }
  }

  function commit(next){
    try{ fs.writeFileSync(file, JSON.stringify(next)); }
    catch(err){ log('[강의] 저장 실패: ' + (err && err.message || err)); return { ok: false, reason: 'write' }; }
    items = next;
    log('[강의] 등록 ' + items.length + '개');   // 등록한 말은 적지 않는다 — 진단 기록은 제보에 실릴 수 있다
    return { ok: true };
  }
  function add(rec){
    if(bad) return { ok: false, reason: 'blocked' };
    if(!isRec(rec)) return { ok: false, reason: 'bad' };
    if(items.some(r => r.key === rec.key && r.word.toLowerCase() === rec.word.toLowerCase())) return { ok: false, reason: 'same' };
    if(items.length >= LECTURE_MAX) return { ok: false, reason: 'full' };
    return commit(items.concat({ key: rec.key, name: rec.name, word: rec.word }));
  }
  function remove(i){
    if(bad) return { ok: false, reason: 'blocked' };
    if(!Number.isInteger(i) || !items[i]) return { ok: false, reason: 'bad' };
    return commit(items.filter((_, n) => n !== i));
  }
  return { list: () => items.slice(), add, remove, blocked: () => bad };
}

module.exports = { createLectureStore, LECTURE_MAX };
