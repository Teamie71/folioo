'use client';

import {
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type DragEvent,
  type ReactNode,
  type Ref,
} from 'react';
import {
  ChevronDownSmallIcon,
  ChevronLeftIcon,
  KebabMenuIcon,
  PlusIcon,
} from '@bud-design/icons';
import { color, text } from '@bud-design/tokens';
import {
  ActionButton,
  ActionMenu,
  ConfirmModal,
  EmptyState,
  TextField,
  Tooltip,
  type ActionMenuItem,
} from '@bud-design/ui';
import {
  TextFieldExampleCard as Card,
  TextFieldExampleGrid as Grid,
} from './TextFieldExampleGrid';
import * as styles from './TextFieldExamples.css';
import { getExperienceDeleteConfirm } from './modalExampleData';

const nameLimit = 20;
const mobileModalQuery = '(width < 48rem)';

function subscribeToModalViewport(onChange: () => void) {
  const query = window.matchMedia(mobileModalQuery);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function getMobileModalViewport() {
  return window.matchMedia(mobileModalQuery).matches;
}

export function caretAtPoint(element: HTMLElement, x: number, y: number) {
  const document = element.ownerDocument as Document & {
    caretPositionFromPoint?: (
      x: number,
      y: number,
    ) => { offsetNode: Node; offset: number } | null;
  };
  const position = document.caretPositionFromPoint?.(x, y);
  const range = position ? null : document.caretRangeFromPoint?.(x, y);
  const node = position?.offsetNode ?? range?.startContainer;
  const offset = position?.offset ?? range?.startOffset;

  if (!node || offset === undefined || !element.contains(node)) return null;

  const prefix = document.createRange();
  prefix.selectNodeContents(element);
  prefix.setEnd(node, offset);
  return prefix.toString().length;
}

function ExperienceName({
  label,
  value,
  onSave,
  placeholder,
  truncate = false,
  onSelect,
  editRef,
}: {
  label: string;
  value: string;
  onSave: (value: string) => void;
  placeholder: string;
  truncate?: boolean;
  onSelect?: () => void;
  editRef?: Ref<() => void>;
}) {
  const [draft, setDraft] = useState(value);
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const editCaret = useRef<number | null>(null);
  const restoreFocus = useRef(false);
  const finished = useRef(false);

  useLayoutEffect(() => {
    const field = input.current;
    if (editing && field) {
      field.focus();
      const caret = editCaret.current;
      if (caret === null) field.select();
      else field.setSelectionRange(caret, caret);
    } else if (restoreFocus.current) {
      restoreFocus.current = false;
      trigger.current?.focus({ preventScroll: true });
    }
  }, [editing]);

  function startEdit(caret: number | null) {
    editCaret.current = caret;
    finished.current = false;
    setDraft(value);
    setEditing(true);
  }

  useImperativeHandle(editRef, () => () => startEdit(null));

  function finish(save: boolean, keyboard: boolean) {
    if (finished.current) return;
    finished.current = true;
    const nextName = draft.trim() ? draft : '';
    if (save && nextName !== value) onSave(nextName);
    restoreFocus.current = keyboard;
    setEditing(false);
  }

  if (editing) {
    return (
      <TextField.Input
        ref={input}
        aria-label={label}
        className='resize-none overflow-hidden [letter-spacing:inherit] outline-none [font:inherit]'
        maxLength={Math.max(nameLimit, value.length)}
        placeholder={placeholder}
        value={draft}
        onChange={(event) => setDraft(event.currentTarget.value)}
        onBlur={() => finish(true, false)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.keyCode === 229) return;
          if (
            event.key === 'Escape' ||
            (event.key === 'Enter' && !event.shiftKey)
          ) {
            event.preventDefault();
            event.stopPropagation();
            finish(event.key === 'Enter', true);
          }
        }}
      />
    );
  }

  return (
    <button
      ref={trigger}
      type='button'
      aria-label={`${label} 수정: ${value || placeholder}`}
      className={`block w-full touch-manipulation text-left outline-none select-text [font:inherit] ${truncate ? 'cursor-pointer truncate' : 'cursor-text wrap-anywhere whitespace-pre-wrap'}`}
      onClick={(event) => {
        onSelect?.();
        if (event.detail === 0) startEdit(null);
      }}
      onDoubleClick={(event) => {
        event.preventDefault();
        const caret = value
          ? (caretAtPoint(event.currentTarget, event.clientX, event.clientY) ??
            value.length)
          : 0;
        startEdit(caret);
      }}
    >
      {value || placeholder}
    </button>
  );
}

