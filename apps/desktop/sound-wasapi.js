/* sound-wasapi.js — 🔊 지금 소리를 내는 프로그램 이름 읽기(Windows WASAPI) — 일꾼(sound-worker.js)이 부른다
   ・내놓는 것: createSoundReader({ requireKoffi, log }) → { usable(), read() } — read() 는 { names, complete } · 하나도 못 읽으면 null.
     names — 소리가 나는 실행 파일 이름(소문자) 배열 · complete — 모든 장치 · 세션을 읽었는가. 거짓이면 names 에 없는 프로그램은 «무음» 이 아니라 «모름» 이다
       (늘 실패하는 가상 오디오 장치 하나 때문에 다른 장치의 소리까지 버리지 않는다).
   [방법] 켜져 있는 출력 장치마다 오디오 세션을 돌며 세션 크기(IAudioMeterInformation 피크)를 읽고, 소리가 나는 세션의 pid 를 실행 파일 이름으로 바꾼다.
     크로미움 계열은 소리를 내는 프로세스가 창 프로세스와 달라 pid 가 아니라 이름으로 견준다 — 그래서 탭이 아니라 브라우저 전체로만 안다.
   ⚠️ 소리의 내용은 읽지 않는다(녹음 · 캡처 없음) — 크기 숫자 하나뿐이다.
   ⚠️ COM 을 vtable 번호로 부른다 — 번호는 Windows SDK 헤더(mmdeviceapi.h · audiopolicy.h · endpointvolume.h)의 선언 순서다. 바꾸지 말 것.
   ⚠️ 네이티브 동기 호출이다 — main 스레드가 아니라 일꾼에서만 부른다. 받은 인터페이스는 모두 Release 한다.
   검사: checks/sim-lecture-sound.js */
'use strict';

const CLSCTX_ALL = 23;
const COINIT_MULTITHREADED = 0;
const E_RENDER = 0, DEVICE_STATE_ACTIVE = 1;
const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
const PATH_CHARS = 1024;
const SOUND_MIN_PEAK = 0.001;   // 이보다 작으면 무음(약 -60dB) — 디지털 잡음을 소리로 세지 않는다
const RPC_E_CHANGED_MODE = 0x80010106 | 0;   // 이 스레드의 COM 이 이미 다른 방식으로 켜져 있음 — 그대로 쓸 수 있다

/* '{A-B-C-D-E}' → GUID 구조체 16바이트(앞 세 칸은 little endian) */
function guid(s){
  const h = s.replace(/-/g, ''), b = Buffer.alloc(16);
  b.writeUInt32LE(parseInt(h.slice(0, 8), 16), 0);
  b.writeUInt16LE(parseInt(h.slice(8, 12), 16), 4);
  b.writeUInt16LE(parseInt(h.slice(12, 16), 16), 6);
  Buffer.from(h.slice(16), 'hex').copy(b, 8);
  return b;
}
const CLSID_MMDeviceEnumerator   = guid('BCDE0395-E52F-467C-8E3D-C4579291692E');
const IID_IMMDeviceEnumerator    = guid('A95664D2-9614-4F35-A746-DE8DB63617E6');
const IID_IAudioSessionManager2  = guid('77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F');
const IID_IAudioSessionControl2  = guid('BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D');
const IID_IAudioMeterInformation = guid('C02216F6-8C67-4B5B-9D00-D008E73E0064');

/* vtable 번호(0 QueryInterface · 1 AddRef · 2 Release 다음부터 선언 순서) */
const VT = Object.freeze({
  QueryInterface: 0, Release: 2,
  EnumAudioEndpoints: 3,          // IMMDeviceEnumerator
  CollectionGetCount: 3, CollectionItem: 4,   // IMMDeviceCollection
  Activate: 3,                    // IMMDevice
  GetSessionEnumerator: 5,        // IAudioSessionManager2(3 · 4 는 IAudioSessionManager)
  SessionsGetCount: 3, GetSession: 4,         // IAudioSessionEnumerator
  GetProcessId: 14,               // IAudioSessionControl2(3~11 은 IAudioSessionControl)
  GetPeakValue: 3,                // IAudioMeterInformation
});

