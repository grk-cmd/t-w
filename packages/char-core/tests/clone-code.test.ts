import { describe, expect, it } from 'vitest';
import {
  b64,
  clonePayload,
  CLONE_CODE_PREFIX,
  decodeCloneCode,
  decryptPayload,
  encodeCloneCode,
  encodePublicCode,
  encryptPayload,
  isPublicCode,
  PUBLIC_CODE_PREFIX,
  readPublicPayload,
  unb64,
  defFromPayload,
  validatePayload,
  type CloneDefIn,
} from '../src/index';
import samples from './fixtures/dcc1-samples.json';
import expected from './fixtures/dcc1-expected.json';

/* 표본은 코어로 옮기기 전 앱(apps/desktop/app/parts/character/code-crypto.js)이 만든 코드와, 그 앱이 되살린 def 다.
   앱은 커미션 이름이 비면 '커미션' 을 채운다(화면 글이라 앱 몫) — 견줄 때 같은 일을 한다. */
const appSide = (d: Record<string, unknown>) => (d.isCommission && !d.commName ? { ...d, commName: '커미션' } : d);
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const cv = (u: string) => ({ toDataURL: () => u });
const keep = { shrinkDataUrl: async (u: unknown) => (typeof u === 'string' ? u : null) };
const BUCKET = 'together-working.firebasestorage.app';
const OWN = `https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o/users%2Fk3v9q2m7%2Fear.png?alt=media&token=abc`;
const own = { bucket: BUCKET };

describe('DCC1 읽기 호환 — 옛 앱이 만든 코드', () => {
  for (const [name, { pass, code }] of Object.entries(samples)) {
    it(`${name} 을 옛 앱과 같은 def 로 풀어 낸다(푸는 층 — decryptPayload · defFromPayload)`, async () => {
      const d = defFromPayload(await decryptPayload(code, pass));
      expect(appSide(d)).toEqual((expected as Record<string, unknown>)[name]);
    });
  }
  for (const name of ['desk', 'commission', 'animal', 'animalOld'] as const) {
    it(`${name} 은 검사까지 통과해 decodeCloneCode 로 그대로 되살린다`, async () => {
      const d = await decodeCloneCode(samples[name].code, samples[name].pass, own);
      expect(appSide(d)).toEqual(expected[name]);
    });
  }
  it('human 표본의 귀 그림 주소(https://x/ear.png)는 우리 버킷이 아니라 invalid — 그 칸만 우리 주소로 바꾸면 같은 def', async () => {
    await expect(decodeCloneCode(samples.human.code, samples.human.pass, own)).rejects.toThrow(/^invalid$/);
    const o = await decryptPayload(samples.human.code, samples.human.pass);
    expect(validatePayload(o, BUCKET)).toBe(false);
    const fixed = { ...o, earPicL: OWN };
    expect(validatePayload(fixed, BUCKET)).toBe(true);
    expect(appSide(defFromPayload(fixed))).toEqual({ ...expected.human, earPicL: OWN });
  });

  it('책상 · 아이템 · 커미션 칸을 지우지 않고 그대로 되살린다', async () => {
    const desk = await decodeCloneCode(samples.desk.code, samples.desk.pass, own);
    expect(desk).toMatchObject({ deskGlb: 'Z2xURg==', deskItems: [{ id: 'mug', x: 1 }], customItems: [{ n: 'c' }], deskCatalogId: 'd_01' });
    const comm = await decodeCloneCode(samples.commission.code, samples.commission.pass, own);
    expect(comm).toMatchObject({ isCommission: true, commGlb: 'Y29tbQ==', commName: null });
  });

  it('비밀번호가 틀리면 던진다', async () => {
    await expect(decodeCloneCode(samples.human.code, 'wrong')).rejects.toThrow();
  });
});

describe('DCC1 거절', () => {
  it('DCC1 이 아니면 format', async () => {
    for (const bad of ['', 'DCK1.desk.AAAA', 'dcc1.AAAA', null, undefined, 42]) {
      await expect(decryptPayload(bad, 'p')).rejects.toThrow(/^format$/);
    }
  });
  it('캐릭터 코드가 아니면 type', async () => {
    const code = await encryptPayload(JSON.stringify({ t: 'desk' }), 'p');
    await expect(decodeCloneCode(code, 'p')).rejects.toThrow(/^type$/);
  });
  it('줄바꿈 · 띄어쓰기가 끼어도 읽는다', async () => {
    const { code, pass } = samples.desk;
    const spaced = CLONE_CODE_PREFIX + code.slice(5).replace(/(.{40})/g, '$1\n  ');
    expect(appSide(await decodeCloneCode(spaced, pass, own))).toEqual(expected.desk);
  });
});

