/* error-log.js — 🧯 오류 기록 파일(tw-error.log) · main.js 가 쓴다
   [왜] 오류가 진단 기록(tw-mouse-diag.log) 사이에 섞여 있으면 찾기 어렵고, 렌더러의 잡히지 않은 오류 · console.error 는
     아예 남지 않았다(개발자 도구는 설치본에서 막혀 있다). 오류만 한 파일에 모아 제보 때 그 파일 하나만 받는다.
   ・한 줄 모양: [시각] [앱 판] [종류] 출처 · 내용   (종류: ERROR · WARN · CODE(에러코드 알림) · CRASH(프로세스 종료))
   ・홈 폴더(사용자 이름)는 ~ 로 · 줄바꿈은 « ⏎ » 로 한 줄에 · 한 줄 MSG_MAX 자
   ・같은 오류가 몰아치면 REPEAT_WINDOW_MS 안에 REPEAT_MAX 번까지만 적고, 다음에 적을 때 «같은 오류 n번 더» 를 붙인다 · 전체는 1분에 MINUTE_MAX 줄
   ・사용자 이름 가리기는 home-mask.js 한 벌(update-diag.js 와 같은 규칙)
   ・최근 KEEP_MS(14일)만 남긴다 — 며칠 지나 제보해도 그때 줄이 있게. 켜고 처음 적을 때 · 하루마다 · MAX_BYTES 를 넘을 때 오래된 줄부터 지운다(prune).
     파일은 한 벌이다. 크기로 둘을 돌려 쓰던 판이 남긴 .1 은 처음 정리할 때 앞에 이어 붙이고 지운다.
   ⚠️ 쓰기 실패는 삼킨다(오류 기록 때문에 앱이 멈추면 안 된다).
   createErrorLog({ fs, path, dir, version, home, now }) → { write(kind, src, msg), file }
   검사: checks/sim-error-log.js */
'use strict';

const { maskHome } = require('./home-mask');

const FILE = 'tw-error.log';
const MAX_BYTES = 2 * 1024 * 1024;
const TRIM_BYTES = 1.5 * 1024 * 1024;   // 상한에 닿으면 여기까지 줄인다 — 상한에 딱 맞추면 다음 줄마다 파일을 통째로 다시 쓴다
const DAY_MS = 24 * 60 * 60 * 1000;
const KEEP_MS = 14 * DAY_MS;
const PRUNE_RETRY_MS = 10 * 60 * 1000;   // 정리에 실패하면(파일이 잠김 등) 적을 때마다 되풀이하지 않는다
const MSG_MAX = 600;
const REPEAT_MAX = 3;
const REPEAT_WINDOW_MS = 10 * 60 * 1000;
const KINDS = ['ERROR', 'WARN', 'CODE', 'CRASH'];
const MINUTE_MAX = 120;   // 1분에 적는 줄 상한 — 숫자가 섞여 매번 글이 다른 경고가 몰아쳐도 동기 쓰기가 쌓이지 않게

