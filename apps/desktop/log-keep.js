/* log-keep.js — 🩺 버그 제보를 올린 순간의 기록을 이 PC 에 보관하고, 보낼 모양으로 싼다 · main.js 가 쓴다
   [왜] 진단 기록(tw-mouse-diag.log)은 반나절이면 새 내용으로 바뀐다. 운영자가 며칠 뒤 요청하면 문제가 났던 때의 줄이 없어서,
     제보자가 동의했으면 올린 순간의 것을 따로 둔다. 요청 전에는 서버로 아무것도 보내지 않는다(보내는 일은 화면 쪽 support/bug-logs.js).
   ・자리: userData/bug-logs/<내 코드>/<보관한 때 ms>_<글 번호>/<kind>.log.gz — 계정마다 따로(같은 PC 의 다른 계정 글로 보내지 않게)
   ・보관: 최근 KEEP_MAX 건 · KEEP_MS(30일)까지. 지난 것은 list(다른 계정 것까지) · keep 때 지운다
   ・사용자 이름은 보관하기 전에 가린다(home-mask.js). 진단 기록은 막 돌려 쓴 뒤일 수 있어 .1 을 앞에 붙여 최근 RAW_MAX 까지
   ・pack 은 압축한 크기가 서버 상한(maxBytes)에 들 때까지 오래된 줄부터 자르고, 남은 줄의 처음 · 마지막 시각을 같이 준다
   createLogKeep({ fs(promises), zlib, path, dir, home, now }) → { keep(owner, number), list(owner), pack(owner, number, maxBytes), drop(owner, number), packText(text, maxBytes) }
     list → [{ number, at }] · pack → [{ kind, bytes, coversFrom, coversTo }](없는 종류는 빠진다) · packText → { bytes, coversFrom, coversTo } | null(시각이 있는 줄이 없음)
   실패는 던진다 — 부르는 쪽이 알린다. 검사: checks/sim-log-keep.js */
'use strict';

const { maskHome } = require('./home-mask');

const ROOT = 'bug-logs';
const KINDS = Object.freeze({ diag: ['tw-mouse-diag.log.1', 'tw-mouse-diag.log'], error: ['tw-error.log'] });   // 오래된 파일 먼저
const RAW_MAX = 2 * 1024 * 1024;
const KEEP_MAX = 5;
const KEEP_MS = 30 * 24 * 60 * 60 * 1000;
const FIT_TRIES = 12;
const OWNER_RE = /^[A-Za-z0-9_-]{1,64}$/;      // 폴더 이름이 된다 — 경로 글자(. / \)를 받지 않는다
const NUMBER_RE = /^[A-Za-z0-9-]{1,32}$/;
const DIR_RE = /^(\d{10,16})_([A-Za-z0-9-]{1,32})$/;
const TIME_RE = /^\[(\d{4}-\d{2}-\d{2}T[^\]]+)\]/;

/* 뒤(최근)에서부터 max 바이트까지의 온전한 줄 */
function tailLines(text, max){
  const lines = text.split('\n').filter((l) => l.trim());
  let from = lines.length, size = 0;
  for(let i = lines.length - 1; i >= 0; i--){
    size += Buffer.byteLength(lines[i]) + 1;
    if(size > max) break;
    from = i;
  }
  return from < lines.length ? lines.slice(from).join('\n') + '\n' : '';
}
/* 줄 시각의 처음 · 끝. PC 시계를 되돌렸으면 앞뒤가 섞일 수 있어 작은 것 · 큰 것으로 보고, 지금보다 뒤면 지금으로 */
function coversOf(text, now){
  let from = Infinity, to = -Infinity;
  for(const l of text.split('\n')){
    const m = TIME_RE.exec(l), at = m ? Date.parse(m[1]) : NaN;
    if(Number.isNaN(at)) continue;
    if(at < from) from = at;
    if(at > to) to = at;
  }
  if(to < from) return null;
  return { coversFrom: new Date(Math.min(from, now)).toISOString(), coversTo: new Date(Math.min(to, now)).toISOString() };
}

