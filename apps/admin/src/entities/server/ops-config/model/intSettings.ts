// 정수 설정 키: 서버 키 표(SettingKey)의 `Number`(정수 하나) · `Numbers`(이름 붙은 정수 field) 키를 한 모양으로 읽는다.
// 범위는 여기 두지 않는다. 서버만 알고, 틀리면 서버 오류 message(OPS_INVALID_VALUE)가 field 이름과 범위를 알려 준다.
// 이름표가 없는 키 · field 도 서버 이름 그대로 보인다(서버에 키가 생기면 이름표를 더하기 전에도 고칠 수 있다).
import type { OpsSetting } from '@/shared/api';

/** 정수 field 하나. 정수 하나짜리 키는 이름이 `value` 인 field 하나다. */
export interface IntSettingField {
  name: string;
  label: string;
  unit: string;
  value: number;
  def: number;
}

export interface IntSetting {
  key: string;
  label: string;
  /** 정수 하나짜리 키(`Number`): 저장 값이 객체가 아니라 숫자 하나다. */
  single: boolean;
  fields: readonly IntSettingField[];
  /** 서버를 다시 띄워야 먹는 키(`appliesOn: restart`). */
  restart: boolean;
  version: number;
}

/** 키 이름표: 정수 하나짜리 키는 `unit`, field 가 여럿인 키는 `fields`(field 이름 → [이름표, 단위]). */
/**
 * 기본값과 다른 field 가 있나. 서버 `value` 는 늘 지금 먹는 값이라 «저장한 값이 있나» 는 알 수 없다.
 * 화면은 기본값과 견줘 «기본값과 다름 / 기본값 그대로» 를 보이고, 되돌리기도 다를 때만 연다.
 */
export const differsFromDefault = (s: IntSetting): boolean => s.fields.some((f) => f.value !== f.def);

export interface IntKeyLabel {
  label: string;
  unit?: string;
  fields?: Readonly<Record<string, readonly [label: string, unit: string]>>;
}

