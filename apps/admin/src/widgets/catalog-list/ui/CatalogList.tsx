import { useMemo, useState, type DragEvent, type ReactNode } from 'react';
import {
  KIND_LABEL,
  STATE_LABEL,
  shelfScope,
  shelfVersion,
  useCatalogPort,
  useCatalogShelf,
  useDeletedShelf,
  useRefreshCatalog,
  type CatalogEntry,
  type ShelfKind,
  type CatalogShelf,
  type CatView,
} from '@/entities/catalog';
import { DeleteEntriesButton } from '@/features/catalog/delete-entries';
import { EntryInfoForm } from '@/features/catalog/edit-entry-info';
import { useReorderEntries } from '@/features/catalog/reorder-entries';
import { BringBackButton } from '@/features/catalog/bring-back';
import { CONFLICT_TEXT } from '@/shared/api';
import { errorMessage, useSelection } from '@/shared/lib';
import { RowCheckbox, SelectAllCheckbox, SelectionBar, useToast } from '@/shared/ui';
import styles from './CatalogList.module.css';

interface Group {
  key: string;
  title: string | null;
  entries: CatalogEntry[];
}

type SortMode = 'order' | 'popular';

const SORT_LABEL: Record<SortMode, string> = {
  order: '진열 순서',
  popular: '많이 쓰는 순',
};

/** 파츠는 카테고리마다 진열 칸이 따로라 칸별로 묶는다 — 앱 카테고리 순서, 모르는 카테고리는 뒤에. */
function useGroups(kind: ShelfKind, shelf: CatalogShelf | undefined): Group[] {
  const byCat = kind === 'parts';
  return useMemo(() => {
    if (!shelf) return [];
    if (!byCat) return [{ key: '', title: null, entries: shelf.entries }];
    const views: CatView[] = shelf.categories;
    const cats = [...new Set([...views.map((v) => v.cat), ...shelf.entries.map((e) => e.cat ?? '')])];
    return cats
      .map((cat) => {
        const view = views.find((v) => v.cat === cat);
        return {
          key: cat,
          title: view ? `${view.icon} ${view.label} · ${cat}` : `❔ ${cat || '카테고리 없음'}`,
          entries: shelf.entries.filter((e) => (e.cat ?? '') === cat),
        };
      })
      .filter((g) => g.entries.length > 0);
  }, [byCat, shelf]);
}

function EquipCount({ count }: { count: number | null }) {
  if (count === null)
    return (
      <span className={`soft ${styles.equip}`} title="장착 수를 불러오지 못했어요">
        장착 ?
      </span>
    );
  return (
    <span className={count ? styles.equip : `soft ${styles.equip}`} title="슬롯에 이 항목을 낀 사람 수">
      장착 {count.toLocaleString('ko-KR')}명
    </span>
  );
}

function Thumb({ entry }: { entry: CatalogEntry }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className={styles.thumb}>
      {entry.thumb && !broken ? (
        <img
          src={entry.thumb}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
        />
      ) : (
        entry.icon || '·'
      )}
    </span>
  );
}

/** 삭제됨 목록 — 삭제된 초안만(행이 남아 있다). 순서 · 장착 수 · 고치기는 없고 되살리기만 있다. */
function DeletedList({ kind }: { kind: ShelfKind }) {
  const { data: shelf, error } = useDeletedShelf(kind, true);
  const entries = shelf?.entries;
  const ids = useMemo(() => (entries ?? []).map((e) => e.id), [entries]);
  const selection = useSelection(ids);
  const selected = (entries ?? []).filter((e) => selection.isSelected(e.id));
  return (
    <>
      {!!entries?.length && (
        <SelectionBar
          count={selected.length}
          onClear={selection.clear}
          selectAll={
            <SelectAllCheckbox
              allChecked={selection.allChecked}
              someChecked={selection.someChecked}
              onChange={selection.toggleAll}
            />
          }
        >
          <BringBackButton action="RESTORE" entries={selected} onDone={selection.clear} />
        </SelectionBar>
      )}
      <p className={`soft ${styles.hint}`}>
        삭제한 초안이에요. 되살리면 초안으로 돌아가요. 사용자에게는 보이지 않아요.
      </p>
      <div className="list">
        {error && errorMessage(error, '불러오지 못했어요')}
        {!error && !entries && '불러오는 중…'}
        {entries?.length === 0 && '삭제한 항목이 없어요'}
        {entries?.map((entry) => (
          <div key={`${entry.kind}/${entry.id}`} className="row">
            <RowCheckbox
              label={`${entry.name || entry.id} 선택`}
              checked={selection.isSelected(entry.id)}
              onChange={() => selection.toggle(entry.id)}
            />
            <Thumb entry={entry} />
            <span className="grow">
              <b>
                {entry.icon} {entry.name || '이름 없음'}
              </b>
              <code className="key">{entry.id}</code>
              <small className="warn">{STATE_LABEL.DELETED}</small>
            </span>
            <BringBackButton action="RESTORE" entries={[entry]} single />
          </div>
        ))}
      </div>
    </>
  );
}

