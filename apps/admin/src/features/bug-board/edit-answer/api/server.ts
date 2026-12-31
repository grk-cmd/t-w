// API 판 — `PATCH /v2/admin/bugs/{number}/answers/{id} { version, text, kakaoLink }` — 링크를 비우면 서버가 링크를 지운다. 글쓴이에게 알림은 다시 가지 않는다.
// 번호는 화면이 읽은 글에 실려 오고(제보 고치기와 같은 글 번호), 그 사이 다른 곳이 고쳤으면 409 → `conflict`.
// 글자 수 · 링크 모양 판정은 서버가 한다 — 값은 그대로 보내고 400 은 서버 문구로 띄운다.
import { adminPath, perApi, PortError, portCall, type Api } from '@/shared/api';
import type { EditAnswerPort } from './port';

function build(api: Api | null): EditAnswerPort {
  return {
    // 서버가 판정한다.
    check: () => null,

    async edit(post, answer, input, label) {
      // 번호는 API 판 상세가 늘 싣는다. 없으면 이 판의 읽기를 거치지 않은 글이라 코드 실수다.
      if (post.version === undefined) throw new PortError('invalid', `읽은 글에 번호가 없어요 (${post.id})`);
      const version = post.version;
      await portCall(
        api,
        (a) =>
          a.send(
            'PATCH',
            adminPath(`/bugs/${encodeURIComponent(post.id)}/answers/${encodeURIComponent(answer.id)}`),
            { body: { version, text: input.text.trim(), kakaoLink: input.kakao?.trim() ?? '' } },
          ),
        `${label} 답변을 고치지 못했어요`,
      );
      return { ok: true };
    },
  };
}

/** `api` 마다 하나 — 상태가 없다. */
export const createServerEditAnswerPort = perApi(build);
