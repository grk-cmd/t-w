/* ═══ 🧬 sim-slot-codec.js — 캐릭터 한 칸 ↔ 서버 def 바꾸기(character/slot-codec.js) ═══════════════
   서버 def 에는 그림 · GLB 의 원문(data: · base64)이 실리지 않는다 — Storage 주소만. 이 파일은 바꾸는 함수를 가짜 올리기 · 가짜 fetch 위에서 실제로 돌린다.
   ・1절: 서버로 — 얼굴 · 감은눈 · 동물 그림 여섯이 주소로 · 섬네일(올려도 못 올려도 push 를 접지 않음) · 커미션 / 책상 / 아이템 GLB 가 주소로 ·
          파츠 그림 · 귀 그림의 dataURL 은 뺌 · 하나라도 못 올리면 null(칸을 얼굴 없이 올리지 않는다) · 이미 주소인 값은 그대로 · 원본 객체를 안 바꿈
   ・2절: 올리기 이름 — 내용 해시(다른 그림은 다른 이름 · 같은 그림은 한 번만 올림) · 캐시 합치기 · 상한
   ・3절: 서버에서 — 주소 → dataURL · 얼굴 / 감은눈 없으면 던짐 · GLB 되받기 · 섬네일 비움 · 받기 줄(동시에 4개 · 먼저 부른 칸 먼저) · 멈춤만 끊는 시간 상한 · 하나라도 못 받으면 던짐 · 올리고 되받은 값이 원래 저장 모양과 같다(되받아 저장해도 안 올라가는 핑퐁 없음)
   ・5절: 내 경로만 보낸다(B-1124-3) — 순수 판단(userFileOf · refOf · foreignRefs: 내 경로 · 내 storageFolder · 폴더 모름 · 남의 경로 · 옛 내 코드 · 다른 버킷 · 받기 주소 아님 · dataURL · 빈 값 · 다른 호스트 · 길이 상한) ·
          남의 귀 그림 · 파츠 그림 · 얼굴 · 섬네일 · GLB → 받아서 내 경로로 다시 올려 주소를 바꾼 사본 · 같은 원본은 캐시(받기 · 올리기 0) · 모두 내 경로면 요청 0 ·
          받기 · 올리기 실패 · 받을 수 없는 주소 · 버킷 모름 → PIC_REHOST 로 던짐(빼고 보내지 않음) · 진단 기록에 칸 이름 · 개수(주소 · 코드 없음)
   ・4절: mutation test(5절 포함)
   [실행] 저장소 루트에서 node checks/run.js sim-slot-codec */
'use strict';
const path = require('path');
const fs = require('fs');
const vm = require('vm');
let pass = 0, fail = 0, done = false;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const find = (n) => [__dirname, process.cwd()].flatMap(d => [n, 'parts/character/' + n, 'parts/shared/' + n, 'app/parts/character/' + n, 'app/parts/shared/' + n, 'apps/desktop/app/parts/character/' + n, 'apps/desktop/app/parts/shared/' + n].map(p => path.join(d, p))).find(p => fs.existsSync(p));
const F1 = find('slot-codec.js'), F2 = find('upload-cache.js');
if(!F1 || !F2){ say('  ? 원본 못 찾음 — slot-codec.js · upload-cache.js'); process.exit(2); }
const SRC = fs.readFileSync(F1, 'utf8'), CACHE = fs.readFileSync(F2, 'utf8');
const hash = (s) => 'h2' + String(s).length + String(s).slice(-4);   // 내용이 다르면 다른 값(검사용)