function createErrorLog(o){
  const fs = o.fs, path = o.path;
  const now = o.now || (() => Date.now());
  const home = typeof o.home === 'string' ? o.home : '';
  const file = () => path.join(typeof o.dir === 'function' ? o.dir() : o.dir, FILE);
  const seen = new Map();   // 같은 오류 열쇠 → { from, n, skipped }
  let minFrom = 0, minN = 0, minSkipped = 0;   // 1분 상한

  const clean = (v, max) => {
    let s = (v && typeof v === 'object' && typeof v.message === 'string') ? (v.stack || v.message) : String(v == null ? '' : v);
    s = maskHome(s, home);
    return s.replace(/\r?\n\s*/g, ' ⏎ ').replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').trim().slice(0, max);
  };
  let nextDay = 0, retryAt = 0;   // 다음 날짜 정리 · 실패했을 때 다시 해 볼 시각

  /* 남길 줄 — 시각이 KEEP_MS 안이고, 뒤(최근)에서부터 세어 max 바이트까지. 시각을 못 읽는 줄은 앞줄을 따른다 */
  function keepLines(text, t, max){
    const lines = text.split('\n').filter(Boolean);
    let from = lines.length, size = 0;
    for(let i = lines.length - 1; i >= 0; i--){
      size += Buffer.byteLength(lines[i]) + 1;
      if(size > max) break;
      from = i;
    }
    let ok = false;
    return lines.slice(from).filter((l) => {
      const m = /^\[(\d{4}-[^\]]+)\]/.exec(l), at = m ? Date.parse(m[1]) : NaN;
      if(!Number.isNaN(at)) ok = t - at <= KEEP_MS;
      return ok;
    });
  }
  /* 임시 파일에 쓴 뒤 이름을 바꾼다 — 쓰다가 꺼져도 원래 기록이 남는다 */
  function prune(f, t){
    const old = f + '.1', tmp = f + '.tmp';
    const cur = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
    const hasOld = fs.existsSync(old);
    const before = hasOld ? fs.readFileSync(old, 'utf8') : '';
    const last = before.trimEnd().split('\n').pop();   // 합친 뒤 .1 지우기만 실패했으면 이 줄이 이미 있다 — 두 번 붙이지 않는다
    const all = (last && !cur.includes(last) ? before + '\n' : '') + cur;
    const lines = keepLines(all, t, Buffer.byteLength(all) > MAX_BYTES ? TRIM_BYTES : MAX_BYTES);
    const next = lines.length ? lines.join('\n') + '\n' : '';
    if(next !== cur){ fs.writeFileSync(tmp, next, 'utf8'); fs.renameSync(tmp, f); }
    if(hasOld) fs.unlinkSync(old);
  }
  function pruneIfDue(f, t){
    if(t < retryAt) return;
    try{
      if(t < nextDay && !(fs.existsSync(f) && fs.statSync(f).size > MAX_BYTES)) return;
      prune(f, t);
      nextDay = t + DAY_MS;
    }catch(_){ retryAt = t + PRUNE_RETRY_MS; }
  }
  /* 적었으면 true · 몰아쳐서 건너뛰었으면 false */
  function write(kind, src, msg){
    const k = KINDS.includes(kind) ? kind : 'ERROR';
    const where = clean(src, 60) || '?';
    const body = clean(msg, MSG_MAX);
    const key = k + '|' + where + '|' + body.slice(0, 120);
    const t = now();
    let r = seen.get(key);
    if(!r || t - r.from > REPEAT_WINDOW_MS){ r = { from: t, n: 0, skipped: r ? r.skipped : 0 }; seen.set(key, r); }
    if(r.n >= REPEAT_MAX){ r.skipped++; return false; }
    if(t - minFrom > 60000){ minFrom = t; minN = 0; }
    if(minN >= MINUTE_MAX){ minSkipped++; return false; }
    minN++; r.n++;
    const more = (r.skipped ? ' (같은 오류 ' + r.skipped + '번 더 — 적지 않음)' : '') + (minSkipped ? ' (1분 상한으로 ' + minSkipped + '줄 건너뜀)' : '');
    r.skipped = 0; minSkipped = 0;
    if(seen.size > 500) seen.clear();   // 열쇠가 끝없이 쌓이지 않게
    try{
      const f = file();
      pruneIfDue(f, t);
      fs.appendFileSync(f, '[' + new Date(t).toISOString() + '] [앱 ' + (o.version || '?') + '] [' + k + '] ' + where + ' · ' + body + more + '\n', 'utf8');
      return true;
    }catch(_){ return false; }
  }
  return { write, file };
}

module.exports = { createErrorLog, FILE, MAX_BYTES, TRIM_BYTES, KEEP_MS, PRUNE_RETRY_MS, MSG_MAX, REPEAT_MAX, REPEAT_WINDOW_MS, MINUTE_MAX, KINDS };
