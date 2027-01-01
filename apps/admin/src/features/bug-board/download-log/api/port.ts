import type { BugLog } from '@/entities/bug-board';

/** 🩺 글쓴이가 보낸 기록 하나 받기. */
export interface DownloadLogPort {
  download(postId: string, log: Pick<BugLog, 'id'>): Promise<Blob>;
}