function mkWorld(src, opt){
  const o = opt || {};
  const w = { ls: new Map(), uploads: [], faceUp: [], fetched: [], fetchOpts: [], notes: [], failKey: o.failKey || null, glbOwner: 'uA', inflight: 0, maxIn: 0 };
  /* realUrls — 올린 주소를 진짜 Storage 다운로드 주소 모양으로(5절 — 내 경로 판단이 읽는다). 아니면 옛 가짜 주소(https://st/…) */
  const upUrl = (uid, file) => o.realUrls ? SU(uid, file) : 'https://st/users/' + uid + '/' + file;
  const store = new Map();
  const ctx = { window: {}, URL, AbortSignal, AbortController, setTimeout, clearTimeout, console: { warn(){}, log(){} }, JSON, Object, Array, Promise, Error, Number, String, Math, Date, Uint8Array, atob: (s) => Buffer.from(s, 'base64').toString('binary'), btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    localStorage: { getItem: (k) => w.ls.has(k) ? w.ls.get(k) : null, setItem: (k, v) => w.ls.set(k, String(v)), removeItem: (k) => w.ls.delete(k) },
    fetch: async (u, fo) => { w.fetched.push(u); w.fetchOpts.push(fo);
      if(o.delay){ w.inflight++; w.maxIn = Math.max(w.maxIn, w.inflight); await new Promise(r => setTimeout(r, o.delay)); w.inflight--; }
      if(String(u).includes('BAD')) return { ok: false, status: 404 };
      if(o.stream && (!o.stream.only || o.stream.only.test(String(u)))){   /* 느린 망 흉내 — 조각 o.stream.n 개를 o.stream.ms 마다 하나씩(signal 이 끊으면 던진다) · only 를 주면 그 주소만 */
        let k = 0; const sig = fo && fo.signal;
        return { ok: true, headers: { get: () => 'image/png' }, body: { getReader: () => ({ read: () => new Promise((res, rej) => {
          if(sig && sig.aborted) return rej(new Error('aborted'));
          const tm = setTimeout(() => { if(sig && sig.aborted) return rej(new Error('aborted')); k++; res(k > o.stream.n ? { done: true } : { done: false, value: new Uint8Array([65 + k]) }); }, o.stream.ms);
          if(sig) sig.addEventListener('abort', () => { clearTimeout(tm); rej(new Error('aborted')); });
        }) }) } };
      }
      const bytes = Buffer.from('payload:' + u); return { ok: true, headers: { get: () => (/\.glb/.test(u) ? 'model/gltf-binary' : 'image/webp') }, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }; } };
  vm.createContext(ctx);
  vm.runInContext(CACHE, ctx);
  const cacheMod = ctx.window.TwUploadCache.createUploadCache();
  vm.runInContext(src, ctx);
  w.codec = ctx.window.TwSlotCodec.createSlotCodec({
    glbUploadCache: cacheMod, _quickHash: hash,
    /* 얼굴 올리기 — 내용 해시 이름. 같은 이름은 캐시(st)에서 */
    _storageFaceUrlOne: async (uid, st, key, dataUrl) => { if(typeof dataUrl !== 'string' || !dataUrl) return null; const ck = key + ':' + hash(dataUrl); if(st[ck]) return st[ck]; w.faceUp.push(key + '_' + hash(dataUrl)); if(w.failKey === key) return null; st[ck] = upUrl(o.folder || uid, 'roomface_' + key + '_' + hash(dataUrl) + '.png'); return st[ck]; },
    slotToObj: (x) => Object.assign({}, x, { _norm: 1 }),
    /* 올리는 폴더는 firebase-init 이 정한다 — o.folder 를 주면 그 폴더(서버가 준 storageFolder), 안 주면 GLB 는 w.glbOwner(처음 uA) · 얼굴은 그 칸의 코드(검사용 단순화 · 진짜 앱은 폴더를 모르면 안 올린다) */
    uploadGlb: async (key, b64) => { w.uploads.push(key); if(w.failKey === 'glb') return { ok: false }; return { ok: true, url: upUrl(o.folder || w.glbOwner, 'slotglb_' + key + '.glb') }; },
    storageBucket: () => (o.bucket === undefined ? 'bk' : o.bucket),
    storageFolder: () => (o.folder === undefined ? null : o.folder),
    diagNote: (line) => w.notes.push(line),
  });
  w.api = ctx.window.TwSlotCodec;
  w.ctx = ctx;
  return w;
}
const D = (t) => 'data:image/png;base64,' + t;
/* Storage 다운로드 주소 — users/{code}/{file} · 버킷 · alt=media */
function SU(code, file, bucket, media){ return 'https://firebasestorage.googleapis.com/v0/b/' + (bucket || 'bk') + '/o/' + encodeURIComponent('users/' + code + '/' + file) + (media === false ? '?token=t' : '?alt=media&token=t'); }
const OBJ = () => ({ skin: 1, top: '#aaa', bot: '#bbb', face: D('FACE'), blink: D('BLINK'), thumb: D('THUMB'), animal: true, animalBody: D('BODY'), animalEarPaintL: D('EARL'), animalEarBlinkR: D('EARBR'),
  commGlb: 'COMMGLB', deskGlb: 'DESKGLB', customItems: { c1: { glb: 'ITEMGLB', name: 'x' }, c2: { name: 'noglb' } },
  equippedParts: { hat: [{ id: 'h1', xf: { pic: D('PIC'), s: 1 } }] }, earPicL: D('EARPIC'), earPicR: 'https://already/ear.png', deskItems: { a: 1 } });