type View = 'list' | 'deleted';

const VIEW_LABEL: Record<View, string> = {
  list: '목록',
  deleted: STATE_LABEL.DELETED,
};

interface Props {
  kind: ShelfKind;
  /** 이름 · 아이콘 수정 — 책상 · 아이템. */
  editable?: boolean;
}

export function CatalogList({ kind, editable }: Props) {
  // 삭제가 상태인 판(API)만 «삭제됨» 목록이 있다 — Firebase 판은 지우면 없어진다.
  const hasDeleted = useCatalogPort().deletedShelf !== null;
  const [view, setView] = useState<View>('list');
  const refresh = useRefreshCatalog();
  if (view === 'deleted')
    return (
      <section className="card">
        <div className="card-head">
          <h2>{KIND_LABEL[kind]}</h2>
          <ViewSelect value={view} onChange={setView} />
          <button type="button" className="btn" onClick={() => refresh(kind)}>
            새로고침
          </button>
        </div>
        <DeletedList kind={kind} />
      </section>
    );
  return (
    <ShelfList
      kind={kind}
      editable={editable}
      viewSelect={hasDeleted ? <ViewSelect value={view} onChange={setView} /> : null}
    />
  );
}

function ViewSelect({ value, onChange }: { value: View; onChange: (v: View) => void }) {
  return (
    <select aria-label="보기" value={value} onChange={(e) => onChange(e.target.value as View)}>
      {(Object.keys(VIEW_LABEL) as View[]).map((v) => (
        <option key={v} value={v}>
          {VIEW_LABEL[v]}
        </option>
      ))}
    </select>
  );
}

