/* 🔐 캐릭터 복제 코드 DCC1 — 'DCC1.' + base64(salt 16 · iv 12 · AES-GCM 암호문). 열쇠는 비밀번호에서 PBKDF2(SHA-256 · 150000회).
   ⚠️ 읽기 호환을 늘 지킨다 — 앱에서 만든 옛 코드를 새 코어가 읽어야 한다(tests/fixtures/dcc1-*.json).
   ⚠️ 앱 몫 칸(책상 · 아이템 · 커미션)은 해석하지 않고 그대로 싣고 되살린다 — 지우면 앱 저장본의 책상 · 커미션이 사라진다(#430 4절).
   그림 다루기(얼굴 캔버스 → 주소 · 주소 → 캔버스 · 동물 그림 줄이기)는 부르는 쪽이 한다. */

export const CLONE_CODE_PREFIX = 'DCC1.';
/** 동물 그림 6장을 이 크기로 줄여 싣는다. 얼굴 · 깜빡임은 크기 없이 그려지므로 줄이면 안 된다. */
export const CLONE_TEX_SIZE = 256;
const KDF_ITERATIONS = 150000;
const SALT_LEN = 16;
const IV_LEN = 12;

/** 캔버스처럼 PNG 주소를 내줄 수 있는 것 — 얼굴 · 깜빡임 그림. */
export interface DataUrlSource {
  toDataURL(type: 'image/png'): string;
}

/** 복제 코드에 싣는 캐릭터 — 앱 def 의 칸 이름 그대로. 모르는 칸은 싣지 않는다. */
export interface CloneDefIn {
  skin?: number;
  face: DataUrlSource;
  blink: DataUrlSource;
  top?: unknown;
  bot?: unknown;
  [field: string]: unknown;
}

/** 코드에서 되살린 캐릭터 — 얼굴 · 깜빡임은 PNG 주소(부르는 쪽이 캔버스로 그린다). */
export interface CloneDefOut {
  type: 'creator';
  skin: number;
  face: string;
  blink: string;
  top: unknown;
  bot: unknown;
  [field: string]: unknown;
}

export interface EncodeOptions {
  /** dataURL 그림을 size×size 로 줄인다. 실패하면 원본을 돌려준다. dataURL 이 아니면 그대로 · 없으면 null. */
  shrinkDataUrl(url: unknown, size: number): Promise<string | null>;
}

export function b64(buf: ArrayBuffer | Uint8Array): string {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i] as number);
  return btoa(s);
}

export function unb64(str: string): Uint8Array {
  const s = atob(str);
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
}

export async function deriveKey(pass: string, salt: Uint8Array): Promise<CryptoKey> {
  const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: KDF_ITERATIONS, hash: 'SHA-256' },
    km,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

const ANIMAL_TEX = ['animalBody', 'animalEarPaintL', 'animalEarPaintR', 'animalBlink', 'animalEarBlinkL', 'animalEarBlinkR'] as const;
/** 사람 귀 그림은 주소만 — dataURL 은 코드가 너무 커진다. */
const urlOnly = (v: unknown): string | null => (typeof v === 'string' && !v.startsWith('data:') ? v : null);