/** @param {{ requireKoffi: () => any, log: (m: string) => void }} deps */
function createSoundReader(deps){
  const requireKoffi = deps.requireKoffi;
  const log = deps.log;
  let lib;                         // undefined = 아직 안 불러옴 · null = 못 씀
  let told = false;                // 읽기 실패는 이어지는 동안 한 번만 적는다
  let complete = true;

  function load(){
    if(lib !== undefined) return lib;
    lib = null;
    try{
      const koffi = requireKoffi();
      if(koffi.sizeof('void *') !== 8) throw new Error('64비트가 아님');
      const ole = koffi.load('ole32.dll'), k32 = koffi.load('kernel32.dll');
      const P = 'uintptr_t', proto = (sig) => koffi.proto(sig);
      const hr = ole.func('int32_t __stdcall CoInitializeEx(void *reserved, uint32_t coInit)')(null, COINIT_MULTITHREADED);
      if(hr < 0 && hr !== RPC_E_CHANGED_MODE) throw new Error('CoInitializeEx ' + hex(hr));
      lib = {
        koffi,
        create: ole.func('int32_t __stdcall CoCreateInstance(void *clsid, void *outer, uint32_t ctx, void *iid, _Out_ ' + P + ' *out)'),
        openProcess: k32.func(P + ' __stdcall OpenProcess(uint32_t access, int32_t inherit, uint32_t pid)'),
        closeHandle: k32.func('int32_t __stdcall CloseHandle(' + P + ' h)'),
        imageName: k32.func('int32_t __stdcall QueryFullProcessImageNameW(' + P + ' h, uint32_t flags, void *buf, _Inout_ uint32_t *chars)'),
        release:  proto('uint32_t __stdcall TwRelease(' + P + ' self)'),
        query:    proto('int32_t __stdcall TwQuery(' + P + ' self, void *iid, _Out_ ' + P + ' *out)'),
        enumEp:   proto('int32_t __stdcall TwEnumEndpoints(' + P + ' self, int32_t flow, uint32_t mask, _Out_ ' + P + ' *out)'),
        getInt:   proto('int32_t __stdcall TwGetInt(' + P + ' self, _Out_ uint32_t *out)'),
        getItem:  proto('int32_t __stdcall TwGetItem(' + P + ' self, uint32_t i, _Out_ ' + P + ' *out)'),
        activate: proto('int32_t __stdcall TwActivate(' + P + ' self, void *iid, uint32_t ctx, void *params, _Out_ ' + P + ' *out)'),
        getObj:   proto('int32_t __stdcall TwGetObj(' + P + ' self, _Out_ ' + P + ' *out)'),
        getFloat: proto('int32_t __stdcall TwGetFloat(' + P + ' self, _Out_ float *out)'),
      };
    }catch(err){ lib = null; log('소리 확인을 못 씀(koffi · WASAPI): ' + (err && err.message || err)); }
    return lib;
  }

  const hex = (hr) => '0x' + (hr >>> 0).toString(16).padStart(8, '0');
  /* 인터페이스의 slot 번째 함수 — self 의 첫 칸이 vtable 주소다 */
  function method(self, slot, type){
    const vt = lib.koffi.decode(BigInt(self), 'uintptr_t');
    const fn = lib.koffi.decode(BigInt(vt) + BigInt(slot * 8), 'uintptr_t');
    return lib.koffi.decode(BigInt(fn), type);
  }
  /* 받은 값을 돌려준다 — 실패(HRESULT 음수)면 던진다 */
  function call(self, slot, type, name, args){
    const out = [0];
    const hr = method(self, slot, type)(self, ...args, out);
    if(hr < 0) throw new Error(name + ' ' + hex(hr));
    return out[0];
  }
  /* 인터페이스를 쓰고 꼭 놓는다 */
  function using(self, fn){
    try{ return fn(self); }
    finally{ method(self, VT.Release, lib.release)(self); }
  }

  function exeOf(pid){
    const h = lib.openProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
    if(!h) return '';
    try{
      const buf = Buffer.alloc(PATH_CHARS * 2), n = [PATH_CHARS];
      if(!lib.imageName(h, 0, buf, n)) return '';
      return buf.toString('utf16le', 0, n[0] * 2).split('\\').pop().toLowerCase();
    }finally{ lib.closeHandle(h); }
  }

  function failed(err){
    complete = false;
    if(!told) log('소리 확인 실패: ' + (err && err.message || err));
    told = true;
  }
  /* 장치 · 세션 하나의 실패는 거기서 멈추고 나머지를 이어 읽는다 */
  function attempt(fn){ try{ fn(); }catch(err){ failed(err); } }

  function sessionOf(ctl, names){
    const peak = using(call(ctl, VT.QueryInterface, lib.query, 'QI(Meter)', [IID_IAudioMeterInformation]),
      (m) => call(m, VT.GetPeakValue, lib.getFloat, 'GetPeakValue', []));
    if(!(peak >= SOUND_MIN_PEAK)) return;
    const pid = using(call(ctl, VT.QueryInterface, lib.query, 'QI(Control2)', [IID_IAudioSessionControl2]),
      (c) => call(c, VT.GetProcessId, lib.getInt, 'GetProcessId', []));
    const name = pid ? exeOf(pid) : '';
    if(name) names.add(name);
  }
  function deviceOf(dev, names){
    using(call(dev, VT.Activate, lib.activate, 'Activate', [IID_IAudioSessionManager2, CLSCTX_ALL, null]), (mgr) =>
      using(call(mgr, VT.GetSessionEnumerator, lib.getObj, 'GetSessionEnumerator', []), (list) => {
        const n = call(list, VT.SessionsGetCount, lib.getInt, 'SessionCount', []);
        for(let i = 0; i < n; i++) attempt(() => using(call(list, VT.GetSession, lib.getItem, 'GetSession', [i]), (ctl) => sessionOf(ctl, names)));
      }));
  }

  function read(){
    if(!load()) return null;
    const names = new Set();
    complete = true;
    try{
      const made = [0];
      const hr = lib.create(CLSID_MMDeviceEnumerator, null, CLSCTX_ALL, IID_IMMDeviceEnumerator, made);
      if(hr < 0) throw new Error('CoCreateInstance ' + hex(hr));
      using(made[0], (en) =>
        using(call(en, VT.EnumAudioEndpoints, lib.enumEp, 'EnumAudioEndpoints', [E_RENDER, DEVICE_STATE_ACTIVE]), (col) => {
          const n = call(col, VT.CollectionGetCount, lib.getInt, 'DeviceCount', []);
          for(let i = 0; i < n; i++) attempt(() => using(call(col, VT.CollectionItem, lib.getItem, 'DeviceItem', [i]), (dev) => deviceOf(dev, names)));
        }));
    }catch(err){ failed(err); return null; }
    if(complete) told = false;
    return { names: Array.from(names), complete };
  }

  return { usable: () => !!load(), read };
}

module.exports = { createSoundReader, guid, VT, SOUND_MIN_PEAK };