type Activity = { id: number; name: string };
type Group = {
  id: number;
  name: string;
  expanded: boolean;
  activities: Activity[];
};
type SidebarItem = { groupId: number; activityId?: number };
type DropHint = SidebarItem & { placement: 'before' | 'after' | 'inside' };

const unclassifiedId = 0;

function insertRelative<T extends { id: number }>(
  items: T[],
  item: T,
  targetId: number,
  placement: 'before' | 'after',
) {
  const remaining = items.filter(({ id }) => id !== item.id);
  const index = remaining.findIndex(({ id }) => id === targetId);
  if (index < 0) return items;
  remaining.splice(index + (placement === 'after' ? 1 : 0), 0, item);
  return remaining;
}

function getDropHint(
  source: SidebarItem,
  target: SidebarItem,
  event: DragEvent,
): DropHint | null {
  if (source.activityId === undefined) {
    if (
      target.activityId !== undefined ||
      source.groupId === target.groupId ||
      target.groupId === unclassifiedId
    )
      return null;
  } else if (source.activityId === target.activityId) {
    return null;
  } else if (target.activityId === undefined) {
    return source.groupId === target.groupId
      ? null
      : { ...target, placement: 'inside' };
  }

  const row = event.currentTarget.getBoundingClientRect();
  return {
    ...target,
    placement: event.clientY < row.top + row.height / 2 ? 'before' : 'after',
  };
}