/** def → 코드에 싣는 JSON 글. 칸 순서는 앱이 만들던 그대로다. */
export async function clonePayload(def: CloneDefIn, opts: EncodeOptions): Promise<string> {
  const tex = def.animal
    ? await Promise.all(ANIMAL_TEX.map((k) => opts.shrinkDataUrl(def[k], CLONE_TEX_SIZE)))
    : ANIMAL_TEX.map(() => null);
  const or = <T>(v: unknown, d: T) => v || d;
  return JSON.stringify({
    t: 'creator', skin: or(def.skin, 0), top: def.top, bot: def.bot, xf: or(def.xf, null), decor: or(def.decor, null),
    deskColor: or(def.deskColor, null), deskItems: or(def.deskItems, null), deskGlb: or(def.deskGlb, null),
    deskCatalogId: or(def.deskCatalogId, null), deskScale: or(def.deskScale, null), deskPos: or(def.deskPos, null),
    customItems: or(def.customItems, null), isCommission: or(def.isCommission, false), commName: or(def.commName, null), commGlb: or(def.commGlb, null),
    animal: or(def.animal, false), animalFace: or(def.animalFace, 0), animalScl: or(def.animalScl, null),
    animalEarL: or(def.animalEarL, null), animalEarR: or(def.animalEarR, null), animalEarAdj: or(def.animalEarAdj, null),
    animalBody: tex[0], animalEarPaintL: tex[1], animalEarPaintR: tex[2], animalBlink: tex[3], animalEarBlinkL: tex[4], animalEarBlinkR: tex[5],
    // 켰을 때만 싣는다 — 안 켠 캐릭터의 코드는 예전과 글자까지 같다
    ...(def.animal && def.animalEarStill === true ? { animalEarStill: true } : {}),
    earL: or(def.earL, null), earR: or(def.earR, null), earAdj: or(def.earAdj, null), earPicL: urlOnly(def.earPicL), earPicR: urlOnly(def.earPicR),
    face: def.face.toDataURL('image/png'), blink: def.blink.toDataURL('image/png'),
  });
}

export async function encryptPayload(payload: string, pass: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_LEN));
  const iv = crypto.getRandomValues(new Uint8Array(IV_LEN));
  const key = await deriveKey(pass, salt);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(payload)));
  const blob = new Uint8Array(SALT_LEN + IV_LEN + ct.length);
  blob.set(salt, 0);
  blob.set(iv, SALT_LEN);
  blob.set(ct, SALT_LEN + IV_LEN);
  return CLONE_CODE_PREFIX + b64(blob);
}

export async function encodeCloneCode(def: CloneDefIn, pass: string, opts: EncodeOptions): Promise<string> {
  return encryptPayload(await clonePayload(def, opts), pass);
}

/** 코드 → 실어 보낸 JSON. 'format'(DCC1 이 아님) · 'type'(캐릭터 코드가 아님) 오류 글은 앱이 그대로 가려 안내한다. */
export async function decryptPayload(code: unknown, pass: string): Promise<Record<string, unknown>> {
  if (typeof code !== 'string' || !code.startsWith(CLONE_CODE_PREFIX)) throw new Error('format');
  const blob = unb64(code.slice(CLONE_CODE_PREFIX.length).replace(/\s+/g, ''));
  const salt = blob.slice(0, SALT_LEN);
  const iv = blob.slice(SALT_LEN, SALT_LEN + IV_LEN);
  const ct = blob.slice(SALT_LEN + IV_LEN);
  const key = await deriveKey(pass, salt);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
  const o = JSON.parse(new TextDecoder().decode(pt)) as Record<string, unknown>;
  if (o.t !== 'creator') throw new Error('type');
  return o;
}

const DESK_FIELDS = ['xf', 'decor', 'deskColor', 'deskItems', 'deskGlb', 'deskCatalogId', 'deskScale', 'deskPos', 'customItems'] as const;
const EAR_FIELDS = ['earL', 'earR', 'earAdj', 'earPicL', 'earPicR'] as const;

