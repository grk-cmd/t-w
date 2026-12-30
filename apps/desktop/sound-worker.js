/* sound-worker.js — 🔊 소리 확인 일꾼(worker_threads) — WASAPI 를 main 스레드 밖에서 부른다
   [왜] 오디오 드라이버가 늘어지는 PC 에서 main 이 멈추지 않게(pad-worker.js 와 같은 규칙 — main 은 koffi 를 직접 싣지 않는다).
   받는 것: { read: true } → 보내는 것: { sound: { names: ['chrome.exe', …], complete } }(못 읽으면 null · sound-wasapi.js read) · { log: '...' } · { off: true }(koffi · WASAPI 를 못 써서 받지 않고 끝남).
   스스로 돌지 않는다 — 등록한 강의 창이 앞일 때만 main 이 묻는다.
   ⚠️ app.asar 밖(app.asar.unpacked)에서 실린다 — require('koffi') 가 풀린 node_modules 를 찾게(package.json asarUnpack).
   검사: checks/sim-lecture-sound.js */
'use strict';
const { parentPort } = require('worker_threads');
const { createSoundReader } = require('./sound-wasapi');

const reader = createSoundReader({
  requireKoffi: () => require('koffi'),
  log: (m) => parentPort.postMessage({ log: m }),
});
if(reader.usable()){
  parentPort.on('message', (m) => { if(m && m.read) parentPort.postMessage({ sound: reader.read() }); });
} else {
  parentPort.postMessage({ off: true });
}