describe('DCC1 만들기', () => {
  it('만든 코드를 다시 읽으면 같은 def 다(사람)', async () => {
    const def: CloneDefIn = { skin: 3, face: cv(PNG), blink: cv(PNG), top: '#111', bot: '#222', earL: 'elf', earPicL: OWN, earPicR: 'data:image/png;base64,AA' };
    const back = await decodeCloneCode(await encodeCloneCode(def, 'pw', keep), 'pw', own);
    expect(back).toEqual({ type: 'creator', skin: 3, face: PNG, blink: PNG, top: '#111', bot: '#222', earL: 'elf', earPicL: OWN });
  });

  it('동물 그림 6장만 줄이고 얼굴 · 깜빡임은 줄이지 않는다', async () => {
    const asked: [unknown, number][] = [];
    const shrink = { shrinkDataUrl: async (u: unknown, size: number) => { asked.push([u, size]); return `small:${String(u)}`; } };
    const def: CloneDefIn = { face: cv('F'), blink: cv('B'), animal: true, animalBody: 'b', animalEarPaintL: 'l', animalEarPaintR: 'r', animalBlink: 'k' };
    const o = JSON.parse(await clonePayload(def, shrink));
    expect(asked.map((a) => a[1])).toEqual([256, 256, 256, 256, 256, 256]);
    expect([o.animalBody, o.animalBlink, o.face, o.blink]).toEqual(['small:b', 'small:k', 'F', 'B']);
  });

  it('사람이면 줄이기를 부르지 않는다', async () => {
    let n = 0;
    await clonePayload({ face: cv('F'), blink: cv('B') }, { shrinkDataUrl: async () => { n++; return null; } });
    expect(n).toBe(0);
  });

  it('옛 앱과 칸 순서까지 같은 JSON 을 만든다', async () => {
    const o = JSON.parse(await clonePayload({ face: cv('F'), blink: cv('B'), top: 't', bot: 'b' }, keep));
    expect(Object.keys(o)).toEqual([
      't', 'skin', 'top', 'bot', 'xf', 'decor', 'deskColor', 'deskItems', 'deskGlb', 'deskCatalogId', 'deskScale', 'deskPos',
      'customItems', 'isCommission', 'commName', 'commGlb', 'animal', 'animalFace', 'animalScl', 'animalEarL', 'animalEarR',
      'animalEarAdj', 'animalBody', 'animalEarPaintL', 'animalEarPaintR', 'animalBlink', 'animalEarBlinkL', 'animalEarBlinkR',
      'earL', 'earR', 'earAdj', 'earPicL', 'earPicR', 'face', 'blink',
    ]);
  });

  it('동물 귀 «움직임 멈추기» — 켠 동물만 싣고 되살린다', async () => {
    const base: CloneDefIn = { face: cv(PNG), blink: cv(PNG), top: 'a', bot: 'b' };
    const round = async (def: CloneDefIn) => decodeCloneCode(await encodePublicCode(def, keep), '');
    expect((await round({ ...base, animal: true, animalEarStill: true })).animalEarStill).toBe(true);
    for (const def of [{ ...base, animal: true }, { ...base, animal: true, animalEarStill: false }, { ...base, animalEarStill: true }]) {
      expect('animalEarStill' in JSON.parse(await clonePayload(def, keep))).toBe(false);
      expect('animalEarStill' in (await round(def))).toBe(false);
    }
  });

  it('옛 모양(귀 · 감은눈 귀 칸이 없는) 코드도 읽는다', async () => {
    const L = 'data:image/png;base64,TEFU', R = 'data:image/png;base64,UkFU';
    const old = await encryptPayload(JSON.stringify({ t: 'creator', skin: 1, top: 'a', bot: 'b', face: PNG, blink: PNG, animal: true, animalEarPaintL: L, animalEarPaintR: R }), 'p');
    const d = await decodeCloneCode(old, 'p');
    expect([d.animalEarBlinkL, d.animalEarBlinkR, d.animalBody, d.animalFace]).toEqual([L, R, null, 0]);
  });
});