/** 실어 보낸 JSON → def. 옛 코드에 없는 칸은 만들지 않는다(앱이 예전에 되살리던 모양 그대로). */
export function defFromPayload(o: Record<string, unknown>): CloneDefOut {
  const d: CloneDefOut = { type: 'creator', skin: (o.skin as number) || 0, face: o.face as string, blink: o.blink as string, top: o.top, bot: o.bot };
  for (const k of DESK_FIELDS) if (o[k]) d[k] = o[k];
  if (o.isCommission) {
    d.isCommission = true;
    d.commName = o.commName || null;
    d.commGlb = o.commGlb || null;
  }
  if (!o.animal) {
    for (const k of EAR_FIELDS) if (o[k]) d[k] = o[k];
  } else {
    d.animal = true;
    d.animalFace = o.animalFace || 0;
    for (const k of ['animalScl', 'animalEarL', 'animalEarR', 'animalEarAdj', 'animalBody', 'animalEarPaintL', 'animalEarPaintR', 'animalBlink'] as const) d[k] = o[k] || null;
    if (o.animalEarStill === true) d.animalEarStill = true;
    // 감은눈 귀는 옛 코드에 없다 — 표정 귀로 채워 예전과 같은 모양을 유지한다.
    d.animalEarBlinkL = o.animalEarBlinkL || o.animalEarPaintL || null;
    d.animalEarBlinkR = o.animalEarBlinkR || o.animalEarPaintR || null;
  }
  return d;
}

/* 🔓 공개 코드 DCP1 — 'DCP1.' + base64(UTF-8 JSON). 비밀번호 없이 누구나 읽는다(만든 사람이 비밀번호를 걸지 않기로 고른 코드).
   싣는 칸은 DCC1 과 같은 clonePayload — 잠금만 없다. DCP1 을 모르는 옛 앱(0.14 이하)은 'format' 으로 거절한다. */
export const PUBLIC_CODE_PREFIX = 'DCP1.';

/** 머리가 DCP1 인가 — 불러오기 창이 비밀번호 칸을 숨길지 정할 때 쓴다. */
export function isPublicCode(code: unknown): boolean {
  return typeof code === 'string' && code.startsWith(PUBLIC_CODE_PREFIX);
}

export async function encodePublicCode(def: CloneDefIn, opts: EncodeOptions): Promise<string> {
  return PUBLIC_CODE_PREFIX + b64(new TextEncoder().encode(await clonePayload(def, opts)));
}

/** 공개 코드 → 실어 보낸 JSON. 머리가 아니거나 base64 · JSON 이 깨졌으면 'format', 캐릭터 코드가 아니면 'type'(DCC1 과 같은 오류 글). */
export function readPublicPayload(code: unknown): Record<string, unknown> {
  if (!isPublicCode(code)) throw new Error('format');
  let o: Record<string, unknown>;
  try {
    const body = (code as string).slice(PUBLIC_CODE_PREFIX.length).replace(/\s+/g, '');
    o = JSON.parse(new TextDecoder().decode(unb64(body))) as Record<string, unknown>;
  } catch {
    throw new Error('format');
  }
  if (!o || typeof o !== 'object' || o.t !== 'creator') throw new Error('type');
  return o;
}

/* 🛡️ 실어 온 JSON 검사 — 서버(공개 코드 갤러리)와 같은 규칙. 코드는 남이 만들어 건넨 글이라 믿지 않는다.
   clonePayload 가 싣는 칸만 · 그림 칸은 PNG data URL 또는 null · 귀 그림 주소는 null 또는 우리 Storage 버킷 다운로드 URL ·
   파츠 그림(xf.<파츠>.pic)은 그 둘에 더해 PNG data URL · GLB 칸(deskGlb · commGlb · 맞춤 아이템 glb)은 null 또는 base64 글.
   ⚠️ clonePayload 에 칸을 더하면 PAYLOAD_KEYS 와 서버 규칙도 같이 고친다. */
