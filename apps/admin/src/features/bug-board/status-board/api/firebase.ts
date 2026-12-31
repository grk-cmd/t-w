// Firebase 판 — 현황판은 서버에만 있다. 이 판의 상세는 현황판 칸을 싣지 않아 화면이 구획을 숨긴다.
import { PortError } from '@/shared/api';
import type { StatusBoardPort } from './port';

const noBoard = async (): Promise<never> => {
  throw new PortError('invalid', 'Firebase 판은 버그 현황판을 쓸 수 없어요');
};

export const createFirebaseStatusBoardPort = (): StatusBoardPort => ({ put: noBoard, remove: noBoard });