describe('DCP1 공개 코드', () => {
  const human: CloneDefIn = { skin: 2, face: cv(PNG), blink: cv(PNG), top: '#a00', bot: '#0a0', earL: 'elf', earPicL: OWN };

  it('비밀번호 없이 만들고 다시 읽으면 DCC1 과 같은 def 다', async () => {
    const pub = await encodePublicCode(human, keep);
    const locked = await encodeCloneCode(human, 'pw', keep);
    expect(pub.startsWith(PUBLIC_CODE_PREFIX)).toBe(true);
    expect(await decodeCloneCode(pub, '', own)).toEqual(await decodeCloneCode(locked, 'pw', own));
  });

  it('비밀번호를 넣어도 보지 않는다', async () => {
    const pub = await encodePublicCode(human, keep);
    expect(await decodeCloneCode(pub, 'anything', own)).toEqual(await decodeCloneCode(pub, '', own));
  });

  it('싣는 JSON 이 DCC1 과 글자 하나까지 같다', async () => {
    const pub = await encodePublicCode(human, keep);
    expect(JSON.stringify(readPublicPayload(pub))).toBe(await clonePayload(human, keep));
  });

  it('한글 · 이모지 칸도 그대로 오간다', async () => {
    const pub = await encodePublicCode({ ...human, commName: '꿀곰 🐻' }, keep);
    expect(readPublicPayload(pub).commName).toBe('꿀곰 🐻');
  });

  it('줄바꿈 · 띄어쓰기가 끼어도 읽는다', async () => {
    const pub = await encodePublicCode(human, keep);
    const spaced = PUBLIC_CODE_PREFIX + pub.slice(5).replace(/(.{40})/g, '$1\n  ');
    expect(await decodeCloneCode(spaced, '', own)).toEqual(await decodeCloneCode(pub, '', own));
  });

  it('머리로 가른다', async () => {
    expect(isPublicCode(await encodePublicCode(human, keep))).toBe(true);
    expect(isPublicCode(await encodeCloneCode(human, 'pw', keep))).toBe(false);
    for (const bad of ['', 'dcp1.AAAA', 'DCC1.AAAA', null, undefined, 42]) expect(isPublicCode(bad)).toBe(false);
  });

  it('DCC1 만 읽는 길(decryptPayload)은 DCP1 을 format 으로 거절한다 — 옛 앱이 하는 일', async () => {
    await expect(decryptPayload(await encodePublicCode(human, keep), 'p')).rejects.toThrow(/^format$/);
  });

  it('깨진 공개 코드는 format, 캐릭터가 아니면 type', () => {
    const enc = (txt: string) => PUBLIC_CODE_PREFIX + b64(new TextEncoder().encode(txt));
    for (const bad of [PUBLIC_CODE_PREFIX, PUBLIC_CODE_PREFIX + '!!!', enc('{not json'), PUBLIC_CODE_PREFIX + b64(new Uint8Array([0xff, 0xfe]))]) {
      expect(() => readPublicPayload(bad)).toThrow(/^format$/);
    }
    for (const bad of [enc('null'), enc('7'), enc('{"t":"desk"}')]) expect(() => readPublicPayload(bad)).toThrow(/^type$/);
    expect(() => readPublicPayload('DCC1.AAAA')).toThrow(/^format$/);
  });
});