/** 서버 키 표의 정수 키 이름표. 없는 키 · field 는 서버 이름 그대로 보인다. */
export const INT_KEY_LABELS: Readonly<Record<string, IntKeyLabel>> = {
  'schedule.spanMaxDays': { label: '일정 하나의 최대 길이', unit: '일' },
  'schedule.queryMaxDays': { label: '일정 기간 읽기 최대 폭', unit: '일' },
  'schedule.pageMax': { label: '일정 기간 읽기 한 쪽 최대 줄', unit: '줄' },
  'schedule.ddayMax': { label: '디데이 최대 수', unit: '개' },
  'social.friendMax': { label: '친구 최대 수', unit: '명' },
  'gift.limits': {
    label: '선물 한도',
    fields: {
      recipientCap: ['받는 사람 집에 나와 있는 선물 상한', '개'],
      boxKeep: ['선물함에 남기는 수', '개'],
      starMax: ['별표 상한', '개'],
      sentKeep: ['보낸 기록 남기는 수', '개'],
    },
  },
  'guestbook.limits': {
    label: '방명록 한도',
    fields: { keep: ['홈마다 남기는 글', '개'], clapImageMaxKb: ['박수 그림 최대 크기', 'KB'] },
  },
  'myhome.limits': {
    label: '마이홈 한도',
    fields: {
      bookshelfMax: ['책장 최대 수', '권'],
      stickerMax: ['스티커 최대 수', '개'],
      imageMaxKb: ['그림 최대 크기', 'KB'],
    },
  },
  'playlist.tracksMax': { label: '플레이리스트 최대 곡 수', unit: '곡' },
  'avatar.closet': {
    label: '캐릭터 보관함',
    fields: {
      boxMax: ['보관함 상한', '개'],
      trashKeepDays: ['휴지통 보관', '일'],
      overwrittenKeepDays: ['덮어쓴 캐릭터 보관', '일'],
    },
  },
  'invite.limits': {
    label: '초대장 한도',
    fields: {
      newcomerInvites: ['새 가입자가 받는 초대장', '장'],
      grantMax: ['한 번에 주는 초대장 상한', '장'],
    },
  },
  'focus.rankingSize': { label: '집중 랭킹 인원', unit: '명' },
  'focus.timing': {
    label: '집중 시간',
    fields: {
      graceSec: ['끊겨도 이어 세는 시간', '초'],
      sendStepSec: ['서버에 올리는 간격', '초'],
      roomSendStepSec: ['방에서 올리는 간격', '초'],
      shareSec: ['집중 공유 보이는 시간', '초'],
      mobileMaxOnHours: ['폰 집중 최대 켬', '시간'],
    },
  },
  'gacha.rules': {
    label: '뽑기 규칙',
    fields: {
      levelsPerDraw: ['뽑기 한 번에 드는 레벨', '레벨'],
      dupesForColor: ['색 해금까지 모으는 수', '개'],
      dupesNoColor: ['색 없는 파츠 모으는 수', '개'],
      grantMax: ['보상 한 번 상한', '번'],
    },
  },
  'catalog.limits': {
    label: '카탈로그 한도',
    fields: {
      imageMaxKb: ['그림 최대 크기', 'KB'],
      modelMaxKb: ['모델 최대 크기', 'KB'],
      faceImageMaxKb: ['얼굴 그림 최대 크기', 'KB'],
      maxAssets: ['파일 최대 수', '개'],
      desks: ['책상 수', '개'],
      deskProps: ['책상 소품 최대 수', '개'],
      gachaPerCategory: ['카테고리마다 뽑기 파츠', '개'],
      givenPerCategory: ['카테고리마다 기본 파츠', '개'],
      productsPerModel: ['모델마다 상품', '개'],
    },
  },
  'chat.limits': {
    label: '채팅 한도',
    fields: {
      keepLines: ['탭마다 남기는 줄', '줄'],
      noticeMaxPerRoom: ['방마다 공지', '개'],
      publicPurgeDelayMin: ['공개방 일반 탭 지우기까지', '분'],
    },
  },
  'chat.rate': {
    label: '채팅 보내기 속도 제한',
    fields: { lines: ['시간 창 안 최대 줄', '줄'], windowMs: ['시간 창 길이', 'ms'] },
  },
  'chat.spam': {
    label: '채팅 도배 막기',
    fields: {
      emojiRunMax: ['이모티콘 연속', '개'],
      sameRunMax: ['같은 말 연속', '번'],
      sameCoolSec: ['같은 말 쉬는 시간', '초'],
      focusPollSec: ['집중 상태 확인 간격', '초'],
    },
  },
  'notice.limits': {
    label: '공지 한도',
    fields: { announceSec: ['알림 공지 보이는 시간', '초'], pinnedMax: ['고정 공지 최대 수', '개'] },
  },
  'realtime.rules': {
    label: '방 서버 규칙',
    fields: {
      claimWindowMs: ['자리 이어받기 대기', 'ms'],
      inviteTtlMs: ['방 초대 유효 시간', 'ms'],
      emptiedRetries: ['빈 방 정리 재시도', '번'],
      emptiedRetryMs: ['빈 방 정리 재시도 간격', 'ms'],
      photoPosPerSec: ['사진 위치 보내기 초당', '번'],
      seenFlushMs: ['접속 기록 쓰기 간격', 'ms'],
    },
  },
  'room.photoDailyMax': { label: '방 사진 하루 상한', unit: '장' },
  'user.limits': {
    label: '계정 한도',
    fields: {
      deviceMax: ['등록 기기 수', '대'],
      passwordMin: ['비밀번호 최소 길이', '자'],
      recentLoginMin: ['최근 로그인으로 보는 시간', '분'],
    },
  },
  'license.premiumCacheSec': { label: '프리미엄 판정 캐시', unit: '초' },
  'license.secretExpiryWarnDays': { label: '시크릿룸 만료 미리 알림', unit: '일 전' },
  'report.limits': {
    label: '신고 기준',
    fields: { minReporters: ['최소 신고한 사람 수', '명'], keepYears: ['신고 보관', '년'] },
  },
  'bug.limits': {
    label: '버그 제보',
    fields: { replyGapSec: ['댓글 간격', '초'], doneKeepDays: ['끝난 제보 보관', '일'] },
  },
  'audit.keepYears': { label: '작업 기록 보관', unit: '년' },
  'metrics.keepDays': {
    label: '지표 보관',
    fields: { ipRows: ['IP 별 줄', '일'], userRows: ['사용자 별 줄', '일'] },
  },
  'outbox.retry': {
    label: '보낼 일 재시도(outbox)',
    fields: { maxAttempts: ['최대 시도', '번'], keepDays: ['보관', '일'] },
  },
  'image.maxKb': { label: '그림 최대 크기', unit: 'KB' },
  'api.pollSec': {
    label: 'API 서버 확인 주기',
    fields: { logLevel: ['로그 수준 다시 읽기', '초'], publicNodes: ['공개 노드 확인', '초'] },
  },
  'api.rateLimits': {
    label: '로그인 없는 요청 속도 제한',
    fields: {
      inviteCheckCapacity: ['초대 코드 확인 한 번에', '번'],
      inviteCheckPerMin: ['초대 코드 확인 분당', '번'],
      mobileStateCapacity: ['폰 상태 한 번에', '번'],
      mobileStatePerMin: ['폰 상태 분당', '번'],
      signupCapacity: ['가입 한 번에', '번'],
      signupPerMin: ['가입 분당', '번'],
      visitsCapacity: ['방문 기록 한 번에', '번'],
      visitsPerMin: ['방문 기록 분당', '번'],
    },
  },
  'api.clientBackoffSec': { label: '앱이 서버 실패 뒤 쉬는 시간', unit: '초' },
  'room.play': {
    label: '방 놀이',
    fields: {
      diceDailyMax: ['주사위 하루', '번'],
      bonkDailyMax: ['콩 하루', '번'],
      flyMinLevel: ['날기 최소 레벨', '레벨'],
      flyCoolSec: ['날기 쉬는 시간', '초'],
      rouletteCoolMs: ['룰렛 쉬는 시간', 'ms'],
    },
  },
  'room.away': {
    label: '자리비움',
    fields: { autoAwayMin: ['자동 자리비움까지', '분'], autoExitHours: ['자리비움 뒤 자동 나가기', '시간'] },
  },
};

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);

