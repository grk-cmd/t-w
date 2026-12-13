import { KIND_LABEL, type CatalogEntry } from '@/entities/catalog';
import { useEnv, withProdMark } from '@/shared/api';
import { errorMessage } from '@/shared/lib';
import { useToast } from '@/shared/ui';
import { useDeleteEntries, useSplits } from '../model/useDeleteEntries';

interface Props {
  entries: CatalogEntry[];
  /** 같은 목록 전체 — 남는 항목이 쓰는 파일은 지우지 않는다. */
  all: CatalogEntry[];
  /** 줄 하나의 «삭제» 면 true. */
  single?: boolean;
  onDone?: () => void;
}

/** API 판 확인 문구 — 초안은 삭제(되살릴 수 있음), 진열된 적 있는 줄은 단종. */
function splitAsk(what: string, entries: readonly CatalogEntry[]): string {
  const drafts = entries.filter((e) => e.state === 'DRAFT').length;
  const shown = entries.length - drafts;
  if (!shown) return `${what} 를 삭제할까요? 삭제됨 목록에서 되살릴 수 있어요.`;
  if (!drafts) return `${what} 를 단종할까요? 모든 사용자에게서 사라지고 행은 남아요.`;
  return (
    `${what} 를 지울까요?\n` +
    `초안 ${drafts}개는 삭제해요. 삭제됨 목록에서 되살릴 수 있어요.\n` +
    `진열 중이거나 단종된 ${shown}개는 단종해요. 가진 사람이 있을 수 있어서 삭제하지 않아요.`
  );
}

export function DeleteEntriesButton({ entries, all, single, onDone }: Props) {
  const toast = useToast();
  const env = useEnv();
  const remove = useDeleteEntries();
  const splits = useSplits();
  // API 판의 줄 하나 단추는 진열된 줄이면 단종 — 초안만 삭제한다.
  const archivesOne = splits && single && entries[0]?.state !== 'DRAFT';

  // 지운 줄과 함께 이 버튼이 내려간다 — 호출별 콜백 대신 결과를 기다려 알린다.
  const onClick = async () => {
    if (!entries.length) return;
    const what = single
      ? `«${entries[0].name || entries[0].id}»`
      : `선택한 ${KIND_LABEL[entries[0].kind]} ${entries.length}개`;
    const ask = splits
      ? splitAsk(what, entries)
      : `${what} 를 지울까요? 모든 사용자에게서 사라지고 되돌릴 수 없어요.`;
    if (!confirm(withProdMark(env, ask))) return;
    try {
      const r = await remove.mutateAsync({ entries, rest: all });
      const done = [
        ...(r.deleted || !r.archived ? [`${r.deleted}개 삭제`] : []),
        ...(r.archived ? [`${r.archived}개 단종`] : []),
      ];
      toast(
        `${done.join(' · ')}했어요` +
          (r.filesLeft ? ` · 파일 ${r.filesLeft}개는 못 지웠어요` : '') +
          (r.failed.length ? ` · ${r.failed.length}개는 안 됐어요(${r.failed[0].reason})` : ''),
      );
      onDone?.();
    } catch (e) {
      toast(errorMessage(e, '삭제하지 못했어요. 바뀐 항목은 없어요'));
    }
  };

  return (
    <button
      type="button"
      className="btn danger"
      disabled={!entries.length || remove.isPending}
      onClick={onClick}
    >
      {remove.isPending
        ? '삭제 중…'
        : single
          ? archivesOne
            ? '단종(숨기기)'
            : '삭제'
          : `선택 삭제 (${entries.length})`}
    </button>
  );
}
