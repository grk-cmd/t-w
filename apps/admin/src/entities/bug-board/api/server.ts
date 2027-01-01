// API 판 — 목록 `GET /v2/bugs?filter=open|all|notices|suggest&cursor&limit`(관리자는 limit 1~100 · 최신순 키셋 · 첫 쪽 `total`),
// 글 열기 `GET /v2/bugs/{number}`(글 · 댓글 · `version` · `lastAnswerAt`). 번호 `B-MMDD-n` 이 글의 id 다.
// 서버가 한 쪽씩 주고(공지도 같다) 이어 받기 · 쪽 넘기기는 화면의 `useKeysetPaging` 이 한다.
// 거르기 · 세기(미해결 · 건의 · 공지 · 전체 수 · 답변 수)는 서버가 한다. 서버가 원본이라 사본 지연도 날짜 순번 세기도 없다.
import {
  ApiError,
  perApi,
  portCall,
  PortError,
  wireArray,
  wireBool,
  wireError,
  wireNullableNumber,
  wireNullableString,
  wireNumber,
  wireObject,
  wireOmittable,
  wireString,
  wireTime,
  type Api,
} from '@/shared/api';
import type { KeysetPage } from '@/shared/lib';
import type {
  BoardEntry,
  BugAnswer,
  BugContent,
  BugFilter,
  BugItem,
  BugLog,
  BugLogKind,
  BugSignal,
  BugStatus,
  BugVis,
} from '../model/bugBoard';
import type { BugBoardKeysetPort, BugPost } from './port';

const BUGS = '/v2/bugs';
const NOT_FOUND = 'BUG_NOT_FOUND';

const FILTERS: Record<BugFilter, string> = {
  open: 'open',
  suggest: 'suggest',
  all: 'all',
  notice: 'notices',
};
const VISIBILITY: Record<string, BugVis> = { PUBLIC: 'pub', PRIVATE: 'prv' };
const STATUS: Record<string, BugStatus> = {
  NEW: 'new',
  CHECKING: 'checking',
  REVIEW: 'review',
  FIXED: 'fixed',
  NOREPRO: 'norepro',
  UNFIXED: 'unfixed',
};
const LOG_KIND: Record<string, BugLogKind> = { diag: 'diag', error: 'error' };
const SIGNAL: Record<string, BugSignal> = { WAITING: 'waiting', WORKING: 'working', DONE: 'done' };
const CATEGORY: Record<string, string> = {
  BUG: 'bug',
  UI: 'ui',
  ROOM: 'room',
  CHAT: 'chat',
  MYHOME: 'myhome',
  SUGGEST: 'suggest',
  ETC: 'etc',
};

/** 이름 표에서 찾는다 — 모르는 이름이면 짐작으로 채우지 않고 던진다. */
function named<T>(table: Record<string, T>, value: unknown, what: string): T {
  const key = wireString(value, what);
  if (!Object.hasOwn(table, key)) throw wireError(what, Object.keys(table).join(' · '));
  return table[key];
}

/** 비공개 글 · 익명으로 올린 공개 글은 목록 칸 이름이 «익명», 서버가 준 이름은 닉네임 칸. */
const names = (hidden: boolean, name: string | null) =>
  hidden ? { name: '익명', ...(name !== null ? { nick: name } : {}) } : { name };

/** 글 한 줄 · 상세가 같이 가진 칸. `lastAnswerAt` · `lastAuthorReplyAt` 의 null 만 문서가 약속한 «없음». */
function toBase(o: Record<string, unknown>): BugItem {
  const number = wireString(o.number, '제보의 number');
  const what = (field: string) => `제보 ${number} 의 ${field}`;
  const author = wireObject(o.author, what('author'));
  const vis = named(VISIBILITY, o.visibility, what('visibility'));
  const code = wireNullableString(author.userCode, what('author.userCode'));
  const anon = wireOmittable(o, 'postedAnonymously', (v) => wireBool(v, what('postedAnonymously'))) ?? false;
  const lastAnswerAt = wireNullableString(o.lastAnswerAt, what('lastAnswerAt'));
  const lastAuthorReplyAt = wireNullableString(o.lastAuthorReplyAt, what('lastAuthorReplyAt'));
  return {
    id: number,
    no: number,
    vis,
    status: named(STATUS, o.status, what('status')),
    cat: named(CATEGORY, o.category, what('category')),
    // 비공개 글 · 익명 공개 글은 «익명 (닉네임)» 으로 보인다 — 서버가 관리자에게 주는 이름은 닉네임 칸에.
    ...names(vis === 'prv' || anon, wireNullableString(author.name, what('author.name'))),
    ...(code !== null ? { code } : {}),
    ts: wireTime(o.createdAt, what('createdAt')),
    notice: wireBool(o.notice, what('notice')),
    byAdmin: wireBool(o.byAdmin, what('byAdmin')),
    title: wireString(o.title, what('title')),
    likeN: wireNumber(o.likeCount, what('likeCount')),
    ...(lastAnswerAt !== null
      ? { lastReplyTs: wireTime(lastAnswerAt, what('lastAnswerAt')), lastReplyAt: lastAnswerAt }
      : {}),
    ...(lastAuthorReplyAt !== null
      ? { userReplyTs: wireTime(lastAuthorReplyAt, what('lastAuthorReplyAt')) }
      : {}),
    server: true,
  };
}