/** 값 · 기본값이 둘 다 정수 객체이고 field 이름이 같으면 field 이름 목록, 아니면 null. */
function intObjectFields(value: unknown, def: unknown): string[] | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (!def || typeof def !== 'object' || Array.isArray(def)) return null;
  const v = value as Record<string, unknown>;
  const d = def as Record<string, unknown>;
  const names = Object.keys(v);
  if (!names.length || names.length !== Object.keys(d).length) return null;
  return names.every((n) => isInt(v[n]) && isInt(d[n])) ? names : null;
}

/**
 * 서버 설정 row → 정수 설정. 정수 하나 · 정수 객체가 아니면(글 · 목록 · 참거짓 · 버전 · 섞인 객체) null.
 * 그런 키는 이 카드가 다루지 않는다.
 */
export function intSettingOf(
  s: OpsSetting,
  labels: Readonly<Record<string, IntKeyLabel>> = INT_KEY_LABELS,
): IntSetting | null {
  const named = labels[s.key];
  const base = {
    key: s.key,
    label: named?.label ?? s.key,
    restart: s.appliesOn === 'restart',
    version: s.version,
  };
  if (isInt(s.effective) && isInt(s.default))
    return {
      ...base,
      single: true,
      fields: [
        {
          name: 'value',
          label: named?.label ?? s.key,
          unit: named?.unit ?? '',
          value: s.effective,
          def: s.default,
        },
      ],
    };
  const names = intObjectFields(s.effective, s.default);
  if (!names) return null;
  const v = s.effective as Record<string, number>;
  const d = s.default as Record<string, number>;
  return {
    ...base,
    single: false,
    fields: names.map((name) => {
      const [label, unit] = named?.fields?.[name] ?? [name, ''];
      return { name, label, unit, value: v[name], def: d[name] };
    }),
  };
}
