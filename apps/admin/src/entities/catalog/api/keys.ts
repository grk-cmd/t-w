/** 쿼리 키 — 훅 · 두 판이 같이 쓴다. API 판 번들이 `firebase.ts` 를 끌고 가지 않게 따로 둔다. */
import type { CatalogSort, ShelfKind } from '../model/shelf';

export const SHELF_KEY = ['catalog', 'shelf'];
export const shelfKey = (kind: ShelfKind, sort: CatalogSort) => [...SHELF_KEY, kind, sort];
export const kindShelvesKey = (kind: ShelfKind) => [...SHELF_KEY, kind];
/** 삭제됨 목록 — 같은 종류 키 아래라 그 종류를 다시 받을 때 함께 다시 받는다. */
export const deletedShelfKey = (kind: ShelfKind) => [...SHELF_KEY, kind, 'deleted'];
export const CATEGORIES_KEY = ['catalog', 'categories'];