function createLogKeep(o){
  const fs = o.fs, path = o.path, zlib = o.zlib;
  const now = o.now || (() => Date.now());
  const gz = (text) => new Promise((ok, no) => zlib.gzip(Buffer.from(text, 'utf8'), (e, b) => (e ? no(e) : ok(b))));
  const ungz = (buf) => new Promise((ok, no) => zlib.gunzip(buf, (e, b) => (e ? no(e) : ok(b.toString('utf8')))));
  const readOr = async (f, none) => { try{ return await fs.readFile(f); }catch(e){ if(e && e.code === 'ENOENT') return none; throw e; } };

  function ownerDir(owner){
    if(!OWNER_RE.test(String(owner))) throw new Error('보관할 계정 코드가 맞지 않아요');
    return path.join(o.dir(), ROOT, owner);
  }
  function checkNumber(number){
    if(!NUMBER_RE.test(String(number))) throw new Error('글 번호가 맞지 않아요');
  }
  /* 보관한 것 — 최근 것부터. 상한 · 기간을 넘은 것과 쓰다 만 폴더는 지운다 */
  async function entries(owner){
    const base = ownerDir(owner);
    let names;
    try{ names = await fs.readdir(base); }catch(e){ if(e && e.code === 'ENOENT') return []; throw e; }
    const all = names.map((n) => { const m = DIR_RE.exec(n); return { dir: path.join(base, n), at: m ? Number(m[1]) : 0, number: m ? m[2] : null }; })
      .sort((a, b) => b.at - a.at);
    const live = all.filter((x) => x.number && now() - x.at <= KEEP_MS).slice(0, KEEP_MAX);
    for(const x of all) if(!live.includes(x)) await fs.rm(x.dir, { recursive: true, force: true });
    return live;
  }
  async function fit(text, maxBytes){
    let t = tailLines(text, RAW_MAX);
    for(let i = 0; t && i < FIT_TRIES; i++){
      const bytes = await gz(t);
      if(bytes.length <= maxBytes){
        const c = coversOf(t, now());
        return c ? Object.assign({ bytes }, c) : null;
      }
      t = tailLines(t, Math.floor(Buffer.byteLength(t) * maxBytes / bytes.length * 0.9));
    }
    return null;
  }

  async function keep(owner, number){
    checkNumber(number);
    const base = ownerDir(owner), at = now();
    const tmp = path.join(base, 'tmp_' + at), done = path.join(base, at + '_' + number);
    await fs.mkdir(tmp, { recursive: true });
    let n = 0;
    for(const kind of Object.keys(KINDS)){
      let text = '';
      for(const f of KINDS[kind]){ const b = await readOr(path.join(o.dir(), f), null); if(b) text += b.toString('utf8') + '\n'; }
      const t = maskHome(tailLines(text, RAW_MAX), o.home);
      if(!t) continue;
      await fs.writeFile(path.join(tmp, kind + '.log.gz'), await gz(t));
      n++;
    }
    if(!n){ await fs.rm(tmp, { recursive: true, force: true }); return false; }
    await fs.rename(tmp, done);   // 다 쓴 뒤에 이름을 바꾼다 — 쓰다 꺼진 폴더(tmp_)는 entries 가 지운다
    await entries(owner);
    return true;
  }
  /* 이 PC 의 다른 계정 것도 같이 청소한다 — 다시 로그인하지 않는 계정의 보관본이 30일을 넘겨 남지 않게 */
  async function list(owner){
    const mine = (await entries(owner)).map((x) => ({ number: x.number, at: x.at }));
    let owners;
    try{ owners = await fs.readdir(path.join(o.dir(), ROOT)); }catch(e){ if(e && e.code === 'ENOENT') return mine; throw e; }
    for(const x of owners) if(x !== owner && OWNER_RE.test(x)) await entries(x);
    return mine;
  }
  async function pack(owner, number, maxBytes){
    checkNumber(number);
    const e = (await entries(owner)).find((x) => x.number === number);
    if(!e) return [];
    const out = [];
    for(const kind of Object.keys(KINDS)){
      const b = await readOr(path.join(e.dir, kind + '.log.gz'), null);
      const p = b ? await fit(await ungz(b), maxBytes) : null;
      if(p) out.push(Object.assign({ kind }, p));
    }
    return out;
  }
  async function drop(owner, number){
    checkNumber(number);
    for(const x of await entries(owner)) if(x.number === number) await fs.rm(x.dir, { recursive: true, force: true });
  }
  /* 글쓴이가 직접 고른 파일 — 앱이 적은 그대로라 여기서 사용자 이름을 가린다 */
  const packText = (text, maxBytes) => fit(maskHome(tailLines(String(text), RAW_MAX), o.home), maxBytes);

  return { keep, list, pack, drop, packText };
}

module.exports = { createLogKeep, tailLines, coversOf, ROOT, KINDS, RAW_MAX, KEEP_MAX, KEEP_MS };
