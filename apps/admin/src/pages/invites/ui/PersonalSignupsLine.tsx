import {
  isPersonalSignupsFull,
  PERSONAL_SIGNUPS_FULL_TEXT,
  personalSignupsText,
  usePersonalSignups,
  usePersonalSignupsReadable,
} from '@/entities/invite';
import { isPortError } from '@/shared/api';
import { errorMessage } from '@/shared/lib';

// 개인 초대 가입 N / 상한 — 서버 값만 보인다. 받는 중 · 못 받음에는 짐작한 숫자를 그리지 않는다.
// 서버 판이 낮아 주소가 없으면(404 NOT_FOUND) 이유는 api.ts 가 정한 문구(«서버가 이 주소를 몰라요»)가 그대로 나온다.
export function PersonalSignupsLine() {
  if (!usePersonalSignupsReadable()) return null;
  return <Line />;
}

function Line() {
  const query = usePersonalSignups();
  if (query.isPending) return <p className="soft">개인 초대 가입 · 불러오는 중</p>;
  if (query.isError) {
    const why = isPortError(query.error)
      ? query.error.message
      : errorMessage(query.error, '개인 초대 가입 수를 불러오지 못했어요');
    return (
      <p className="msg err">
        개인 초대 가입 · 불러오지 못했어요 ({why}) ·{' '}
        <button
          type="button"
          className="btn"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          다시 시도
        </button>
      </p>
    );
  }
  const s = query.data;
  return (
    <>
      <p>
        <strong>{personalSignupsText(s)}</strong>
      </p>
      {isPersonalSignupsFull(s) && <p className="msg err">{PERSONAL_SIGNUPS_FULL_TEXT}</p>}
    </>
  );
}