/** 목록 한 줄. */
export function toBugSummary(w: unknown): BugItem {
  const o = wireObject(w, '제보 줄');
  return { ...toBase(o), ansN: wireNumber(o.answerCount, `제보 ${String(o.number)} 의 answerCount`) };
}

/** 사진 주소 — https 만 받는다(새 탭으로 여는 링크라 다른 scheme 은 약속과 다른 응답). */
function toImageUrl(w: unknown, what: string): string {
  const url = wireString(wireObject(w, what).url, `${what}.url`);
  let ok = false;
  try {
    ok = new URL(url).protocol === 'https:';
  } catch {
    ok = false;
  }
  if (!ok) throw wireError(`${what}.url`, 'https 주소');
  return url;
}

/**
 * 글쓴이 답글의 사진 — 관리자에게는 주소(`images: [{ url }]`)를 준다. 사진이 없으면 칸이 없거나 빈 배열,
 * 보관이 끝나 지웠으면 `imagesExpired: true`(없으면 지우지 않음).
 */
function toReplyImages(o: Record<string, unknown>, what: (field: string) => string) {
  const images = (wireOmittable(o, 'images', (v) => wireArray(v, what('images'))) ?? []).map((v, i) =>
    toImageUrl(v, what(`images[${i}]`)),
  );
  const expired = wireOmittable(o, 'imagesExpired', (v) => wireBool(v, what('imagesExpired'))) ?? false;
  return {
    ...(images.length ? { images } : {}),
    ...(expired ? { imagesExpired: true as const } : {}),
  };
}

/** 글쓴이 답글의 기록 — 운영자에게만 온다. 없으면 칸이 없거나 빈 배열. */
function toReplyLogs(o: Record<string, unknown>, what: (field: string) => string) {
  const logs = (wireOmittable(o, 'logs', (v) => wireArray(v, what('logs'))) ?? []).map((v, i): BugLog => {
    const at = (field: string) => what(`logs[${i}].${field}`);
    const log = wireObject(v, what(`logs[${i}]`));
    return {
      id: wireString(log.logId, at('logId')),
      kind: named(LOG_KIND, log.kind, at('kind')),
      size: wireNumber(log.size, at('size')),
      ts: wireTime(log.createdAt, at('createdAt')),
      from: wireTime(log.coversFrom, at('coversFrom')),
      to: wireTime(log.coversTo, at('coversTo')),
    };
  });
  return logs.length ? { logs } : {};
}

/** 댓글 한 줄 — 운영자 답변은 공개 범위가 있고, 글쓴이 답글은 글의 공개 범위를 따라 칸이 없다. */
function toAnswer(w: unknown, post: string, vis: BugVis): BugAnswer {
  const o = wireObject(w, `제보 ${post} 의 댓글`);
  const id = wireString(o.id, `제보 ${post} 댓글의 id`);
  const what = (field: string) => `제보 ${post} 댓글 ${id} 의 ${field}`;
  const kind = wireString(o.kind, what('kind'));
  const kakao = wireNullableString(o.kakaoLink, what('kakaoLink'));
  const after = wireNullableString(o.statusAfter, what('statusAfter'));
  const common = { id, text: wireString(o.text, what('text')), ts: wireTime(o.createdAt, what('createdAt')) };
  if (kind === 'ADMIN_ANSWER') {
    return {
      ...common,
      vis: named(VISIBILITY, o.visibility, what('visibility')),
      ...(kakao !== null ? { kakao } : {}),
      // 서버가 아직 askImages 를 보내지 않는다 — 칸이 없으면 «사진 요청 안 함»(images 와 같은 규칙)
      ...((wireOmittable(o, 'askImages', (v) => wireBool(v, what('askImages'))) ?? false)
        ? { askImages: true as const }
        : {}),
      ...((wireOmittable(o, 'askLogs', (v) => wireBool(v, what('askLogs'))) ?? false)
        ? { askLogs: true as const }
        : {}),
    };
  }
  if (kind === 'AUTHOR_REPLY') {
    return {
      ...common,
      vis,
      byAuthor: true,
      ...(after !== null ? { st: named(STATUS, after, what('statusAfter')) } : {}),
      ...toReplyImages(o, what),
      ...toReplyLogs(o, what),
    };
  }
  throw wireError(what('kind'), 'ADMIN_ANSWER · AUTHOR_REPLY');
}

