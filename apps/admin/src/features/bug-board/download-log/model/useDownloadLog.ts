import { useMutation } from '@tanstack/react-query';
import { useRefreshBugBoard, type BugLog } from '@/entities/bug-board';
import { isPortError } from '@/shared/api';
import { saveFile } from '@/shared/lib';
import { useDownloadLogPort } from '../api';

/** 받은 파일 이름 — 서버가 첨부에 붙이는 이름과 같다. */
export const logFileName = (postId: string, log: Pick<BugLog, 'kind'>) => `${postId}-${log.kind}.log`;

/** 그 사이 지워진 기록이면 글을 새로 받아 줄이 사라지게 한다. */
export function useDownloadLog(postId: string, log: BugLog) {
  const port = useDownloadLogPort();
  const refresh = useRefreshBugBoard();
  return useMutation({
    mutationFn: () => port.download(postId, log),
    onSuccess: (blob) => saveFile(blob, logFileName(postId, log)),
    onError: (e) => {
      if (isPortError(e, 'notFound')) refresh();
    },
  });
}