function SidebarRow({
  name,
  label,
  selected,
  dragging,
  unclassified,
  children,
  dropEvents,
  menuItems,
  onSelect,
  onSave,
  onAdd,
  onDragStart,
  onDragEnd,
}: {
  name: string;
  label: '그룹' | '활동';
  selected: boolean;
  dragging: boolean;
  unclassified?: boolean;
  children?: ReactNode;
  dropEvents: {
    onDragOver: (event: DragEvent<HTMLDivElement>) => void;
    onDragLeave: (event: DragEvent<HTMLDivElement>) => void;
    onDrop: (event: DragEvent<HTMLDivElement>) => void;
  };
  menuItems: ActionMenuItem[];
  onSelect: () => void;
  onSave: (name: string) => void;
  onAdd: () => void;
  onDragStart: (event: DragEvent<HTMLButtonElement>) => void;
  onDragEnd: () => void;
}) {
  const editName = useRef<() => void>(null);
  const didDrag = useRef(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const items: ActionMenuItem[] = [
    ...menuItems.slice(0, -1),
    {
      value: 'rename',
      label: '이름 변경',
      onSelect: () => requestAnimationFrame(() => editName.current?.()),
    },
    ...menuItems.slice(-1),
  ];

  return (
    <div
      {...dropEvents}
      data-sidebar-row={label}
      data-selected={selected || undefined}
      data-dragging={dragging || undefined}
      data-unclassified={unclassified || undefined}
      className={`${styles.experienceSidebarRow} ${text.body.body2.regular} ${color.text.default}`}
    >
      {children}
      <div
        className={`min-w-0 flex-1 ${label === '활동' && selected ? text.body.body2.semibold : ''}`}
      >
        {unclassified ? (
          <button
            type='button'
            className='block w-full cursor-pointer truncate text-left'
            onClick={onSelect}
          >
            {name}
          </button>
        ) : (
          <ExperienceName
            label={label === '활동' ? '사이드바 활동명' : '그룹명'}
            value={name}
            placeholder={`${label}명을 입력해 주세요.`}
            onSelect={onSelect}
            onSave={onSave}
            editRef={editName}
            truncate
          />
        )}
      </div>
      <div
        className={styles.experienceSidebarActions}
        data-menu-open={menuOpen || undefined}
      >
        <Tooltip
          label={`클릭하여 ${label} 추가`}
          interactive={false}
          disabled={dragging}
          trigger={(props) => (
            <button
              {...props}
              type='button'
              aria-label={`${label} 추가`}
              className={styles.experienceSidebarAction}
              onClick={onAdd}
            >
              <PlusIcon
                color='default'
                width={11}
                height={11}
                aria-hidden='true'
              />
            </button>
          )}
        />
        {!unclassified && (
          <ActionMenu
            items={items}
            density='compact'
            side='left'
            align='center'
            open={menuOpen}
            onOpenChange={setMenuOpen}
            trigger={({ ref, onClick, ...menuProps }) => (
              <Tooltip
                label='드래그해서 옮기기'
                align='start'
                interactive={false}
                disabled={dragging || menuOpen}
                trigger={({ ref: tooltipRef, ...tooltipProps }) => (
                  <button
                    {...menuProps}
                    {...tooltipProps}
                    ref={(element) => {
                      ref(element);
                      tooltipRef(element);
                    }}
                    type='button'
                    draggable
                    aria-label={`${label} 메뉴`}
                    className={styles.experienceSidebarDragHandle}
                    onPointerDown={() => {
                      didDrag.current = false;
                    }}
                    onClick={(event) => {
                      if (!didDrag.current || event.detail === 0)
                        onClick(event);
                    }}
                    onDragStart={(event) => {
                      didDrag.current = true;
                      setMenuOpen(false);
                      onDragStart(event);
                    }}
                    onDragEnd={onDragEnd}
                  >
                    <KebabMenuIcon
                      width={2}
                      height={10}
                      color='strong'
                      aria-hidden='true'
                    />
                  </button>
                )}
              />
            )}
          />
        )}
      </div>
    </div>
  );
}

function MobileExperienceHeader({
  items,
  menuLabel,
}: {
  items: ActionMenuItem[];
  menuLabel: string;
}) {
  const [backRequested, setBackRequested] = useState(false);

  return (
    <>
      <header className='flex h-14 items-center justify-between'>
        <div className='flex min-w-0 flex-1 items-center gap-2'>
          <button
            type='button'
            aria-label='뒤로가기'
            className='flex size-6 shrink-0 cursor-pointer items-center justify-center'
            onClick={() => setBackRequested(true)}
          >
            <ChevronLeftIcon
              width={24}
              height={24}
              color='strong'
              aria-hidden='true'
            />
          </button>
          <h6
            className={`truncate ${text.body.body1.semibold} ${color.text.default}`}
          >
            나의 경험
          </h6>
        </div>
        {items.length > 0 && (
          <ActionMenu
            items={items}
            density='compact'
            side='bottom'
            align='end'
            submenuMode='inline'
            trigger={(props) => (
              <button
                {...props}
                type='button'
                aria-label={menuLabel}
                className='flex size-6 shrink-0 cursor-pointer items-center justify-center'
              >
                <KebabMenuIcon
                  width={2}
                  height={10}
                  color='strong'
                  aria-hidden='true'
                />
              </button>
            )}
          />
        )}
      </header>
      <div
        role='status'
        className={`${text.caption.caption1.regular} ${color.text.secondary}`}
      >
        {backRequested && '뒤로가기 버튼을 눌렀어요.'}
      </div>
    </>
  );
}

export function ExperienceListSidebarExample() {
  const [groups, setGroups] = useState<Group[]>([
    {
      id: 1,
      name: '새로운 그룹 1',
      expanded: true,
      activities: [{ id: 1, name: '새로운 활동 1' }],
    },
    { id: unclassifiedId, name: '미분류', expanded: true, activities: [] },
  ]);
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [selectedActivityId, setSelectedActivityId] = useState<number | null>(
    1,
  );
  const [deleteTarget, setDeleteTarget] = useState<SidebarItem | null>(null);
  const [dragging, setDragging] = useState<SidebarItem | null>(null);
  const [hint, setHint] = useState<DropHint | null>(null);
  const groupCounter = useRef(1);
  const activityCounter = useRef(1);
  const draggingRef = useRef<SidebarItem | null>(null);
  const listId = useId();
  const selectedGroup = groups.find(({ id }) => id === selectedGroupId);
  const activities = groups.flatMap((group) => group.activities);
  const selectedActivity = selectedGroup
    ? selectedGroup.activities[0]
    : (activities.find(({ id }) => id === selectedActivityId) ?? activities[0]);
  const emptyGroup = selectedActivity
    ? undefined
    : (selectedGroup ?? groups[0]);
  const detailGroup = selectedActivity
    ? groups.find(({ activities }) => activities.includes(selectedActivity))
    : emptyGroup;

  const mobileModal = useSyncExternalStore(
    subscribeToModalViewport,
    getMobileModalViewport,
    () => false,
  );
  const groupToDelete = groups.find(({ id }) => id === deleteTarget?.groupId);
  const activityToDelete = groupToDelete?.activities.find(
    ({ id }) => id === deleteTarget?.activityId,
  );
  const deleteConfirm =
    deleteTarget?.activityId === undefined
      ? getExperienceDeleteConfirm(
          'group',
          groupToDelete?.name ?? '',
          mobileModal,
        )
      : getExperienceDeleteConfirm(
          'activity',
          activityToDelete?.name ?? '',
          mobileModal,
        );

  function selectActivity(activityId: number) {
    setSelectedActivityId(activityId);
    setSelectedGroupId(null);
  }

  function selectGroup(group: Group) {
    const firstActivity = group.activities[0];
    if (firstActivity) {
      selectActivity(firstActivity.id);
    } else {
      setSelectedGroupId(group.id);
      setSelectedActivityId(null);
    }
  }

  function addActivity(groupId: number, afterActivityId?: number) {
    const id = ++activityCounter.current;
    const added = { id, name: `새로운 활동 ${id}` };
    setGroups((current) =>
      current.map((group) =>
        group.id === groupId
          ? {
              ...group,
              expanded: true,
              activities:
                afterActivityId === undefined
                  ? [...group.activities, added]
                  : insertRelative(
                      group.activities,
                      added,
                      afterActivityId,
                      'after',
                    ),
            }
          : group,
      ),
    );
    selectActivity(id);
  }

  function renameActivity(activityId: number, name: string) {
    setGroups((current) =>
      current.map((group) => ({
        ...group,
        activities: group.activities.map((activity) =>
          activity.id === activityId ? { ...activity, name } : activity,
        ),
      })),
    );
  }

  function moveItem(source: SidebarItem, target: DropHint) {
    setGroups((current) => {
      const sourceGroup = current.find(({ id }) => id === source.groupId);
      if (!sourceGroup) return current;

      if (source.activityId === undefined) {
        if (target.placement === 'inside') return current;
        return insertRelative(
          current,
          sourceGroup,
          target.groupId,
          target.placement,
        );
      }

      const activity = sourceGroup.activities.find(
        ({ id }) => id === source.activityId,
      );
      if (!activity) return current;
      return current.map((group) => {
        const activities = group.activities.filter(
          ({ id }) => id !== activity.id,
        );
        if (group.id !== target.groupId) {
          return group.id === source.groupId ? { ...group, activities } : group;
        }
        const next =
          target.activityId === undefined || target.placement === 'inside'
            ? [...activities, activity]
            : insertRelative(
                activities,
                activity,
                target.activityId,
                target.placement,
              );
        return { ...group, expanded: true, activities: next };
      });
    });
  }

  function groupMoveMenuItem(item: SidebarItem): ActionMenuItem {
    return {
      value: 'move',
      label: '그룹 이동',
      submenu: groups
        .filter(({ id }) => id !== item.groupId)
        .map((target) => ({
          value: String(target.id),
          label: target.name || '그룹명을 입력해 주세요.',
          onSelect: () =>
            moveItem(item, { groupId: target.id, placement: 'inside' }),
        })),
    };
  }

  function finishDrag() {
    draggingRef.current = null;
    setDragging(null);
    setHint(null);
  }

  function startDrag(event: DragEvent<HTMLButtonElement>, source: SidebarItem) {
    const row = event.currentTarget.closest<HTMLElement>('[data-sidebar-row]');
    if (!row) return;

    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', row.innerText);
    const rect = row.getBoundingClientRect();
    const preview = row.cloneNode(true) as HTMLElement;
    preview
      .querySelectorAll('[id]')
      .forEach((element) => element.removeAttribute('id'));
    preview.querySelector(`.${styles.experienceSidebarActions}`)?.remove();
    preview.classList.add(styles.activityBlockDragPreview);
    preview.setAttribute('aria-hidden', 'true');
    preview.style.left = `${rect.left + 4}px`;
    preview.style.top = `${rect.top}px`;
    preview.style.width = `${rect.width - 8}px`;
    document.body.append(preview);
    event.dataTransfer.setDragImage(
      preview,
      event.clientX - rect.left - 4,
      event.clientY - rect.top,
    );
    requestAnimationFrame(() => preview.remove());

    draggingRef.current = source;
    setDragging(source);
  }

  function dropEvents(target: SidebarItem) {
    return {
      onDragOver(event: DragEvent<HTMLDivElement>) {
        const source = draggingRef.current;
        if (!source) return;
        event.preventDefault();
        const next = getDropHint(source, target, event);
        event.dataTransfer.dropEffect = next ? 'move' : 'none';
        setHint(next);
      },
      onDragLeave(event: DragEvent<HTMLDivElement>) {
        if (
          event.relatedTarget instanceof Node &&
          event.currentTarget.contains(event.relatedTarget)
        )
          return;
        setHint((current) =>
          current?.groupId === target.groupId &&
          current.activityId === target.activityId
            ? null
            : current,
        );
      },
      onDrop(event: DragEvent<HTMLDivElement>) {
        const source = draggingRef.current;
        if (!source) return;
        event.preventDefault();
        const targetHint = getDropHint(source, target, event);
        if (targetHint) moveItem(source, targetHint);
        finishDrag();
      },
    };
  }

  function deleteItem(target: SidebarItem) {
    const removed = groups.find(({ id }) => id === target.groupId);
    if (!removed) return;
    const { activityId } = target;
    if (activityId === undefined) {
      setGroups((current) =>
        current
          .filter(({ id }) => id !== target.groupId)
          .map((group) =>
            group.id === unclassifiedId
              ? {
                  ...group,
                  activities: [...group.activities, ...removed.activities],
                }
              : group,
          ),
      );
      if (selectedGroupId === target.groupId) setSelectedGroupId(null);
    } else {
      setGroups((current) =>
        current.map((group) =>
          group.id === target.groupId
            ? {
                ...group,
                activities: group.activities.filter(
                  ({ id }) => id !== activityId,
                ),
              }
            : group,
        ),
      );
      if (selectedActivityId === activityId) setSelectedActivityId(null);
    }
  }

  const detailMenuItems: ActionMenuItem[] = [];
  if (detailGroup && selectedActivity) {
    const target = { groupId: detailGroup.id, activityId: selectedActivity.id };
    detailMenuItems.push(groupMoveMenuItem(target), {
      value: 'delete',
      label: '활동 삭제',
      onSelect: () => setDeleteTarget(target),
    });
  } else if (detailGroup && detailGroup.id !== unclassifiedId) {
    detailMenuItems.push({
      value: 'delete',
      label: '삭제',
      onSelect: () => setDeleteTarget({ groupId: detailGroup.id }),
    });
  }

  return (
    <Grid title='경험 그룹명·활동명'>
      <Card title='경험 리스트 사이드바' compact>
        <div className='flex min-w-0 flex-col gap-1'>
          {groups.map((group) => {
            const groupItem = { groupId: group.id };
            const isUnclassified = group.id === unclassifiedId;
            const groupHint =
              hint?.groupId === group.id && hint.activityId === undefined
                ? hint.placement
                : undefined;
            const activitiesId = `${listId}-${group.id}`;
            return (
              <div
                key={group.id}
                data-sidebar-group
                data-drop-position={groupHint}
                className={styles.experienceSidebarGroup}
              >
                <SidebarRow
                  name={group.name}
                  label='그룹'
                  selected={emptyGroup?.id === group.id}
                  dragging={
                    dragging?.groupId === group.id &&
                    dragging.activityId === undefined
                  }
                  unclassified={isUnclassified}
                  dropEvents={dropEvents(groupItem)}
                  menuItems={[
                    {
                      value: 'delete',
                      label: '삭제',
                      onSelect: () => setDeleteTarget(groupItem),
                    },
                  ]}
                  onSelect={() => selectGroup(group)}
                  onSave={(name) =>
                    setGroups((current) =>
                      current.map((item) =>
                        item.id === group.id ? { ...item, name } : item,
                      ),
                    )
                  }
                  onAdd={() => {
                    const id = ++groupCounter.current;
                    const added = {
                      id,
                      name: `새로운 그룹 ${id}`,
                      expanded: true,
                      activities: [],
                    };
                    setGroups((current) =>
                      insertRelative(
                        current,
                        added,
                        group.id,
                        isUnclassified ? 'before' : 'after',
                      ),
                    );
                    selectGroup(added);
                  }}
                  onDragStart={(event) => startDrag(event, groupItem)}
                  onDragEnd={finishDrag}
                >
                  <button
                    type='button'
                    aria-label={group.name || '그룹'}
                    aria-expanded={group.expanded}
                    aria-controls={activitiesId}
                    className='flex size-4 shrink-0 cursor-pointer items-center justify-center'
                    onClick={() =>
                      setGroups((current) =>
                        current.map((item) =>
                          item.id === group.id
                            ? { ...item, expanded: !item.expanded }
                            : item,
                        ),
                      )
                    }
                  >
                    <ChevronDownSmallIcon
                      aria-hidden='true'
                      color='default'
                      className={`transition-transform ${group.expanded ? 'rotate-0' : '-rotate-90'}`}
                    />
                  </button>
                </SidebarRow>
                <div
                  id={activitiesId}
                  hidden={!group.expanded || group.activities.length === 0}
                >
                  <div className='flex min-w-0 flex-col gap-1'>
                    {group.expanded &&
                      group.activities.map((activity) => {
                        const item = {
                          groupId: group.id,
                          activityId: activity.id,
                        };
                        const activityHint =
                          hint?.activityId === activity.id
                            ? hint.placement
                            : undefined;
                        return (
                          <div
                            key={activity.id}
                            data-sidebar-activity
                            data-drop-position={activityHint}
                            className={styles.experienceSidebarActivity}
                          >
                            <SidebarRow
                              name={activity.name}
                              label='활동'
                              selected={selectedActivity?.id === activity.id}
                              dragging={dragging?.activityId === activity.id}
                              dropEvents={dropEvents(item)}
                              menuItems={[
                                groupMoveMenuItem(item),
                                {
                                  value: 'delete',
                                  label: '삭제',
                                  onSelect: () => setDeleteTarget(item),
                                },
                              ]}
                              onSelect={() => selectActivity(activity.id)}
                              onSave={(name) =>
                                renameActivity(activity.id, name)
                              }
                              onAdd={() => addActivity(group.id, activity.id)}
                              onDragStart={(event) => startDrag(event, item)}
                              onDragEnd={finishDrag}
                            />
                          </div>
                        );
                      })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
      <Card
        title={
          emptyGroup ? '경험 리스트 · 빈 그룹' : '경험 리스트 헤더 · 활동명'
        }
        compact
      >
        <div className={selectedActivity ? undefined : 'md:hidden'}>
          <div className='md:hidden'>
            <MobileExperienceHeader
              key={
                selectedActivity
                  ? `activity-${selectedActivity.id}`
                  : `group-${detailGroup?.id}`
              }
              items={detailMenuItems}
              menuLabel={selectedActivity ? '활동 메뉴' : '그룹 메뉴'}
            />
            {detailGroup && (
              <p
                className={`wrap-anywhere ${selectedActivity ? 'pt-1' : ''} ${text.caption.caption1.regular} ${color.text.secondary}`}
              >
                {detailGroup.name} &gt;
              </p>
            )}
          </div>
          {selectedActivity && (
            <div
              className={`${styles.experienceSidebarDetailName} ${color.text.default}`}
            >
              <ExperienceName
                key={selectedActivity.id}
                label='활동명'
                value={selectedActivity.name}
                onSave={(name) => renameActivity(selectedActivity.id, name)}
                placeholder='활동명을 입력해 주세요.'
              />
            </div>
          )}
        </div>
        {emptyGroup && (
          <EmptyState
            type='section'
            className='my-auto py-6'
            message='아직 이 그룹 안에 정리된 활동이 없어요.'
            action={
              <ActionButton
                size='xl'
                variant='elevated'
                className={styles.experienceSidebarEmptyAction}
                icon={<PlusIcon />}
                onClick={() => addActivity(emptyGroup.id)}
              >
                새로운 활동 추가
              </ActionButton>
            }
          />
        )}
      </Card>
      <ConfirmModal
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        {...deleteConfirm}
        panelClassName={styles.experienceSidebarDeleteModal}
        showDescription
        onConfirm={() => {
          if (deleteTarget) deleteItem(deleteTarget);
        }}
      />
    </Grid>
  );
}
