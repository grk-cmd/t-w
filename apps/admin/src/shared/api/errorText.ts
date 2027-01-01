import { ApiError } from './api';

/** 다른 곳에서 먼저 고쳤을 때 모든 화면이 같은 말을 쓴다. */
export const CONFLICT_TEXT = '다른 곳에서 바꾼 내용을 받아왔어요';

/**
 * 서버 오류 `code` → 화면 문구. 이 표 한 곳만 — 화면마다 문구를 다시 쓰지 않는다.
 * 모르는 `code` 는 서버가 준 `message` 를 그대로 보인다(`apiErrorText`).
 */
export const API_ERROR_TEXT: Readonly<Record<string, string>> = {
  AUTH_REQUIRED: '로그인이 풀렸어요 — 다시 로그인해 주세요',
  ACCESS_DENIED: '관리자 계정이 아니에요',
  CONCURRENT_UPDATE: CONFLICT_TEXT,
  // 설정
  OPS_UNKNOWN_KEY: '서버가 모르는 설정이에요',
  // OPS_INVALID_VALUE 는 표에 두지 않는다: 서버 message 가 틀린 field 이름과 범위를 알려 준다(«값 은 1~100»)
  OPS_VERSION_ABOVE_LATEST: '공개된 최신 릴리스보다 높아요',
  OPS_RELEASES_UNAVAILABLE: '릴리스 목록을 읽지 못해 저장을 막았어요',
  // 공지 · 방
  NOTICE_NOT_FOUND: '이미 내려갔어요',
  NOTICE_TOO_MANY_PINNED: '고정은 20개까지예요',
  NOTICE_TOO_MANY_SLIDES: '슬라이드는 3장까지예요',
  NOTICE_INVALID_URL: '주소가 올바르지 않아요',
  ROOM_REALTIME_UNAVAILABLE: '방 서버에 닿지 못했어요',
  // 사용자
  USER_NOT_FOUND: '없는 사용자예요',
  USER_NO_PASSWORD_LOGIN: '구글 로그인만 쓰는 계정이에요',
  USER_ADMIN_TARGET: '관리자 계정은 지울 수 없어요',
  USER_AUTH_UNAVAILABLE: '로그인 서버에 닿지 못했어요 — 잠시 뒤 다시 해 주세요',
  USER_REAUTH_REQUIRED: '로그인이 오래돼서 막았어요 — 다시 로그인한 뒤 해 주세요',
  // 라이선스
  LICENSE_SECRET_ROOM_CODE_TAKEN: '이미 쓰고 있는 시크릿룸 코드예요',
  LICENSE_SECRET_ROOM_NOT_FOUND: '없는 시크릿룸이에요',
  LICENSE_SECRET_ROOM_ENDED: '이미 끝난 시크릿룸이에요',
  LICENSE_SECRET_ROOM_CODE_EXHAUSTED: '빈 시크릿룸 코드를 찾지 못했어요 — 다시 시도해 주세요',
  LICENSE_NOT_FOUND: '없는 키예요',
  LICENSE_NOT_REVOKED: '회수된 키만 지울 수 있어요',
  LICENSE_ALREADY_HAVE: '이미 유효한 키가 있어요',
  LICENSE_GRANT_DUPLICATE: '같은 사람이 이 발급에 두 번 들어 있어요',
  LICENSE_REQUEST_NOT_FOUND: '이미 처리된 요청이에요',
  // 서버가 처리기 없는 주소에 주는 일반 코드 — «없음» 이 아니라 서버 판이 맞지 않는 것
  NOT_FOUND: '서버가 이 주소를 몰라요 — 서버 판을 확인해 주세요',
  // 초대장
  INVITE_NOT_FOUND: '없는 초대 코드예요 — 목록을 새로고침해 주세요',
  INVITE_MAX_BELOW_USED: '이미 쓴 수보다 인원 상한을 낮출 수 없어요',
  // 신고 · 제보
  REPORT_IMAGE_CHANGED: '그 사이 그림이 바뀌었어요',
  BUG_NOT_FOUND: '지워진 글이에요',
  BUG_ANSWER_CONFLICT: '다른 관리자가 먼저 답했어요',
  BUG_LOG_NOT_FOUND: '이미 지워진 기록이에요. 해결된 글이거나 글쓴이가 동의를 거뒀어요',
  STORAGE_UNAVAILABLE: '파일 저장소에 닿지 못했어요. 잠시 뒤 다시 해 주세요',
  // 카탈로그
  CATALOG_INVALID_ITEM: '항목 값이 올바르지 않아요',
  CATALOG_ITEM_NOT_FOUND: '없는 물건이에요',
  // 옛 서버(진열된 항목 삭제를 받기 전)는 초안이 아닌 줄의 DELETE 를 이 코드로 거절한다
  CATALOG_NOT_DRAFT: '초안이 아니라서 지우지 않았어요. 서버를 먼저 올려야 해요',
  CATALOG_NOT_ARCHIVED: '단종된 항목이 아니에요. 목록을 새로고침해 주세요',
  CATALOG_ITEM_OWNED: '가진 사람이 있어서 지울 수 없어요. 단종을 쓰세요',
  CATALOG_MODEL_FULL: '이 모델에 더 둘 수 없어요',
};

/** 오류 → 화면 문구. 표에 있으면 그 문구, 서버 오류인데 표에 없으면 서버 `message`, 그 밖은 `fallback`. */
export function apiErrorText(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  return API_ERROR_TEXT[error.code] ?? (error.kind === 'unavailable' ? fallback : error.message || fallback);
}

/** 줄마다 결과가 오는 묶음 · 발급의 줄 실패 `code` → 화면 문구. 줄에는 서버 `message` 가 없어, 표에 없으면 모르는 까닭이라고 알리고 문의에 쓸 `code` 를 붙인다. */
export const rowCodeText = (code: string): string => API_ERROR_TEXT[code] ?? `알 수 없는 까닭: ${code}`;