/** 📋 현황판 칸 — null 은 아직 안 올린 제보. */
function toBoard(w: unknown, post: string): BoardEntry | null {
  if (w === null) return null;
  const what = (field: string) => `제보 ${post} 현황판의 ${field}`;
  const o = wireObject(w, `제보 ${post} 의 현황판`);
  return {
    title: wireString(o.title, what('title')),
    body: wireString(o.body, what('body')),
    signal: named(SIGNAL, o.signal, what('signal')),
    postedAt: wireTime(o.postedAt, what('postedAt')),
    version: wireNumber(o.version, what('version')),
  };
}

/** 상세 — 글 줄 + 내용 + 댓글. 글 번호(`version`)를 줄에 싣는다. */
export function toBugPost(w: unknown): BugPost {
  const o = wireObject(w, '제보 상세');
  const base = toBase(o);
  const what = (field: string) => `제보 ${base.id} 의 ${field}`;
  const answers = wireArray(o.comments, what('comments')).map((c) => toAnswer(c, base.id, base.vis));
  const env = wireNullableString(o.env, what('env'));
  const logsConsent = wireOmittable(o, 'logsConsent', (v) => wireBool(v, what('logsConsent')));
  const content: BugContent = {
    title: base.title ?? '',
    body: wireString(o.body, what('body')),
    ...(env !== null ? { env } : {}),
  };
  return {
    item: {
      ...base,
      version: wireNumber(o.version, what('version')),
      ansN: wireNumber(o.answerCount, what('answerCount')),
      ...(logsConsent !== null ? { logsConsent } : {}),
    },
    content,
    answers,
    // 서버가 아직 board 를 보내지 않는다(#1498) — 칸이 없으면 «안 올림»(null)과 섞지 않고 비워 둔다
    ...('board' in o ? { board: toBoard(o.board, base.id) } : {}),
  };
}

function build(api: Api | null): BugBoardKeysetPort {
  /** 글 하나 — 없는 글(404 `BUG_NOT_FOUND`)은 null. */
  const detail = (id: string): Promise<BugPost | null> =>
    portCall(
      api,
      async (a) => {
        try {
          return toBugPost(await a.get<unknown>(`${BUGS}/${encodeURIComponent(id)}`));
        } catch (error) {
          if (error instanceof ApiError && error.status === 404 && error.code === NOT_FOUND) return null;
          throw error;
        }
      },
      '제보를 불러오지 못했어요',
    );

  return {
    kind: 'keyset',

    page: (filter, cursor, limit) =>
      portCall(
        api,
        async (a): Promise<KeysetPage<BugItem>> => {
          const page = wireObject(
            await a.get<unknown>(BUGS, { filter: FILTERS[filter], cursor, limit }),
            '제보 쪽',
          );
          return {
            items: wireArray(page.items, '제보 쪽의 items').map(toBugSummary),
            nextCursor: wireNullableString(page.nextCursor, '제보 쪽의 nextCursor'),
            // `total` 은 첫 쪽에만 오고 다음 쪽은 null.
            total:
              cursor === undefined
                ? wireNumber(page.total, '제보 첫 쪽의 total')
                : wireNullableNumber(page.total, '제보 쪽의 total'),
          };
        },
        '제보 목록을 불러오지 못했어요',
      ),

    item: async (id) => (await detail(id))?.item ?? null,
    post: detail,

    // 서버는 비공개 글 제목도 목록 · 상세에 준다 — 상세에서 읽는다.
    prvTitle: async (item) => {
      const post = await detail(item.id);
      if (!post?.content) throw new PortError('notFound', '지워진 글이에요', NOT_FOUND);
      return post.content.title;
    },

    // 서버가 모든 글에 고정 번호를 줘서 날짜 순번을 셀 글이 없다.
    dayOrder: async () => {
      throw new PortError('invalid', '서버가 번호를 주는 판이라 날짜 순번을 세지 않아요');
    },
  };
}

/** `api` 마다 하나 — 상태가 없다. */
export const createServerBugBoardPort = perApi(build);