async function behave(src){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  let w = mkWorld(src);
  const o = OBJ(); const before = JSON.stringify(o);
  const so = await w.codec._slotToServerObj('uA', o, {}, {});
  const noData = !/data:|base64/.test(JSON.stringify(so).replace(/"commGlb"|"deskGlb"/g, ''));
  t(so && typeof so.faceUrl === 'string' && typeof so.blinkUrl === 'string' && !('face' in so) && !('blink' in so) && so.faceUrl.includes('/users/uA/') && so.blinkUrl.includes('/users/uA/'), '얼굴 · 감은눈이 주소(faceUrl · blinkUrl)로 바뀐다 — 내 경로(users/{내 코드}/)');
  t(so.animalBodyUrl && so.animalEarPaintLUrl && so.animalEarBlinkRUrl && !('animalBody' in so) && !('animalEarPaintL' in so), '  동물 그림도 주소로');
  t(so.thumbUrl && !('thumb' in so), '  섬네일은 주소(thumbUrl)로 올리고 원문은 뺀다');
  t(so.commGlbUrl && so.deskGlbUrl && !('commGlb' in so) && !('deskGlb' in so) && so.customItems.c1.glbUrl && !('glb' in so.customItems.c1) && so.customItems.c2.name === 'noglb', '커미션 · 책상 · 아이템 GLB 가 주소로(GLB 없는 아이템은 그대로)');
  t(so.equippedParts.hat[0].xf.pic === undefined && so.equippedParts.hat[0].xf.s === 1 && o.equippedParts.hat[0].xf.pic === D('PIC'), '파츠 그림(xf.pic)의 dataURL 은 뺀다 — 원본 객체는 그대로(화면엔 그대로 있고 다음 저장에서 올라간다)');
  t(so.earPicL === undefined && so.earPicR === 'https://already/ear.png', '귀 그림 dataURL 은 빼고 이미 주소인 것은 둔다');
  t(JSON.stringify(o) === before && noData, '입력 객체를 바꾸지 않는다 · 결과에 data: 원문이 없다 (서버가 data: 를 거부한다)');
  /* 이미 주소인 얼굴 */
  const o2 = Object.assign(OBJ(), { face: 'https://already/face.png' });
  const so2 = await w.codec._slotToServerObj('uA', o2, {}, {});
  t(so2.faceUrl === 'https://already/face.png', '이미 주소인 얼굴은 다시 올리지 않고 그대로 faceUrl 로');
  /* 섬네일 — 못 올려도 접지 않음 */
  w = mkWorld(src, { failKey: 'thumb' });
  const so3 = await w.codec._slotToServerObj('uA', Object.assign(OBJ(), { thumbUrl: 'https://old/thumb.png' }), {}, {});
  t(so3 && so3.thumbUrl === 'https://old/thumb.png', '섬네일을 못 올리면 받아 둔 주소를 쓰고 push 를 접지 않는다(없어도 캐릭터는 멀쩡)');
  const so3b = await w.codec._slotToServerObj('uA', OBJ(), {}, {});
  t(so3b && !('thumbUrl' in so3b), '  받아 둔 주소도 없으면 섬네일 없이');
  /* 하나라도 못 올리면 null */
  for(const key of ['face', 'blink', 'aBody', 'aEarL', 'aEarRB', 'glb']){
    w = mkWorld(src, { failKey: key });
    const bad = await w.codec._slotToServerObj('uA', OBJ(), {}, {});
    t(bad === null, '★ ' + key + ' 를 못 올리면 null — 얼굴 없는 캐릭터를 올려 다른 기기에서 «피부색만 보임» 을 만들지 않는다');
  }
  t((await w.codec._slotToServerObj('uA', null, {}, {})) === null, 'null 칸은 null');
  /* 올리기 이름 */
  w = mkWorld(src);
  const st = {}, gst = {};
  await w.codec._slotToServerObj('uA', OBJ(), st, gst);
  const n1 = w.faceUp.length, g1 = w.uploads.length;
  await w.codec._slotToServerObj('uA', OBJ(), st, gst);
  t(w.faceUp.length === n1 && w.uploads.length === g1, '★ 같은 그림 · 같은 GLB 는 캐시에서 — 두 번째는 올리기 0');
  const oDiff = Object.assign(OBJ(), { face: D('FACE2') });
  await w.codec._slotToServerObj('uA', oDiff, st, gst);
  t(w.faceUp.length === n1 + 1 && w.faceUp[w.faceUp.length - 1] !== w.faceUp[0], '  한 글자만 다른 그림은 다른 이름으로 올린다(다른 그림을 덮어쓰지 않는다)');
  await w.codec._slotToServerObj('uA', Object.assign(OBJ(), { deskGlb: 'DESKGLB2' }), st, gst);
  t(w.uploads.filter(k => /^desk_/.test(k)).length === 2 && new Set(w.uploads).size === w.uploads.length, '  GLB 도 내용 해시 이름 — 다른 GLB 는 다른 이름');
  w.codec._slotGlbCacheSave(gst);
  t(Object.keys(JSON.parse(w.ls.get('tw.slotGlbUrls') || '{}')).length === Object.keys(gst).length && w.codec._slotGlbCacheLoad()['desk:' + hash('DESKGLB')], '올리기 캐시 — 저장 · 다시 읽기(이 PC 의 중복 막기용 · 지워져도 다시 올릴 뿐)');
  w.ls.set('tw.slotGlbUrls', '{깨짐');
  t(JSON.stringify(w.codec._slotGlbCacheLoad()) === '{}', '  깨진 캐시는 빈 값으로(던지지 않는다)');
  /* 서버에서 */
  w = mkWorld(src);
  const server = await w.codec._slotToServerObj('uA', OBJ(), {}, {});
  const back = await w.codec._slotFromServerObj(server);
  t(w.fetchOpts.length > 0 && w.fetchOpts.every(fo => fo && fo.signal), '  내려받기마다 시간 상한(signal)을 건다 — 옷장 서버 일은 한 줄이라 끝나지 않는 내려받기가 줄을 묶지 않게');
  t(/^data:image\//.test(back.face) && /^data:image\//.test(back.blink) && !('faceUrl' in back) && back.animalBody.startsWith('data:image/') && back.thumb === null && back._norm === 1, '서버 def → 화면 모양: 주소가 dataURL 로, 섬네일은 비움, 저장 모양(slotToObj)을 한 번 지난다');
  t(typeof back.commGlb === 'string' && !('commGlbUrl' in back) && typeof back.deskGlb === 'string' && typeof back.customItems.c1.glb === 'string' && !('glbUrl' in back.customItems.c1), '  GLB 주소는 base64 로 되받는다');
  t(w.fetched.every(u => /^https:\/\/st\/users\/uA\//.test(u) || /already/.test(u)), '  받는 곳은 서버 def 에 적힌 주소뿐');
  let threw = null; try{ await w.codec._slotFromServerObj({ skin: 1, blinkUrl: 'https://st/b.png' }); }catch(e){ threw = e; }
  t(threw, '★ 얼굴이 없으면 던진다 — 호출부가 이번 적용을 접는다(빈 얼굴 캐릭터를 앉히지 않는다)');
  threw = null; try{ await w.codec._slotFromServerObj({ faceUrl: 'https://BAD/f.png', blinkUrl: 'https://st/b.png' }); }catch(e){ threw = e; }
  t(threw, '  그림 받기가 실패해도 던진다(빈 그림으로 굳지 않게)');
  t((await w.codec._slotFromServerObj(null)) === null, '  null 칸은 null');
  /* 한 칸의 그림 · GLB 는 한꺼번에 받는다 — 하나씩 기다리면 켤 때 그림 수 × 왕복 시간이 걸린다 */
  w = mkWorld(src, { delay: 5 });
  const server2 = await mkWorld(src).codec._slotToServerObj('uA', OBJ(), {}, {});
  await w.codec._slotFromServerObj(server2);
  t(w.fetched.length >= 8 && w.maxIn === 4, '★ 한 칸의 그림 · GLB 를 하나씩 기다리지 않는다 — 받기 줄 4개가 꽉 차게(동시에 ' + w.maxIn + ' / ' + w.fetched.length + ')');
  /* 여러 칸을 같이 불러도 동시에 4개까지 · 먼저 부른 칸의 받기가 먼저 시작한다(느린 망에서 모두가 같이 시간 상한에 걸리지 않게) */
  w = mkWorld(src, { delay: 5 });
  const sA = await mkWorld(src).codec._slotToServerObj('uA', OBJ(), {}, {});
  const sB = await mkWorld(src, { folder: 'uB' }).codec._slotToServerObj('uB', OBJ(), {}, {});
  await Promise.all([w.codec._slotFromServerObj(sA), w.codec._slotFromServerObj(sB)]);
  const firstB = w.fetched.findIndex((u) => u.includes('/uB/')), lastA = w.fetched.map((u) => u.includes('/uA/')).lastIndexOf(true);
  t(w.fetched.length >= 16 && w.maxIn <= 4 && firstB > lastA, '★ 두 칸을 같이 불러도 동시에 4개 이하(' + w.maxIn + ') · 먼저 부른 칸(uA)의 받기가 다 시작된 뒤에 다음 칸(uB)');
  w = mkWorld(src, { delay: 5 });
  threw = null; try{ await w.codec._slotFromServerObj(Object.assign({}, server2, { deskGlbUrl: 'https://BAD/d.glb' })); }catch(e){ threw = e; }
  t(threw, '  한꺼번에 받아도 하나라도 못 받으면 그 칸 전체가 던진다(반쯤 받은 칸을 앉히지 않는다)');
  /* 느리게라도 바이트가 오면 끊지 않는다 — 시간 상한은 «멈춤» 을 잰다(전체 시간이 상한보다 길어도 받는다). 상한을 60ms 로 줄여 돌린다 */
  { const fast = src.replace('const FETCH_TIMEOUT_MS = 20000;', 'const FETCH_TIMEOUT_MS = 60;');
    let ok1 = null; try{ ok1 = await mkWorld(fast, { stream: { n: 6, ms: 30 } }).codec._slotFromServerObj({ faceUrl: 'https://st/f.png', blinkUrl: 'https://st/b.png' }); }catch(_){ ok1 = null; }
    t(fast !== src && ok1 && /^data:image\/png;base64,/.test(ok1.face), '★ 조각이 상한(60ms)보다 짧은 사이로 오면 다 받는 데 180ms 가 걸려도 끊지 않는다');
    let threw2 = null; try{ await mkWorld(fast, { stream: { n: 3, ms: 120 } }).codec._slotFromServerObj({ faceUrl: 'https://st/f.png', blinkUrl: 'https://st/b.png' }); }catch(e){ threw2 = e; }
    t(threw2, '  조각 사이가 상한보다 길면(멈춤) 끊고 그 칸은 던진다'); }
  /* 받기 줄이 새지 않는다 — 실패 · 멈춤으로 끝난 받기도 자리를 돌려줘서, 같은 세상의 다음 칸이 끝까지 받는다 */
  { const leakIn = async (s2) => {
      const fast = s2.replace('const FETCH_TIMEOUT_MS = 20000;', 'const FETCH_TIMEOUT_MS = 40;');
      const keep = setTimeout(() => {}, 5000);   // AbortSignal.timeout 타이머는 Node 에서 프로세스를 붙잡지 않는다
      const W = mkWorld(fast, { delay: 1 });
      const bad = { faceUrl: 'https://BAD/1', blinkUrl: 'https://BAD/2', animalBodyUrl: 'https://BAD/3', animalEarPaintLUrl: 'https://BAD/4', animalBlinkUrl: 'https://BAD/5' };
      try{ await W.codec._slotFromServerObj(bad); }catch(_){}
      const S = mkWorld(fast, { stream: { n: 2, ms: 200, only: /\/st\/s[1-5]\.png$/ } });   // 첫 묶음(s1~s5)만 조각 사이가 상한보다 길다 — 멈춤으로 끊긴다 · 그 뒤 칸은 보통 받기
      const stall = Object.assign({}, bad, { faceUrl: 'https://st/s1.png', blinkUrl: 'https://st/s2.png', animalBodyUrl: 'https://st/s3.png', animalEarPaintLUrl: 'https://st/s4.png', animalBlinkUrl: 'https://st/s5.png' });
      try{ await S.codec._slotFromServerObj(stall); }catch(_){}
      const good = await mkWorld(src).codec._slotToServerObj('uA', OBJ(), {}, {});
      const all = Promise.allSettled([W.codec._slotFromServerObj(good), S.codec._slotFromServerObj(Object.assign({}, good))]);
      const r = await Promise.race([all, new Promise((x) => setTimeout(() => x('stuck'), 1500))]);
      clearTimeout(keep);
      if(r === 'stuck') return 'stuck';
      const fine = (x) => x.status === 'fulfilled' && x.value && /^data:image\//.test(x.value.face);
      return (fine(r[0]) && fine(r[1])) ? 'ok' : ('W ' + r[0].status + ' · S ' + r[1].status);
    };
    /* 바뀐 글(mutation)에서는 준비 단계에서 멈출 수 있다 — 통째로 상한을 둔다 */
    const leak = (s2) => { let tm; return Promise.race([leakIn(s2), new Promise((x) => { tm = setTimeout(() => x('stuck'), 4000); })]).finally(() => clearTimeout(tm)); };
    const lr = await leak(src);
    t(lr === 'ok', '★ 받기 줄이 새지 않는다 — 404 다섯(W) · 멈춤 다섯(S)으로 끝난 뒤에도 같은 세상의 다음 칸이 둘 다 끝까지 받아 얼굴 dataURL 이 선다(' + lr + ')');
    const onlyOk = src.replace("      Promise.resolve().then(job).then(resolve, reject).finally(() => { poolActive--; const next = poolWait.shift(); if(next) next(); });", "      Promise.resolve().then(job).then((v) => { poolActive--; const next = poolWait.shift(); if(next) next(); resolve(v); }, reject);");
    t(onlyOk !== src && (await leak(onlyOk)) !== 'ok', '  mutation test — 성공할 때만 자리를 돌려주면 실패 뒤 다음 칸이 영영 기다린다(빨강)');
    const onlyFail = src.replace("      Promise.resolve().then(job).then(resolve, reject).finally(() => { poolActive--; const next = poolWait.shift(); if(next) next(); });", "      Promise.resolve().then(job).then(resolve, (e) => { poolActive--; const next = poolWait.shift(); if(next) next(); reject(e); });");
    t(onlyFail !== src && (await leak(onlyFail)) !== 'ok', '  mutation test — 실패할 때만 자리를 돌려주면 성공한 받기 넷 뒤 다음이 영영 기다린다(빨강)'); }
  t(w.codec.SLOT_JSON_MAX === 150000 && w.codec.SLOT_IMG_FIELDS.length === 8, '상한(150000자) · 그림 칸 여덟');
  await ownPaths(src, t);
  return r;
}

/* 5절 — 내 경로만 보낸다 */
async function ownPaths(src, t){
  const A = mkWorld(src).api;
  const me = { code: 'uA', bucket: 'bk' };
  /* 순수 판단 */
  const f = A.userFileOf(SU('uB', 'roomface_pic_h2x.png'));
  t(f && f.owner === 'uB' && f.name === 'roomface_pic_h2x.png' && f.bucket === 'bk' && f.media === true, '5. 다운로드 주소 → 버킷 · 주인 코드 · 파일 이름(%2F 를 풀어 읽는다)');
  t(A.userFileOf(SU('uB', 'x.png').replace('https:', 'http:')) === null && A.userFileOf(SU('uB', 'x.png').replace('firebasestorage.googleapis.com', 'evil.example')) === null
    && A.userFileOf(SU('uB', 'x.png').replace('googleapis.com/', 'googleapis.com:8443/')) === null, '  https · Storage 호스트 · 기본 포트가 아니면 판단 대상 아님(null)');
  t(A.userFileOf('https://firebasestorage.googleapis.com/v0/b/bk/o/assets%2Fabc.glb?alt=media') === null && A.userFileOf('https://firebasestorage.googleapis.com/v0/b/bk/o/users%2Fx%E0%A4%A?alt=media') === null
    && A.userFileOf(D('X')) === null && A.userFileOf('') === null && A.userFileOf(null) === null && A.userFileOf(SU('uB', 'x'.repeat(2000) + '.png')) === null, '  assets/ · 깨진 %인코딩 · dataURL · 빈 값 · null · 2000자 넘는 주소는 null');
  t(A.refOf(SU('uA', 'a.png'), me) === 'mine' && A.refOf(SU('uA', 'a.png', 'bk', false), me) === 'mine', '★ 내 코드 · 내 버킷 = mine(받기 주소 모양은 묻지 않는다)');
  t(A.refOf(SU('uB', 'a.png'), me) === 'foreign' && A.refOf(SU('uOld', 'a.png'), me) === 'foreign', '★ 다른 코드 · 옛 내 코드(코드가 바뀜) = foreign — 경로 속 코드를 «나» 로 보지 않는다');
  t(A.refOf(SU('uA', 'a.png', 'other-bk'), me) === 'blocked' && A.refOf(SU('uB', 'a.png', 'bk', false), me) === 'blocked', '  다른 버킷(내 코드여도) · 받기 주소(alt=media)가 아닌 남의 경로 = blocked(받지 않는다)');
  t(A.refOf('https://already/ear.png', me) === null && A.refOf(D('E'), me) === null && A.refOf(SU('uAA', 'a.png'), me) === 'foreign' && A.refOf(SU('u', 'a.png'), me) === 'foreign', '  다른 호스트 · dataURL 은 null · 코드는 한 글자까지 같아야 mine(uAA · u 는 남)');
  /* storageFolder(#1342) — 서버는 users/{내 코드}/ 와 users/{내 storageFolder}/ 를 다 내 것으로 받는다 */
  const meF = { code: 'uA', folder: 'fA', bucket: 'bk' };
  t(A.refOf(SU('fA', 'a.png'), meF) === 'mine' && A.refOf(SU('uA', 'a.png'), meF) === 'mine', '★ 내 storageFolder · 내 코드(옛 앱이 올린 그림) 둘 다 mine');
  t(A.refOf(SU('fB', 'a.png'), meF) === 'foreign' && A.refOf(SU('fA', 'a.png'), me) === 'foreign' && A.refOf(SU('fA', 'a.png'), { code: 'uA', folder: null, bucket: 'bk' }) === 'foreign',
    '★ 남의 폴더 · 폴더를 모를 때의 폴더 주소 = foreign(모르는 폴더를 내 것으로 짐작하지 않는다)');
  const def = { earPicL: SU('uB', 'roomface_pic_1.png'), earPicR: SU('uA', 'roomface_pic_2.png'), thumbUrl: SU('uB', 'roomface_thumb_3.png'), faceUrl: SU('uOld', 'roomface_face_4.png'),
    commGlbUrl: SU('uB', 'slotglb_comm_5.glb'), customItems: { c1: { glbUrl: SU('uB', 'slotglb_item_6.glb') } }, equippedParts: { hat: [{ id: 'h1', xf: { pic: SU('uB', 'roomface_pic_7.png'), s: 1 } }] },
    partXfMemory: { h1: { pic: SU('uB', 'roomface_pic_7.png') } }, other: 'https://already/x.png', n: 3 };
  const refs = A.foreignRefs(def, me);
  const by = (fd) => refs.find(r => r.field === fd) || {};
  t(refs.length === 7 && !by('earPicR').url && !by('other').url, '★ def 전체를 훑어 남의 경로 일곱 칸을 찾는다(내 경로 · 다른 호스트는 뺀다) (' + refs.length + ')');
  t(by('earPicL').key === 'pic' && by('thumbUrl').key === 'thumb' && by('faceUrl').key === 'face' && by('commGlbUrl').kind === 'glb' && by('commGlbUrl').key === 'comm'
    && by('customItems.c1.glbUrl').key === 'item' && by('equippedParts.hat.0.xf.pic').key === 'pic' && by('partXfMemory.h1.pic').kind === 'img', '  칸마다 다시 올릴 이름 머리 · 종류(그림 / GLB) — 처음 올리던 이름 규칙과 같게');
  t(A.foreignRefs(def, { code: '', bucket: 'bk' }) === null && A.foreignRefs(def, { code: 'uA', bucket: '' }) === null && A.foreignRefs(def, null) === null, '★ 내 코드 · 버킷을 모르면 null(모름 — 남 / 나로 짐작하지 않는다)');
  t(A.foreignRefs({}, me).length === 0 && A.foreignRefs(null, me).length === 0, '  빈 def · null 은 빈 목록');

  /* 저장 흐름 — 남의 귀 그림 → 다시 올려 내 경로 주소로 */
  let w = mkWorld(src, { realUrls: true });
  const foreign = SU('uB', 'roomface_pic_h2ear.png');
  const o = Object.assign(OBJ(), { earPicL: foreign, partXfMemory: { h1: { pic: foreign } } });
  const before = JSON.stringify(o);
  const st = {}, gst = {};
  const so = await w.codec._slotToServerObj('uA', o, st, gst);
  t(so && A.refOf(so.earPicL, me) === 'mine' && /roomface_pic_/.test(decodeURIComponent(so.earPicL)) && so.partXfMemory.h1.pic === so.earPicL, '★ 남의 귀 그림 → 받아서 내 경로(users/uA/roomface_pic_…)로 다시 올린 주소로 보낸다 · 같은 그림을 가리키던 칸은 같은 새 주소');
  t(w.fetched.filter(u => u === foreign).length === 1 && w.faceUp.filter(k => /^pic_/.test(k)).length === 1, '  같은 원본은 한 번만 받고 한 번만 올린다(두 칸이어도)');
  t(JSON.stringify(o) === before, '  화면 칸(입력 객체 · 안쪽 객체까지)은 바꾸지 않는다');
  t(w.notes.length === 1 && /1개 올림/.test(w.notes[0]) && /earPicL/.test(w.notes[0]) && /partXfMemory\.h1\.pic/.test(w.notes[0]) && !/https|uB|uA|%2F/.test(w.notes[0]), '★ 진단 기록 한 줄 — 칸 이름 · 개수만(주소 · 코드는 적지 않는다): ' + w.notes[0]);
  const nF = w.fetched.length, nU = w.faceUp.length;
  const so2 = await w.codec._slotToServerObj('uA', o, st, gst);
  t(w.fetched.length === nF && w.faceUp.length === nU && so2.earPicL === so.earPicL && w.notes.length === 1, '★ 다음 저장은 캐시(원본 주소 → 새 주소)에서 — 받기 · 올리기 0 · 진단 기록도 더 안 쌓임');
  /* 캐시 값이 지금 내 경로가 아니면(코드가 바뀐 계정) 쓰지 않는다 */
  w.glbOwner = 'uA2';
  const so3 = await w.codec._slotToServerObj('uA2', o, st, gst);
  t(A.refOf(so3.earPicL, { code: 'uA2', bucket: 'bk' }) === 'mine' && w.fetched.length > nF, '★ 캐시의 새 주소가 다른 코드(uA) 것이면 쓰지 않고 지금 코드(uA2)로 다시 올린다');
  /* storageFolder 를 알면 다시 올린 주소는 그 폴더 — 저장 때 그 폴더를 내 것으로 본다 */
  w = mkWorld(src, { realUrls: true, folder: 'fA' });
  const soF = await w.codec._slotToServerObj('uA', Object.assign(OBJ(), { earPicL: foreign, earPicR: SU('uA', 'roomface_pic_old.png') }), {}, {});
  t(soF && A.refOf(soF.earPicL, meF) === 'mine' && /users%2FfA%2Froomface_pic_/.test(soF.earPicL) && soF.earPicR === SU('uA', 'roomface_pic_old.png'),
    '★ 폴더가 있으면 남의 그림은 users/fA/ 로 다시 올리고 · 옛 내 코드 경로 그림은 그대로 보낸다');
  const soF2 = await w.codec._slotToServerObj('uA', Object.assign(OBJ(), { earPicL: SU('fA', 'roomface_pic_mine.png') }), {}, {});
  t(soF2 && soF2.earPicL === SU('fA', 'roomface_pic_mine.png') && !w.fetched.includes(SU('fA', 'roomface_pic_mine.png')), '★ 내 폴더 그림은 남의 것으로 보지 않는다 — 받지도 다시 올리지도 않는다');
  /* 모두 내 경로 */
  w = mkWorld(src, { realUrls: true });
  const mine = Object.assign(OBJ(), { earPicL: SU('uA', 'roomface_pic_m.png'), earPicR: SU('uA', 'roomface_pic_n.png') });
  const soM = await w.codec._slotToServerObj('uA', mine, {}, {});
  t(soM && soM.earPicL === mine.earPicL && soM.earPicR === mine.earPicR && w.fetched.length === 0 && w.notes.length === 0, '★ 모두 내 경로면 다시 올리지 않는다 — 받기 0 · 진단 기록 0');
  /* 얼굴 · 섬네일 · GLB 도 */
  w = mkWorld(src, { realUrls: true });
  const g = await w.codec._ownDefUrls('uA', { faceUrl: SU('uB', 'roomface_face_f.png'), thumbUrl: SU('uB', 'roomface_thumb_t.png'), commGlbUrl: SU('uB', 'slotglb_comm_c.glb'), customItems: { c1: { glbUrl: SU('uB', 'slotglb_item_ii.glb') } } }, {}, {});
  t(['faceUrl', 'thumbUrl', 'commGlbUrl'].every(k => A.refOf(g[k], me) === 'mine') && A.refOf(g.customItems.c1.glbUrl, me) === 'mine' && w.uploads.some(k => /^comm_/.test(k)) && w.uploads.some(k => /^item_/.test(k)) && w.faceUp.some(k => /^face_/.test(k)) && w.faceUp.some(k => /^thumb_/.test(k)),
    '  얼굴 · 섬네일 · 커미션 / 아이템 GLB 도 같은 머리 이름으로 내 경로에');
  /* 실패는 던진다 — 빼고 보내지 않는다 */
  const rej = async (W, d) => { try{ await W.codec._ownDefUrls('uA', d, {}, {}); return null; }catch(e){ return e; } };
  w = mkWorld(src, { realUrls: true });
  let e = await rej(w, { earPicL: SU('uB', 'BAD_pic.png'), earPicR: SU('uA', 'ok.png') });
  t(e && e.code === 'PIC_REHOST' && e.fields.join() === 'earPicL' && e.cause, '★ 받기 실패 → PIC_REHOST(걸린 칸 · 원인) — 남의 그림을 빼거나 비워 보내지 않는다');
  t(w.notes.length === 1 && /못 옮김/.test(w.notes[0]) && /earPicL/.test(w.notes[0]) && !/https|uB/.test(w.notes[0]), '  실패도 진단 기록에 칸 이름 · 개수만');
  w = mkWorld(src, { realUrls: true, failKey: 'pic' });
  e = await rej(w, { earPicL: SU('uB', 'p.png') });
  t(e && e.code === 'PIC_REHOST', '  올리기 실패 → PIC_REHOST');
  w = mkWorld(src, { realUrls: true });
  e = await rej(w, { earPicL: SU('uB', 'p.png', 'other-bk'), earPicR: SU('uC', 'q.png') });
  t(e && e.code === 'PIC_REHOST' && w.fetched.length === 0, '★ 받을 수 없는 주소(다른 버킷)가 하나라도 있으면 아무것도 받지 않고 던진다 — 이 앱 버킷 밖은 내려받지 않는다');
  w = mkWorld(src, { realUrls: false });
  e = await rej(w, { earPicL: SU('uB', 'p.png') });
  t(e && e.code === 'PIC_REHOST', '  올린 주소가 내 경로 모양이 아니면 던진다(올렸다고 믿지 않는다)');
  w = mkWorld(src, { realUrls: true, bucket: '' });
  e = await rej(w, { skin: 1 });
  t(e && e.code === 'PIC_REHOST' && w.fetched.length === 0, '  버킷을 모르면(모름) 가리지 못해 던진다 — 보내지 않는다');
  w = mkWorld(src, { realUrls: true });
  let thr = null; try{ await w.codec._slotToServerObj('uA', Object.assign(OBJ(), { earPicR: SU('uB', 'BAD.png') }), {}, {}); }catch(x){ thr = x; }
  t(thr && thr.code === 'PIC_REHOST', '★ _slotToServerObj 도 던진다 — 옷장(closet.js)이 E-CHAR-31 로 알린다');
}

(async () => {
  (await behave(SRC)).forEach(([ok, msg]) => chk(ok, msg));
  say('── 4. mutation test');
  const bb = [
    ['하나라도 못 올려도 계속 보냄', "if(!url) return null;\n    out[field + 'Url'] = url;", "out[field + 'Url'] = url;"],
    ['파츠 그림 원문을 안 뺌', "if(typeof v.pic === 'string' && v.pic.startsWith('data:')) delete v.pic;", ''],
    ['GLB 원문을 안 뺌', "delete out.commGlb;\n    const url", "const url"],
    ['얼굴 없어도 통과', "if(typeof out.face !== 'string' || typeof out.blink !== 'string') throw new Error('얼굴·감은눈 URL 이 없음');", ''],
    ['그림을 하나씩 기다림', "jobs.push(_fetchImgDataUrl(u).then(v => { out[field] = v; }));", "out[field] = await _fetchImgDataUrl(u);"],
    ['시간 상한을 받기 전체에 한 번만 검', "    const rd = res.body.getReader(), parts = [];\n    let n = 0;\n    for(;;){\n      const { done, value } = await step(rd.read());", "    const rd = res.body.getReader(), parts = [];\n    let n = 0;\n    const t0 = Date.now();\n    for(;;){\n      const { done, value } = await rd.read();\n      if(Date.now() - t0 > FETCH_TIMEOUT_MS){ ctl.abort(); throw new Error('전체 시간 넘김'); }"],
    ['받기 줄 상한이 없음', "const FETCH_POOL = 4;", "const FETCH_POOL = 999;"],
    ['GLB 하나 실패를 삼킴', "await Promise.all(jobs);", "await Promise.allSettled(jobs);"],
    ['섬네일 원문을 안 뺌', "delete out.thumb; delete out._imgBroken; delete out.thumbUrl;", "delete out._imgBroken;"],
  ];
  /* 5절 몫 — 5절만 다시 돌린다(받기 줄 · 시간 상한 검사는 오래 걸려 여기선 안 돈다) */
  const bb5 = [
    ['주인 코드를 안 봄', "  if(f.owner === me.code || (me.folder && f.owner === me.folder)) return 'mine';", "  return 'mine';"],
    ['storageFolder 를 내 것으로 안 봄', "  if(f.owner === me.code || (me.folder && f.owner === me.folder)) return 'mine';", "  if(f.owner === me.code) return 'mine';"],
    ['내 코드를 내 것으로 안 봄(옛 앱 그림)', "  if(f.owner === me.code || (me.folder && f.owner === me.folder)) return 'mine';", "  if(me.folder && f.owner === me.folder) return 'mine';"],
    ['저장 때 폴더를 안 넘김', "  const me = { code: uid, folder: storageFolder(), bucket: storageBucket() };", "  const me = { code: uid, bucket: storageBucket() };"],
    ['저장 직전에 옮기지 않음', "  return _ownDefUrls(uid, out, faceSt, glbSt);", "  return out;"],
    ['안쪽 칸을 안 훑음', "    for(const k of Object.keys(v)) walk(v[k], at.concat([k]));", "    if(!at.length) for(const k of Object.keys(v)) if(typeof v[k] === 'string') walk(v[k], [k]);"],
    ['원본 → 새 주소 캐시를 안 씀', "    if(url && refOf(url, me) === 'mine') glbUploadCache.touch(st, ck);", "    if(false){}"],
    ['캐시 값을 안 가림', "    if(url && refOf(url, me) === 'mine') glbUploadCache.touch(st, ck);", "    if(url) glbUploadCache.touch(st, ck);"],
    ['받을 수 없는 주소도 받음', "  if(refs.some(r => r.state === 'blocked')) throw fail(", "  if(false) throw fail("],
    ['옮기기 실패를 삼키고 원래 주소로', "      if(!url || refOf(url, me) !== 'mine') throw fail('그림을 내 경로로 옮기지 못했어요', err);", "      if(!url || refOf(url, me) !== 'mine') url = r.url;"],
    ['화면 칸을 바꿈', "  const out = JSON.parse(JSON.stringify(def));", "  const out = def;"],
    ['진단 기록에 주소를 적음', "' + sent + '개 올림 · ' + refs.length + '칸 (' + fields.join(', ') + ')');", "' + sent + '개 올림 · ' + refs.map(r => r.url).join(', '));"],
    ['버킷을 모르면 짐작', "  if(!me || typeof me.code !== 'string' || !me.code || typeof me.bucket !== 'string' || !me.bucket) return null;", "  if(!me || !me.code) return null;"],
  ];
  for(const [name, a, b] of bb){
    const m2 = SRC.replace(a, b);
    let rows2 = []; if(m2 !== SRC){ try{ rows2 = await behave(m2); }catch(_){ rows2 = [[false, '던짐']]; } }
    chk(m2 !== SRC && rows2.some(([ok]) => !ok), name + (m2 !== SRC ? '' : ' — 바꿀 글을 못 찾음'));
  }
  for(const [name, a, b] of bb5){
    const m2 = SRC.replace(a, b);
    const rows2 = [];
    if(m2 !== SRC){ try{ await ownPaths(m2, (ok, msg) => rows2.push([!!ok, msg])); }catch(_){ rows2.push([false, '던짐']); } }
    chk(m2 !== SRC && rows2.some(([ok]) => !ok), '5절 · ' + name + (m2 !== SRC ? '' : ' — 바꿀 글을 못 찾음'));
  }
  say('');
  say(fail ? ('✗ ' + fail + '건 어긋남 · 통과 ' + pass) : ('✅ 전부 통과 ' + pass));
  console.log(pass + ' · ' + fail);
  done = true;
  process.exit(fail ? 1 : 0);
})();
process.on('exit', () => { if(!done){ console.log('  ✗ 끝까지 못 돌았다\n' + pass + ' · ' + (fail + 1)); process.exitCode = 1; } });