const PAYLOAD_KEYS: ReadonlySet<string> = new Set([
  't', 'skin', 'top', 'bot', 'xf', 'decor', 'deskColor', 'deskItems', 'deskGlb', 'deskCatalogId', 'deskScale', 'deskPos',
  'customItems', 'isCommission', 'commName', 'commGlb', 'animal', 'animalFace', 'animalScl', 'animalEarL', 'animalEarR',
  'animalEarAdj', 'animalBody', 'animalEarPaintL', 'animalEarPaintR', 'animalBlink', 'animalEarBlinkL', 'animalEarBlinkR', 'animalEarStill',
  'earL', 'earR', 'earAdj', 'earPicL', 'earPicR', 'face', 'blink',
]);
const IMAGE_KEYS = ['face', 'blink', ...ANIMAL_TEX] as const;
const URL_KEYS = ['earPicL', 'earPicR'] as const;
const GLB_KEYS = ['deskGlb', 'commGlb'] as const;
const PNG_DATA = 'data:image/png;base64,';
const BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/;
const STORAGE_HOST = 'https://firebasestorage.googleapis.com/v0/b/';
const MAX_URL = 1000;

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isPngDataOrNull = (v: unknown) => v === null || v === undefined || (typeof v === 'string' && v.startsWith(PNG_DATA) && BASE64_RE.test(v.slice(PNG_DATA.length)));
const isBase64OrNull = (v: unknown) => v === null || v === undefined || (typeof v === 'string' && v.length > 0 && BASE64_RE.test(v));

/** null 이거나 우리 버킷(bucket)의 Storage 다운로드 URL — 경로에 빈 칸 · . · .. 이 없다. bucket 이 없으면 주소는 하나도 받지 않는다. */
function isOwnUrlOrNull(v: unknown, bucket: string | undefined): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v !== 'string' || v.length > MAX_URL || !bucket) return false;
  const prefix = STORAGE_HOST + bucket + '/o/';
  if (!v.startsWith(prefix)) return false;
  let path: string;
  try {
    path = decodeURIComponent(v.slice(prefix.length).split('?')[0] as string);
  } catch {
    return false;
  }
  return path.length > 0 && path.split('/').every((seg) => seg !== '' && seg !== '.' && seg !== '..');
}

function partPicsOk(xf: unknown, bucket: string | undefined): boolean {
  if (xf === null || xf === undefined) return true;
  if (!isPlain(xf)) return false;
  return Object.values(xf).every((part) => !isPlain(part) || isPngDataOrNull(part.pic) || isOwnUrlOrNull(part.pic, bucket));
}

function customGlbsOk(items: unknown): boolean {
  if (items === null || items === undefined) return true;
  const list = Array.isArray(items) ? items : isPlain(items) ? Object.values(items) : null;
  if (!list) return false;
  return list.every((it) => !isPlain(it) || isBase64OrNull(it.glb));
}

/** 실어 온 JSON 이 clonePayload 가 만드는 모양인가 — 서버 공개 코드 검사와 같은 규칙. bucket = 이 앱 · 웹의 Storage 버킷. */
export function validatePayload(o: unknown, bucket?: string): boolean {
  if (!isPlain(o) || o.t !== 'creator') return false;
  if (!Object.keys(o).every((k) => PAYLOAD_KEYS.has(k))) return false;
  if (!IMAGE_KEYS.every((k) => isPngDataOrNull(o[k]))) return false;
  if (!URL_KEYS.every((k) => isOwnUrlOrNull(o[k], bucket))) return false;
  if (!partPicsOk(o.xf, bucket)) return false;
  if (!GLB_KEYS.every((k) => isBase64OrNull(o[k]))) return false;
  return customGlbsOk(o.customItems);
}

export interface DecodeOptions {
  /** 이 앱 · 웹의 Storage 버킷 — 귀 · 파츠 그림 주소는 이 버킷 것만 받는다. 없으면 주소가 든 코드는 'invalid'. */
  bucket?: string;
}

/** 코드 → def. 머리로 가른다 — DCP1 은 비밀번호를 보지 않고, DCC1 은 비밀번호로 푼다.
    푼 JSON 이 validatePayload 를 어기면 'invalid'(앱이 «코드에 이상한 값이 있어 불러오지 않았어요» 로 가려 안내한다). */
export async function decodeCloneCode(code: unknown, pass: string, opts?: DecodeOptions): Promise<CloneDefOut> {
  const o = isPublicCode(code) ? readPublicPayload(code) : await decryptPayload(code, pass);
  if (!validatePayload(o, opts?.bucket)) throw new Error('invalid');
  return defFromPayload(o);
}