describe('불러올 JSON 검사(validatePayload) — 서버 공개 코드 검사와 같은 규칙', () => {
  const base = async () => JSON.parse(await clonePayload({ skin: 1, face: cv(PNG), blink: cv(PNG), top: '#111', bot: '#222' }, keep)) as Record<string, unknown>;
  const ok = async (patch: Record<string, unknown>) => validatePayload({ ...(await base()), ...patch }, BUCKET);

  it('clonePayload 가 만든 모양은 통과 · 빈 칸(null)도 통과', async () => {
    expect(validatePayload(await base(), BUCKET)).toBe(true);
    expect(await ok({ earPicL: OWN, earPicR: null, deskGlb: 'Z2xURg==', commGlb: null })).toBe(true);
  });

  it('캐릭터 코드가 아니거나 객체가 아니면 거절', async () => {
    for (const bad of [null, 7, 'x', [], { t: 'desk' }]) expect(validatePayload(bad, BUCKET)).toBe(false);
    expect(await ok({ t: 'desk' })).toBe(false);
  });

  it('clonePayload 가 싣지 않는 칸이 있으면 거절', async () => {
    expect(await ok({ script: 'x' })).toBe(false);
    expect(await ok({ __proto__x: 1 })).toBe(false);
    expect(await ok({ type: 'creator' })).toBe(false);
  });

  it('그림 칸(얼굴 · 깜빡임 · 동물 그림 6장)은 PNG data URL 또는 null', async () => {
    for (const k of ['face', 'blink', 'animalBody', 'animalEarPaintL', 'animalEarPaintR', 'animalBlink', 'animalEarBlinkL', 'animalEarBlinkR']) {
      expect(await ok({ [k]: 'data:image/jpeg;base64,AAAA' })).toBe(false);
      expect(await ok({ [k]: 'data:image/svg+xml;base64,AAAA' })).toBe(false);
      expect(await ok({ [k]: OWN })).toBe(false);
      expect(await ok({ [k]: PNG + '<' })).toBe(false);
      expect(await ok({ [k]: 7 })).toBe(false);
    }
    expect(await ok({ animalBody: PNG, animalBlink: null })).toBe(true);
  });

  it('귀 그림 주소는 null 또는 우리 버킷의 Storage 주소만', async () => {
    for (const bad of [
      'https://x/ear.png',
      'http://firebasestorage.googleapis.com/v0/b/' + BUCKET + '/o/a.png',
      'https://firebasestorage.googleapis.com/v0/b/other-bucket.firebasestorage.app/o/a.png',
      'https://firebasestorage.googleapis.com/v0/b/' + BUCKET + '/o/',
      'https://firebasestorage.googleapis.com/v0/b/' + BUCKET + '/o/a%2F..%2Fb.png',
      'https://firebasestorage.googleapis.com/v0/b/' + BUCKET + '/o/a%2F%2Fb.png',
      'https://firebasestorage.googleapis.com/v0/b/' + BUCKET + '/o/%E0%A4%A',
      'https://firebasestorage.googleapis.com/v0/b/' + BUCKET + '/o/' + 'a'.repeat(1000),
      PNG,
      7,
    ]) {
      expect(await ok({ earPicL: bad })).toBe(false);
      expect(await ok({ earPicR: bad })).toBe(false);
    }
    expect(await ok({ earPicL: OWN, earPicR: OWN })).toBe(true);
  });

  it('버킷을 모르면 주소가 든 코드는 하나도 받지 않는다(주소 없는 코드는 통과)', async () => {
    expect(validatePayload({ ...(await base()), earPicL: OWN })).toBe(false);
    expect(validatePayload(await base())).toBe(true);
  });

  it('파츠 그림(xf.<파츠>.pic)은 null · 우리 주소 · PNG data URL', async () => {
    expect(await ok({ xf: { hat: { pic: OWN, scale: 1 }, top: { pic: PNG }, bot: { pic: null }, x: 3 } })).toBe(true);
    expect(await ok({ xf: { hat: { pic: 'https://x/p.png' } } })).toBe(false);
    expect(await ok({ xf: { hat: { pic: 'data:image/webp;base64,AA' } } })).toBe(false);
    expect(await ok({ xf: 'hat' })).toBe(false);
  });

  it('GLB 칸(deskGlb · commGlb · 맞춤 아이템 glb)은 null 또는 base64 글 — 주소는 거절', async () => {
    for (const k of ['deskGlb', 'commGlb']) {
      expect(await ok({ [k]: OWN })).toBe(false);
      expect(await ok({ [k]: '' })).toBe(false);
      expect(await ok({ [k]: 'Z2x URg' })).toBe(false);
    }
    expect(await ok({ customItems: { c1: { name: '컵', glb: 'Z2xURg==' }, c2: { name: '빈', glb: null } } })).toBe(true);
    expect(await ok({ customItems: [{ n: 'c' }, { glb: 'Z2xURg==' }] })).toBe(true);
    expect(await ok({ customItems: { c1: { glb: OWN } } })).toBe(false);
    expect(await ok({ customItems: [{ glb: 'https://x/a.glb' }] })).toBe(false);
    expect(await ok({ customItems: 'x' })).toBe(false);
  });

  it('decodeCloneCode 는 DCC1 · DCP1 둘 다 검사하고 어기면 invalid', async () => {
    const evil = { skin: 1, face: cv(PNG), blink: cv(PNG), top: 't', bot: 'b', earPicL: 'https://x/track.png' };
    await expect(decodeCloneCode(await encodePublicCode(evil, keep), '', own)).rejects.toThrow(/^invalid$/);
    await expect(decodeCloneCode(await encodeCloneCode(evil, 'pw', keep), 'pw', own)).rejects.toThrow(/^invalid$/);
    const extra = PUBLIC_CODE_PREFIX + b64(new TextEncoder().encode(JSON.stringify({ ...(await base()), onload: 'x' })));
    await expect(decodeCloneCode(extra, '', own)).rejects.toThrow(/^invalid$/);
  });
});

describe('base64', () => {
  it('바이트를 그대로 오간다(0 · 255 · 빈 값)', () => {
    for (const bytes of [[], [0], [255, 0, 128], Array.from({ length: 300 }, (_, i) => i % 256)]) {
      const u = new Uint8Array(bytes);
      expect(Array.from(unb64(b64(u)))).toEqual(bytes);
      expect(b64(u.buffer)).toBe(b64(u));
    }
  });
});
