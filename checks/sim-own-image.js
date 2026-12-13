/* ═══ 🖼 sim-own-image.js — 내 그림을 Storage 내 폴더에 바로 올리기 (0.14 · tw-docs design/12-storage-owner.md) ═══
   [왜] 마이홈 · 디데이 카드 · 박수 · 말랑이 그림은 0.14 부터 서버(POST /v2/me/images)를 거치지 않고 앱이 Storage 에 올린다.
     Storage 규칙은 «경로의 코드 = 이 로그인의 코드» 일 때만 받고, 서버는 받은 주소의 폴더 · 이름 머리(mh · dday · clap · mallang)를 본다.
     이름이 어긋나면 규칙이나 서버가 거절해 그림이 안 올라가므로 실제로 불러서 경로 · 실패를 본다.
   ・1절: pathOf — 쓰임마다 이름 머리 · 형식마다 확장자 · 모르는 쓰임 · 형식 · 폴더 · id 는 null
   ・2절: upload — 내 Storage 폴더(서버 storageFolder) · 새 id · 바이트 그대로 put · 주소를 돌려줌 · 폴더 모름은 put 0 · IMAGE_UPLOAD(cause NO_FOLDER) ·
          put 실패 · 빈 주소 IMAGE_UPLOAD · 10초 안에 안 끝나면 cancel · IMAGE_UPLOAD(TIMEOUT)
   ・3절: firebase-init.js 의 올리기 다섯(슬롯 GLB · 방 얼굴 · 디자인 그림 · 자리비움 · 이모티콘)을 가짜 Storage 위에서 돌린다 —
          경로 폴더는 bindStorageFolder 로 이은 폴더뿐 · 폴더를 모르면(안 이음 · null) 올리기 0 · 실패로 끝남(사용자 코드로 대신하지 않는다)
          (firebase-init 은 Firebase SDK 를 주소로 import 하는 ES 모듈이라 통째로 못 싣는다 — 그 다섯 메서드와 폴더 도우미만 떼어 돌린다)
   (html 순서는 sim-firebase-left · smoke, provider 의 올리기는 각 provider 검사가 돌린다)
   ・4절: mutation test
   [실행] 러너 스테이징(평면)에서. */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0, quiet = false, qfail = 0;