function ShelfList({ kind, editable, viewSelect }: Props & { viewSelect: ReactNode }) {
  const toast = useToast();
  const [sort, setSort] = useState<SortMode>('order');
  const popular = sort === 'popular';
  const { data: shelf, error, isFetching } = useCatalogShelf(kind, sort);
  const entries = shelf?.entries;
  const refresh = useRefreshCatalog();
  const reorder = useReorderEntries();
  const groups = useGroups(kind, shelf);
  const ids = useMemo(() => (entries ?? []).map((e) => e.id), [entries]);
  const selection = useSelection(ids);
  const selected = (entries ?? []).filter((e) => selection.isSelected(e.id));
  const archivedSelected = selected.filter((e) => e.state === 'ARCHIVED');
  const [drag, setDrag] = useState<{ id: string; group: string } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  const onDrop = async (group: Group, target: string) => {
    const dragged = drag;
    setDrag(null);
    if (!dragged || dragged.group !== group.key || dragged.id === target) return;
    try {
      const r = await reorder.mutateAsync({
        group: group.entries,
        dragged: dragged.id,
        target,
        version: shelf ? shelfVersion(shelf, shelfScope(group.entries[0])) : 0,
      });
      if (!r.ok) toast(CONFLICT_TEXT);
      else if (r.changed) toast('순서를 바꿨어요');
    } catch (e) {
      toast(errorMessage(e, '순서를 바꾸지 못했어요'));
    }
  };

  const allowDrop = (group: Group) => (e: DragEvent) => {
    if (drag?.group === group.key) e.preventDefault();
  };

  return (
    <section className="card">
      <div className="card-head">
        <h2>{KIND_LABEL[kind]}</h2>
        <span className="soft">{entries && `${entries.length}개`}</span>
        {viewSelect}
        <select aria-label="정렬" value={sort} onChange={(e) => setSort(e.target.value as SortMode)}>
          {(Object.keys(SORT_LABEL) as SortMode[]).map((mode) => (
            <option key={mode} value={mode}>
              {SORT_LABEL[mode]}
            </option>
          ))}
        </select>
        <button type="button" className="btn" disabled={isFetching} onClick={() => refresh(kind)}>
          새로고침
        </button>
      </div>
      {!!entries?.length && (
        <SelectionBar
          count={selected.length}
          onClear={selection.clear}
          selectAll={
            <SelectAllCheckbox
              allChecked={selection.allChecked}
              someChecked={selection.someChecked}
              onChange={selection.toggleAll}
            />
          }
        >
          <DeleteEntriesButton entries={selected} all={entries} onDone={selection.clear} />
          {/* 단종 해제는 고른 줄 중 단종만 보낸다 — 단종이 없으면 단추를 내지 않는다(API 판만). */}
          {archivedSelected.length > 0 && (
            <BringBackButton action="UNARCHIVE" entries={archivedSelected} onDone={selection.clear} />
          )}
        </SelectionBar>
      )}
      {popular && (
        <p className={`soft ${styles.hint}`}>
          장착 수는 슬롯에 그 항목을 낀 사람 수예요(한 사람이 여러 칸에 껴도 1명). 이 순서에서는 끌어서 진열
          순서를 바꿀 수 없어요.
        </p>
      )}
      <div className="list">
        {error && errorMessage(error, '불러오지 못했어요')}
        {!error && !entries && '불러오는 중…'}
        {entries?.length === 0 && '비어 있어요'}
        {groups.map((group) => (
          <div key={group.key} role="group" aria-label={group.title ?? KIND_LABEL[kind]}>
            {group.title && (
              <h3 className={styles.group}>
                {group.title} <span className="meta">{group.entries.length}</span>
              </h3>
            )}
            {group.entries.map((entry) => (
              <div
                key={`${entry.kind}/${entry.id}`}
                className={drag?.id === entry.id ? `row ${styles.dragging}` : 'row'}
                draggable={!popular && !entry.legacyGacha && !reorder.isPending && editing !== entry.id}
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', entry.id);
                  setDrag({ id: entry.id, group: group.key });
                }}
                onDragEnd={() => setDrag(null)}
                onDragOver={allowDrop(group)}
                onDrop={(e) => {
                  e.preventDefault();
                  onDrop(group, entry.id);
                }}
              >
                <RowCheckbox
                  label={`${entry.name || entry.id} 선택`}
                  checked={selection.isSelected(entry.id)}
                  onChange={() => selection.toggle(entry.id)}
                />
                <span className={popular ? `${styles.handle} ${styles.off}` : styles.handle} aria-hidden>
                  ⠿
                </span>
                <Thumb entry={entry} />
                {editing === entry.id ? (
                  <EntryInfoForm entry={entry} onDone={() => setEditing(null)} />
                ) : (
                  <>
                    <span className="grow">
                      <b>
                        {entry.icon} {entry.name || '이름 없음'}
                      </b>
                      <code className="key">{entry.id}</code>
                      {entry.gacha && <small className={styles.badge}>가챠</small>}
                      {entry.state && entry.state !== 'ACTIVE' && (
                        <small className="warn">{STATE_LABEL[entry.state]}</small>
                      )}
                      {entry.base64 && <small className="warn">base64</small>}
                      {entry.legacyGacha && <small className="warn">가챠 이관 전</small>}
                    </span>
                    <EquipCount count={entry.equip} />
                    {editable && (
                      <button type="button" className="btn" onClick={() => setEditing(entry.id)}>
                        수정
                      </button>
                    )}
                  </>
                )}
                {entry.state === 'ARCHIVED' ? (
                  <BringBackButton action="UNARCHIVE" entries={[entry]} single />
                ) : (
                  <DeleteEntriesButton entries={[entry]} all={entries ?? []} single />
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
