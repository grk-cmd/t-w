import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { resetKeyset } from '@/shared/lib';
import {
  GROUP_INVITES_KEY,
  INVITE_FOUND,
  useForgetUserInvites,
  useSetInvitesLeftCache,
  type GroupInvite,
  type GroupInviteDraft,
} from '@/entities/invite';
import { useGrantInvitesPort, type RunOpts } from '../api';
import type { InviteTarget, RevokeTarget } from './grantInvites';

export function useGrantInvites(uid: string) {
  const port = useGrantInvitesPort();
  const setCache = useSetInvitesLeftCache();
  return useMutation({
    mutationFn: (count: number) => port.grantOne(uid, count),
    onSuccess: (r) => r.ok && setCache(uid, r.after),
  });
}

type BatchRun<V, R> = (vars: V, opts: Required<RunOpts>) => Promise<R>;

/** 여러 명에게 도는 일 — 진행률 · 멈추기 · 끝나면 받아 둔 가입 칸 버리기를 지급과 회수가 같이 쓴다. */
function useInviteBatch<V, R>(run: BatchRun<V, R>) {
  const forget = useForgetUserInvites();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const stopRef = useRef(false);
  const mutation = useMutation({
    mutationFn: (vars: V) => {
      stopRef.current = false;
      setProgress(null);
      return run(vars, {
        onProgress: (done, total) => setProgress({ done, total }),
        shouldStop: () => stopRef.current,
      });
    },
    onSettled: () => forget(),
  });
  const stop = () => {
    stopRef.current = true;
  };
  const reset = () => {
    mutation.reset();
    setProgress(null);
  };
  return { ...mutation, reset, progress, stop };
}

export function useGrantInvitesAll() {
  const port = useGrantInvitesPort();
  return useInviteBatch(({ target, count }: { target: InviteTarget; count: number }, opts) =>
    port.grant(target, count, opts),
  );
}

export function useRevokeInvites() {
  const port = useGrantInvitesPort();
  return useInviteBatch(({ target }: { target: RevokeTarget }, opts) => port.revoke(target, opts));
}

/** 만든 코드는 실패해도 남도록 codes 에 하나씩 쌓는다. */
export function useCreateInviteCodes() {
  const port = useGrantInvitesPort();
  const [codes, setCodes] = useState<string[]>([]);
  const mutation = useMutation({
    mutationFn: (n: number) => {
      setCodes([]);
      return port.createCodes(n, (code) => setCodes((prev) => [...prev, code]));
    },
  });
  const reset = () => {
    setCodes([]);
    mutation.reset();
  };
  return { ...mutation, codes, reset };
}

/**
 * 전체 지급 · 회수의 대상 수 — 단추를 눌렀을 때만 부른다(화면을 열기만 해서 대상을 읽지 않게).
 */
export function useCountAllTargets(): () => Promise<number> {
  const port = useGrantInvitesPort();
  return () => port.countAll();
}

/** 여러 명 코드 — 만들거나 중지하면 목록을 첫 쪽부터 다시 받는다(옛 커서 · `total` 을 이어 쓰지 않는다). */
export function useCreateGroupInvite() {
  const port = useGrantInvitesPort();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (draft: GroupInviteDraft) => port.createGroup(draft),
    onSuccess: () => resetKeyset(client, GROUP_INVITES_KEY),
  });
}

export function useSetGroupInviteStopped() {
  const port = useGrantInvitesPort();
  const client = useQueryClient();
  // 위 «초대 찾기» 카드가 같은 코드를 보고 있을 수 있다 — 그 몫도 버린다
  const reload = () =>
    Promise.all([
      resetKeyset(client, GROUP_INVITES_KEY),
      client.invalidateQueries({ queryKey: [INVITE_FOUND] }),
    ]);
  return useMutation<void, Error, { invite: GroupInvite; stop: boolean }>({
    mutationFn: ({ invite, stop }) => port.setGroupStopped(invite, stop),
    // 다른 곳이 먼저 고쳤으면(API 판 409) 줄이 옛 번호를 들고 있다 — onSettled 가 한 번 다시 받는다.
    onSettled: reload,
  });
}

/**
 * 엑셀 일괄 — 코드를 n 개 만든다. 만든 코드는 멈추거나 실패해도 남도록 `codes` 에 쌓는다(결과 파일에 그대로 붙인다).
 */
export function useCreateManyInviteCodes() {
  const port = useGrantInvitesPort();
  const [codes, setCodes] = useState<string[]>([]);
  // 화면이 사라진 뒤에 도착한 묶음도 잃지 않게 — 상태와 따로 그때그때 쌓는다(떠날 때 결과 파일이 이것을 읽는다).
  const made = useRef<string[]>([]);
  const stopRef = useRef(false);
  const mutation = useMutation({
    mutationFn: (n: number) => {
      stopRef.current = false;
      made.current = [];
      setCodes([]);
      return port.createManyCodes(n, {
        onCodes: (batch) => {
          made.current = [...made.current, ...batch];
          setCodes(made.current);
        },
        shouldStop: () => stopRef.current,
      });
    },
  });
  const stop = () => {
    stopRef.current = true;
  };
  // 화면을 떠나면(다른 페이지로) 더 만들지 않는다 — 안 그러면 받는 사람과 짝지을 화면 없이 코드만 끝까지 만들어진다.
  useEffect(() => stop, []);
  const reset = () => {
    made.current = [];
    setCodes([]);
    mutation.reset();
  };
  return { ...mutation, codes, made, stop, reset };
}