const say = (s) => { if(!quiet) console.log(s); };
const chk = (ok, msg) => { if(quiet){ if(!ok) qfail++; return; } ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const pick = (names) => names.map(read).find(Boolean);
const at = (f, dir) => [f, 'parts/' + dir + '/' + f, 'app/parts/' + dir + '/' + f];
const SRC0 = {
  OWN: pick(at('own-image.js', 'shared')),
  FI: pick(['firebase-init.js', 'parts/firebase-init.js', 'app/parts/firebase-init.js']),
};
for(const k of Object.keys(SRC0)) if(!SRC0[k]){ console.log('  ? 원본 못 찾음 — ' + k); process.exit(2); }
const load = (src) => { const w = {}; new Function('window', 'module', src)(w, undefined); return w.TwOwnImage; };
const rej = async (p) => { try{ await p; return null; }catch(e){ return e || {}; } };
// 끝나지 않는 약속을 기다리다 검사가 조용히 멈추지 않게 — ms 안에 안 끝나면 'HANG'
const within = (p, ms) => Promise.race([p, new Promise((r) => { setTimeout(() => r('HANG'), ms); })]);

async function judge(S){
  const M = load(S.OWN);
  say('── 1. 경로');
  chk(M.pathOf('myhome', 'uabc12345', 'id-1', 'image/png') === 'users/uabc12345/mh_id-1.png', 'myhome → users/{폴더}/mh_{id}.png(서버 MyHomeImage · 규칙 mh_ 8MB 와 같은 이름)');
  chk(M.pathOf('dday', 'uabc12345', 'id-1', 'image/jpeg') === 'users/uabc12345/dday_id-1.jpg', 'dday → dday_{id}.jpg(jpeg 는 jpg)');
  chk(M.pathOf('clap', 'uabc12345', 'id-1', 'image/webp') === 'users/uabc12345/clap_id-1.webp', 'clap → clap_{id}.webp');
  chk(M.pathOf('mallang', 'uabc12345', 'id-1', 'image/png') === 'users/uabc12345/mallang_id-1.png', 'mallang → mallang_{id}.png');
  for(const [what, args] of [['모르는 쓰임', ['away', 'u1', 'i', 'image/png']], ['gif', ['myhome', 'u1', 'i', 'image/gif']], ['빈 폴더', ['myhome', '', 'i', 'image/png']],
    ['폴더에 / ', ['myhome', 'u1/../u2', 'i', 'image/png']], ['id 에 /', ['myhome', 'u1', 'a/b', 'image/png']], ['프로토타입 이름', ['toString', 'u1', 'i', 'image/png']]]) chk(M.pathOf(...args) === null, '  ' + what + ' → null');

  say('── 2. 올리기');
  const puts = [];
  const realLater = M.later;   // 모듈이 내놓는 진짜 시계
  const okPut = (p, b, t) => { puts.push({ p, b, t }); return { done: Promise.resolve('https://firebasestorage.googleapis.com/v0/b/x/o/' + encodeURIComponent(p) + '?alt=media&token=t'), cancel: () => {} }; };
  const failPut = (e) => () => ({ done: Promise.reject(e), cancel: () => {} });
  let curOwner = 'UID-A';
  const FOLDER = 'k3v9q2m7x1z8c4b6n0p5';   // 서버 storageFolder 모양(무작위 20자) — 사용자 코드가 아니다
  const mk = (o) => M.createOwnImage(Object.assign({ folder: () => FOLDER, newId: () => 'n-1', put: okPut, later: realLater, owner: () => curOwner }, o || {}));
  const bytes = new Uint8Array([137, 80, 78, 71]);
  const url = await mk().upload('mallang', { type: 'image/png', bytes });
  chk(puts.length === 1 && puts[0].p === 'users/' + FOLDER + '/mallang_n-1.png' && puts[0].b === bytes && puts[0].t === 'image/png' && /mallang_n-1\.png/.test(url), '내 Storage 폴더 · 새 id · 바이트 그대로 · 형식 그대로 put → 다운로드 주소');
  let n = 0;
  const two = mk({ newId: () => 'n' + (++n) });
  await two.upload('myhome', { type: 'image/png', bytes }); await two.upload('myhome', { type: 'image/png', bytes });
  chk(puts[1].p !== puts[2].p, '  올릴 때마다 새 이름(1년 캐시 — 덮으면 옛 그림이 보인다)');
  puts.length = 0;
  for(const [what, f] of [['null(모름)', () => null], ['빈 글자', () => ''], ['undefined', () => undefined]]){
    const noDir = await rej(mk({ folder: f }).upload('myhome', { type: 'image/png', bytes }));
    chk(noDir && noDir.code === 'IMAGE_UPLOAD' && noDir.cause && noDir.cause.code === 'NO_FOLDER' && puts.length === 0, '폴더가 ' + what + ' 이면 put 0 · IMAGE_UPLOAD(cause NO_FOLDER) — 사용자 코드로 대신하지 않는다');
  }
  {   // 읽는 쪽(firebaseAPI)이 아직 없거나 던짐 — 요청 없이 «그림을 못 올림»(오프라인 번호로 새지 않게)
    const boom = new ReferenceError('firebaseAPI is not defined');
    const thr = await rej(mk({ folder: () => { throw boom; } }).upload('myhome', { type: 'image/png', bytes }));
    chk(thr && thr.code === 'IMAGE_UPLOAD' && thr.cause === boom && puts.length === 0, 'folder() 가 던지면 put 0 · IMAGE_UPLOAD(cause 원래 오류)');
  }
  const badKind = await rej(mk().upload('away', { type: 'image/png', bytes }));
  chk(badKind && badKind.code === 'IMAGE_UPLOAD' && puts.length === 0, '모르는 쓰임 · 형식은 IMAGE_UPLOAD · put 0');
  const denied = await rej(mk({ put: failPut(Object.assign(new Error('403'), { code: 'storage/unauthorized' })) }).upload('clap', { type: 'image/png', bytes }));
  chk(denied && denied.code === 'IMAGE_UPLOAD' && denied.cause && denied.cause.code === 'storage/unauthorized', 'Storage 거절은 IMAGE_UPLOAD(원인은 cause 에)');
  {   // 앞 계정 화면에서 고른 그림 — 경로의 코드는 지금 계정 것이라 규칙이 못 막는다. 읽은 토큰 주인과 견준다
    const n0 = puts.length;
    chk(!!(await mk().upload('myhome', { type: 'image/png', bytes }, { expectOwner: 'UID-A' })) && puts.length === n0 + 1, '읽은 토큰 주인 = 지금 로그인 → 올린다');
    curOwner = 'UID-B';
    const oc = await rej(mk().upload('myhome', { type: 'image/png', bytes }, { expectOwner: 'UID-A' }));
    chk(oc && oc.code === 'OWNER_CHANGED' && puts.length === n0 + 1, '계정이 바뀌었으면 OWNER_CHANGED · put 0(새 계정 폴더로 가지 않는다)');
    curOwner = null;
    const out = await rej(mk().upload('myhome', { type: 'image/png', bytes }, { expectOwner: 'UID-A' }));
    chk(out && out.code === 'OWNER_CHANGED' && puts.length === n0 + 1, '  로그아웃(지금 로그인 없음)도 OWNER_CHANGED · put 0');
    curOwner = 'UID-A';
  }
  const empty = await rej(mk({ put: () => ({ done: Promise.resolve(''), cancel: () => {} }) }).upload('dday', { type: 'image/png', bytes }));
  chk(empty && empty.code === 'IMAGE_UPLOAD', '빈 주소도 IMAGE_UPLOAD');
  {   // 망이 끊겨 put 이 끝나지 않는다 — 시계를 바꿔 끼워 상한에서 끊기는지 본다
    let fire = null, ms = 0, stopped = 0, cancelled = 0;
    const hang = mk({ put: () => ({ done: new Promise(() => {}), cancel: () => { cancelled++; } }), later: (fn, t) => { fire = fn; ms = t; return () => { stopped++; }; } });
    const pending = rej(hang.upload('mallang', { type: 'image/png', bytes }));
    await Promise.resolve();
    chk(typeof fire === 'function' && ms === M.TIMEOUT_MS && M.TIMEOUT_MS === 10000, '올리기마다 10초 시계를 건다(0.13 서버 올리기 WRITE_TIMEOUT_MS 와 같다)');
    if(fire) fire();
    const e = await within(pending, 500);
    chk(e && e.code === 'IMAGE_UPLOAD' && e.cause && e.cause.code === 'TIMEOUT' && cancelled === 1, '  10초 안에 안 끝나면 cancel() 하고 IMAGE_UPLOAD(cause TIMEOUT) — «올리는 중» 이 풀린다');
    const quick = mk({ later: (fn, t) => () => { stopped++; } });
    stopped = 0;
    await quick.upload('myhome', { type: 'image/png', bytes });
    chk(stopped === 1, '  끝나면 시계를 푼다');
    const t0 = Date.now();
    const real = await within(rej(M.createOwnImage({ folder: () => FOLDER, newId: () => 'n', put: () => ({ done: new Promise(() => {}), cancel: () => {} }), later: (fn) => M.later(fn, 50) }).upload('dday', { type: 'image/png', bytes })), 2000);
    chk(real && real.code === 'IMAGE_UPLOAD' && Date.now() - t0 < 2000, '  진짜 타이머로도 상한에서 끝난다(50ms 로 줄여 봄)');
  }

  say('── 3. firebase-init 올리기 다섯 — 경로 폴더는 이은 폴더뿐');
  const FI = loadFiUploads(S.FI);
  chk(!!FI, 'firebase-init.js 에서 폴더 도우미 · 올리기 다섯 · bindStorageFolder 를 떼었다');
  if(FI){
    const DATA = 'data:image/png;base64,iVBORw0KGgo=';
    const runAll = async (api) => ({
      glb: await api.uploadSlotGlb('comm_h2x', 'Z2xURg=='),
      face: await api.uploadRoomFace('face_h2x', DATA),
      design: await api.uploadUserImage('bg', DATA),
      away: await api.uploadAwayImg('data:image/webp;base64,UklGRg=='),
      emoji: await api.uploadEmojiImage(3, DATA, false).then((u) => ({ ok: true, url: u }), (e) => ({ ok: false, threw: !!e })),
    });
    {   // 잇기 전(로그인 전 · app.js 가 아직 안 이음)
      const e = FI.make();
      const r = await runAll(e.api);
      chk(Object.values(r).every((x) => x && x.ok === false) && e.puts.length === 0, '잇기 전(폴더 모름) — 다섯 다 실패로 끝나고 올리기 0(사용자 코드로 대신하지 않는다)');
      chk(r.emoji.threw === true, '  이모티콘은 던진다(부르는 쪽이 E-CHAT-05)');
      chk(e.warns.length >= 5, '  모름은 경고로 드러낸다(조용히 넘기지 않는다)');
      chk(e.api.storageFolder() === null, '  storageFolder()(own-image 가 읽는 곳)도 null');
    }
    {   // 세션이 없거나 끝남 — 읽는 함수가 null
      const e = FI.make();
      e.api.bindStorageFolder(() => null);
      const r = await runAll(e.api);
      chk(Object.values(r).every((x) => x && x.ok === false) && e.puts.length === 0 && e.api.storageFolder() === null, '이은 함수가 null(세션 끝 · 서버가 안 줌) — 올리기 0 · storageFolder() null');
    }
    {
      const e = FI.make();
      const F = 'k3v9q2m7x1z8c4b6n0p5';
      let reads = 0;
      e.api.bindStorageFolder(() => { reads++; return F; });
      const r = await runAll(e.api);
      const paths = e.puts.map((x) => x.path);
      chk(Object.values(r).every((x) => x && x.ok === true) && paths.length === 5, '폴더를 알면 다섯 다 올린다');
      chk(paths[0] === 'users/' + F + '/slotglb_comm_h2x.glb' && paths[1] === 'users/' + F + '/roomface_face_h2x.png' && paths[2] === 'users/' + F + '/design_bg.jpg'
        && new RegExp('^away/' + F + '/away_\\d+\\.webp$').test(paths[3]) && paths[4] === 'users/' + F + '/emojis/3.png', '  경로 폴더 = 이은 폴더(users/{폴더}/… · away/{폴더}/…) ' + JSON.stringify(paths));
      chk(reads === 5, '  올릴 때마다 읽는다(따로 적어 두지 않음 — 계정이 바뀌면 다음 올리기가 새 세션 값을 본다)');
      chk(e.api.storageFolder() === F && reads === 6, '  storageFolder() 는 이은 폴더를 그때 읽어 돌려준다(own-image deps folder)');
    }
  }
}

/* firebase-init 에서 폴더 도우미(let _storageFolderOf … _myFolder) · 메서드 여섯을 떼어 가짜 Storage 위에 다시 짓는다 */
function loadFiUploads(src){
  if(!src) return null;
  const h0 = src.indexOf('  let _storageFolderOf'), h1 = src.indexOf('  async function _uploadDataUrlIfNeeded');
  if(h0 < 0 || h1 < h0) return null;
  const method = (name) => {
    const m = new RegExp('\\n {4}(?:async )?' + name + '\\(').exec(src);
    if(!m) return null;
    const i = src.indexOf('{', src.indexOf(')', m.index));
    let d = 0, j = i;
    for(; j < src.length; j++){ if(src[j] === '{') d++; else if(src[j] === '}'){ d--; if(!d) break; } }
    return src.slice(m.index + 1, j + 1);
  };
  const names = ['bindStorageFolder', 'storageFolder', 'uploadSlotGlb', 'uploadRoomFace', 'uploadUserImage', 'uploadAwayImg', 'uploadEmojiImage'];
  const bodies = names.map(method);
  if(bodies.some((b) => !b)) return null;
  const code = src.slice(h0, h1) + '\nreturn {\n' + bodies.join(',\n') + '\n};';
  let build;
  try{ build = new Function('sref', 'uploadString', 'getDownloadURL', 'storage', 'STORAGE_CACHE', '_existingUrlIfHashed', '_uploadDataUrlIfNeeded', 'console', code); }catch(_){ return null; }
  return {
    make(){
      const puts = [], warns = [];
      const url = (path) => 'https://firebasestorage.googleapis.com/v0/b/x/o/' + encodeURIComponent(path);
      const sref = (st, path) => ({ path });
      const uploadString = async (r, data) => { puts.push({ path: r.path, data }); };
      const getDownloadURL = async (r) => url(r.path);
      const upData = async (path, dataUrl) => { puts.push({ path, data: dataUrl }); return url(path); };
      const api = build(sref, uploadString, getDownloadURL, {}, 'public', async () => null, upData, { warn: (...a) => warns.push(a.join(' ')) });
      return { api, puts, warns };
    },
  };
}

async function runAll(){
  await judge(SRC0);
  say('── 4. mutation test');
  const breaks = [
    ['OWN', 'myhome 머리를 틀림', SRC0.OWN.replace("myhome: 'mh'", "myhome: 'myhome'"), 'mh_'],
    ['OWN', 'jpeg 확장자를 jpeg 로', SRC0.OWN.replace("'image/jpeg': 'jpg'", "'image/jpeg': 'jpeg'"), 'jpg'],
    ['OWN', '폴더 검사를 뺌', SRC0.OWN.replace("!SAFE.test(String(folder || ''))", 'false'), '폴더'],
    ['OWN', 'id 를 늘 같게', SRC0.OWN.replace('pathOf(kind, dir, newId(), img.type)', "pathOf(kind, dir, 'same', img.type)"), '새 이름'],
    ['OWN', 'put 실패를 삼킴', SRC0.OWN.replace("catch(e){ const err = codeError('IMAGE_UPLOAD', '그림을 올리지 못했어요'); err.cause = e; throw err; }", "catch(e){ url = 'https://x'; }"), 'Storage 거절'],
    ['OWN', '시간 상한을 안 검', SRC0.OWN.replace("const job = put(path, bytes, type);", "const job = put(path, bytes, type); return job.done;"), '10초'],
    ['OWN', '끊을 때 cancel 을 안 부름', SRC0.OWN.replace("try{ job.cancel(); }catch(_){}", ''), 'cancel'],
    ['OWN', '상한을 늘림', SRC0.OWN.replace('const TIMEOUT_MS = 10000;', 'const TIMEOUT_MS = 600000;'), '10초'],
    ['OWN', '계정이 바뀌어도 올림', SRC0.OWN.replace("if(expectOwner && owner() !== expectOwner) throw codeError('OWNER_CHANGED', '로그인한 사람이 바뀌어 올리지 않았어요');", ''), 'OWNER_CHANGED'],
    ['OWN', '폴더를 모를 때 사용자 코드로 대신함', SRC0.OWN.replace("try{ dir = folder(); }", "try{ dir = folder() || 'u1234567890'; }"), 'NO_FOLDER'],
    ['OWN', 'folder() 던짐을 안 감쌈', SRC0.OWN.replace("      let dir;\n      try{ dir = folder(); }\n      catch(e){ const err = codeError('IMAGE_UPLOAD', '저장 폴더를 읽지 못해 그림을 올리지 않았어요'); err.cause = e; throw err; }", '      const dir = folder();'), 'folder() 가 던지면'],
    ['OWN', '폴더를 모를 때도 올림', SRC0.OWN.replace("if(!dir){ const err = codeError('IMAGE_UPLOAD', '저장 폴더를 아직 몰라 그림을 올리지 않았어요'); err.cause = codeError('NO_FOLDER', '서버가 storageFolder 를 주지 않았어요'); throw err; }", ''), 'NO_FOLDER'],
    ['FI', '폴더 도우미가 모를 때 코드로 대신함', SRC0.FI.replace('    return f || null;\n  }', "    return f || 'u1234567890';\n  }"), '잇기 전'],
    ['FI', '방 얼굴이 폴더를 몰라도 올림', SRC0.FI.replace("      const folder = _myFolder();\n      if(!folder) return { ok:false };\n", '      const folder = _myFolder();\n'), '방 얼굴'],
    ['FI', '슬롯 GLB 가 폴더를 몰라도 올림', SRC0.FI.replace("      const folder = _myFolder();\n      if(!folder) return { ok:false, reason:'업로드에 실패했어요' };\n      const safeKey = String(key||'glb')", "      const folder = _myFolder();\n      const safeKey = String(key||'glb')"), '슬롯 GLB'],
    ['FI', '이모티콘이 폴더를 몰라도 올림', SRC0.FI.replace("      if(!folder) throw new Error('저장 폴더를 아직 몰라 올리지 않았어요');\n", ''), '이모티콘'],
    ['FI', '자리비움 경로에 다른 값', SRC0.FI.replace('`away/${folder}/away_${Date.now()}.webp`', '`away/${"u1234567890"}/away_${Date.now()}.webp`'), '자리비움 경로'],
    ['FI', '폴더를 한 번만 읽어 둠', SRC0.FI.replace('  function _myFolder(){\n    const f = _storageFolder();', '  let _kept;\n  function _myFolder(){\n    const f = _kept || (_kept = _storageFolder());'), '올릴 때마다'],
    ['FI', 'storageFolder() 가 모를 때 코드로 대신함', SRC0.FI.replace('  function _storageFolder(){ return _storageFolderOf() || null; }', "  function _storageFolder(){ return _storageFolderOf() || 'u1234567890'; }"), 'storageFolder()'],
    ['FI', '경고 없이 넘김', SRC0.FI.replace("    if(!f) console.warn('[storage] 저장 폴더(storageFolder)를 아직 몰라 올리지 않아요');\n", ''), '경고'],
  ];
  for(const [key, name, src, what] of breaks){
    if(src === SRC0[key]){ chk(false, name + ' — 바꿀 글을 못 찾음'); continue; }
    quiet = true; qfail = 0;
    try{ await judge(Object.assign({}, SRC0, { [key]: src })); }catch(_){ qfail++; }
    quiet = false;
    chk(qfail > 0, 'mutation test — ' + name + ' → 빨강(' + what + ')');
  }
  console.log(`\n${fail ? '✗' : '✓'} ${pass} 통과 · ${fail} 실패`);
  process.exit(fail ? 1 : 0);
}
runAll();
