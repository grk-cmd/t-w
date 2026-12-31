/* letter-box.js — 🎄 알림함 «받은 편지» 칸(크리스마스에 받은 편지 보관함) (검사 sim-letter-box.js)
   책임: 받은 편지 한 벌(받는 중 · 못 받음 · 받음)과 칸 그리기 — 한 통이면 바로 편지, 여러 통이면 봉투를 고른다 · 추천곡 바 · 읽음 표시.
   ★ 크리스마스 창(xmas/)은 이벤트가 끝나면 닫히고 없어진다. 편지는 탈퇴할 때까지 서버에 남으므로 보는 곳은 여기다.
   ★ 요청은 알림함에 처음 들어올 때 한 번(세션마다). 못 받았으면 다음에 들어올 때 다시 · 폴링 없음.
   ★ 못 받은 것은 «없음» 이 아니다 — 받기에 실패하면 왼쪽 메뉴를 숨기지 않고 «불러오지 못했어요 · 다시 시도» 를 그린다.
   ★ 편지 글 · 곡 제목은 남이 쓴 값 — textContent 로만 넣는다.
   classic script(window.TwLetterBox) — myhome-inbox.js 보다 먼저 싣는다. app.js 가 `createLetterBox(deps)` 한 번. */
(function(){
'use strict';

/**
 * @param {{ doc:Document,
 *           fetchLetters:()=>Promise<{ ok:boolean, got?:object, err?:any }>,
 *           gotOf:(got:any)=>Array<{ n:number, text:string, song:{ id:string, title:string }|null }>,
 *           readMarks:{ get:()=>Set<number>, add:(n:number)=>void },
 *           songBar:(el:HTMLElement)=>{ set:(song:object|null)=>void, get:()=>object|null },
 *           onChange:()=>void, onRead:()=>void, notifyError:(code:string, err?:any)=>void }} deps
 *   fetchLetters — 받은 편지 서버 읽기(xmas-api received) · readMarks — 이 PC 읽음 표시(크리스마스 창과 같은 것)
 *   songBar — 추천곡 바(xmas-song) · onChange — 상태가 바뀜(우편함 다시 그리기) · onRead — 편지를 읽음(런처 빨간 점 다시 보기)
 */
function createLetterBox(deps){
  const doc = deps.doc;
  const fetchLetters = deps.fetchLetters;
  const gotOf = deps.gotOf;
  const readMarks = deps.readMarks;
  const songBar = deps.songBar;
  const onChange = deps.onChange;
  const onRead = deps.onRead;
  const notifyError = deps.notifyError;
  const $ = (id) => doc.getElementById(id);

  let status = 'idle', letters = [], openedN = null, gen = 0;   // gen — 세션 reset 마다 올린다(앞 계정의 늦은 답을 버린다)
  let bar = null;

  /* manual — 사용자가 이 칸을 고르거나 «다시 시도» 를 눌렀다. 그때만 오류 번호를 띄운다 */
  async function load(manual){
    if (status === 'loading') return;
    const my = gen;
    status = 'loading';
    onChange();
    const r = await fetchLetters();
    if (my !== gen) return;
    if (r.ok){ letters = gotOf(r.got); status = 'ready'; }
    else { status = 'error'; if (manual) notifyError('E-MH-31', r.err); }
    onChange();
  }

  /** 알림함에 들어올 때 — 아직 안 받았거나 못 받았으면 받는다 */
  function enter(){ if (status === 'idle' || status === 'error') load(false); }
  /** 이 칸을 고를 때(왼쪽 메뉴 · 편지 알림의 [가기]) — 봉투부터 · 가진 편지가 없으면 다시 받는다(배달 전에 받아 둔 빈 답일 수 있다) */
  function select(){ openedN = null; if (!letters.length) load(true); }
  /** 왼쪽 메뉴에 보이는가 — 받은 편지가 있거나, 있는지 못 알아봤을 때 */
  const hasTab = () => letters.length > 0 || status === 'error';

  const current = () => (letters.length === 1 ? letters[0] : letters.find(g => g.n === openedN) || null);
  function setSong(song){
    if (!bar) bar = songBar($('mhLtrSong'));
    bar.set(song);   // 듣던 곡과 다르거나 null 이면 멈춘다
  }
  /** 칸을 벗어날 때(다른 칸 · 다른 탭 · 마이홈 닫기) — 추천곡을 멈춘다. 곡은 다시 걸어 둔다(마이홈을 다시 열 때는 칸을 새로 그리지 않는다) */
  function leave(){
    if (!bar) return;
    const song = bar.get();
    bar.set(null); bar.set(song);
  }

  function envelope(g, i, read){
    const b = doc.createElement('button'); b.type = 'button'; b.className = 'xm-env' + (read ? ' read' : ' new');
    const box = doc.createElement('span'); box.className = 'xm-envbox';
    const seal = doc.createElement('span'); seal.className = 'xm-seal'; seal.textContent = '♥';
    box.appendChild(seal);
    const t = doc.createElement('span'); t.className = 'xm-envt'; t.textContent = (i + 1) + '번째 편지' + (read ? ' · 읽음' : '');
    b.appendChild(box); b.appendChild(t);
    b.onclick = () => { openedN = g.n; render(); };
    return b;
  }
  /** 칸 그리기 — 우편함이 이 칸을 보여 줄 때만 부른다(그린 편지는 읽음이 된다) */
  function render(){
    const has = letters.length > 0, g = current();
    $('mhLtrState').hidden = has;
    $('mhLtrStateText').textContent = has ? '' : status === 'ready' ? '받은 편지가 없어요' : status === 'error' ? '편지를 불러오지 못했어요' : '편지를 불러오는 중…';
    $('mhLtrRetry').hidden = status !== 'error';
    $('mhLtrBody').hidden = !has;
    $('mhLtrCnt').textContent = letters.length + '통';
    $('mhLtrOpened').hidden = !g;
    $('mhLtrBack').hidden = letters.length < 2;
    if (g && !readMarks.get().has(g.n)){ readMarks.add(g.n); onRead(); }
    $('mhLtrText').textContent = g ? g.text : '';
    $('mhLtrSongRow').hidden = !(g && g.song);
    setSong(g ? g.song : null);
    const envs = $('mhLtrEnvs'); envs.hidden = !!g; envs.textContent = '';
    if (g) return;
    const read = readMarks.get();
    letters.forEach((l, i) => envs.appendChild(envelope(l, i, read.has(l.n))));
  }

  /** 세션 시작 — 버튼을 걸고, 세션이 끝나면 앞 계정의 편지를 버린다(서버에 묻지 않는다) */
  function start(session){
    $('mhLtrRetry').onclick = () => load(true);
    $('mhLtrBack').onclick = () => { openedN = null; render(); };
    session.onReset(() => { gen++; status = 'idle'; letters = []; openedN = null; render(); onChange(); });   // render — 화면에 남은 글 · 곡도 비운다
  }

  return { start, enter, select, leave, render, hasTab };
}

const api = Object.freeze({ createLetterBox });
if (typeof window !== 'undefined') window.TwLetterBox = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
