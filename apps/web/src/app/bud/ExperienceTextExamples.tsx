'use client';

import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type DragEvent,
  type HTMLAttributes,
  type SetStateAction,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { animate } from 'framer-motion';
import { color, radius, text } from '@bud-design/tokens';
import {
  CheckIcon,
  ChevronDownSmallIcon,
  KebabMenuIcon,
  PlusIcon,
} from '@bud-design/icons';
import {
  Accordion,
  ActionButton,
  ActionMenu,
  ActivityPreview,
  ActivityPreviewSection,
  ConfirmModal,
  EmptyState,
  IconButton,
  TextField,
  Toggle,
  Tooltip,
  type ActionMenuItem,
  type ActivityPreviewItem,
} from '@bud-design/ui';
import {
  TextFieldExampleCard as Card,
  TextFieldExampleGrid as Grid,
} from './TextFieldExampleGrid';
import {
  activitySections,
  freeActivityBlock,
  getBodyAdditions,
  getSectionAdditions,
  type ActivitySectionKind,
  type BlockContent,
} from './ExperienceListTemplates';
import {
  blockHeight,
  findActivityBlockLocation,
  getActivityDropInsertion,
  getActivityDropTarget,
  isInBlock,
  resolveActivityDropHint,
  resolveSectionTouchDropHint,
  type ActivityDropHint,
  type DropKind,
} from './ExperienceListDrag';
import * as styles from './TextFieldExamples.css';
import {
  caretAtPoint,
  ExperienceListSidebarExample,
} from './ExperienceListSidebarExample';
import { useActivitySectionTouchDrag } from './useActivitySectionTouchDrag';
import { MapZoomController } from './MapZoomController';
import { useExperienceMapDrag, type MapDropHint } from './useExperienceMapDrag';
import {
  ExperienceSelectionDeleteButton,
  ExperienceViewActions,
} from './ExperienceViewActions';
import {
  getExperienceDeleteConfirm,
  getExperienceSelectionDeleteConfirm,
} from './modalExampleData';
import {
  easeMapZoom,
  interpolateZoomPercent,
  layoutExperiencePreview,
  percentForZoom,
  zoomForPercent,
  type MapPreviewNode,
} from './ExperienceViewMapLayout';

const nameLimit = 20;
const bodyLimit = 500;
const period = '진행 기간: 2023.09 ~ 2023.12 (4개월)';
const detailPrompt =
  '어떤 계기로 이 활동을 시작했으며, 최종적으로 달성하고자 한 목표는 무엇인가요?';
const mobileDetailPrompt =
  '어떤 계기로 이 경험을 시작했으며, 최종적으로 달성하고자 한 목표는 무엇인가요?';
const summaryPrompt = '문제해결 에피소드를 한 줄로 요약해 주세요.';

const importedMapBody = [
  '프로젝트 초기에 사용자 인터뷰를 진행하고 업무 흐름을 정리했어요. 반복해서 나오는 불편을 유형별로 나눈 뒤 발생 빈도와 영향 범위를 비교했어요.',
  '인터뷰에서 확인한 사례를 팀에 공유하고, 바뀐 흐름을 검증할 수 있도록 기존 화면과 새로운 화면을 비교하는 테스트를 준비했어요.',
  '테스트에서는 참여자가 과제를 완료하기까지 걸린 시간과 중간에 도움을 요청한 횟수를 기록했어요. 중간 결과를 바탕으로 안내 문구와 입력 순서를 다듬었어요.',
  '개발 과정에서는 회의록에 결정 이유와 보류 항목을 남겼어요. 우선 적용할 변경사항을 정하고, 운영팀과 함께 배포 후 확인할 항목을 문서로 정리했어요.',
  '배포 후에는 반복 문의와 처리 시간을 이전 주의 수치와 비교했어요. 수치가 달라진 항목은 다시 사용자 의견을 모아 원인을 확인하고 다음 개선 목록에 추가했어요.',
  '마지막으로 프로젝트의 시작부터 검증까지 진행한 일을 단계별로 기록했어요. 새로 합류한 팀원도 같은 기준으로 결과를 해석할 수 있도록 사례와 결정 배경을 함께 남겼어요.',
  '이 본문은 이전 경험 기록을 옮긴 예시예요. 내용을 줄이거나 범위를 선택해 교체할 수 있고, 입력 한도를 넘긴 기존 문장은 그대로 보존돼요.',
].join('\n');

type ListBlock = Omit<BlockContent, 'children'> & {
  id: number;
  value: string;
  children: ListBlock[];
};
type UpdateBlocks = (update: (current: ListBlock[]) => ListBlock[]) => void;

function createListBlocks(
  contents: readonly BlockContent[],
  createId: () => number,
): ListBlock[] {
  return contents.map(({ children = [], ...content }) => ({
    ...content,
    id: createId(),
    value: '',
    children: createListBlocks(children, createId),
  }));
}
type BlockLocation = { parentId: number | null; index: number };
type DropTarget = BlockLocation & { depth: number };
type BlockSource = BlockLocation & { block: ListBlock };
type EditorFocus = {
  id: number;
  caret: number;
  selectAll?: boolean;
  value?: string;
  past?: string[];
  future?: string[];
};

type PreviewGroup = { id: string; name: string };
type PreviewActivity = {
  id: number;
  group: string;
  name: string;
  blocks: ListBlock[];
};
type ExperienceSnapshot = {
  activities: PreviewActivity[];
  selectedActivityId: number | null;
  groups: PreviewGroup[];
};
type BlockHistory = {
  present: ExperienceSnapshot;
  past: ExperienceSnapshot[];
  future: ExperienceSnapshot[];
};

const initialActivityName = '새로운 활동 1';
const unclassifiedGroup = { id: 'unclassified', name: '미분류' };
const groupPlaceholder = '그룹명을 입력해 주세요.';
const activityPlaceholder = '활동명을 입력해 주세요.';
const emptyActivityBlocks: ListBlock[] = [];
type MoveActivityBlock = (
  source: BlockSource,
  target: DropTarget,
  edit?: { value: string; caret: number; outdent?: boolean },
) => void;
type BlockDrag = BlockSource & { hint: ActivityDropHint | null };

function updateSiblingList(
  blocks: ListBlock[],
  parentId: number | null,
  update: (current: ListBlock[]) => ListBlock[],
): ListBlock[] {
  if (parentId === null) return update(blocks);
  return blocks.map((block) =>
    block.id === parentId
      ? { ...block, children: update(block.children) }
      : block.children.length
        ? {
            ...block,
            children: updateSiblingList(block.children, parentId, update),
          }
        : block,
  );
}

function setActivityBlockDragImage(event: DragEvent<HTMLButtonElement>) {
  const row = event.currentTarget.closest<HTMLElement>('[data-activity-row]');
  if (!row) return;

  const { left, top, width } = row.getBoundingClientRect();
  const inset = 4;
  const preview = row.cloneNode(true) as HTMLElement;
  preview.querySelector(`.${styles.activityBlockMenu}`)?.remove();
  preview.setAttribute('aria-hidden', 'true');
  preview.classList.add(styles.activityBlockDragPreview, text.textfield);
  preview.style.left = `${left + inset}px`;
  preview.style.top = `${top}px`;
  preview.style.width = `${Math.max(width - inset * 2, 0)}px`;
  document.body.append(preview);
  event.dataTransfer.setDragImage(
    preview,
    event.clientX - left - inset,
    event.clientY - top,
  );
  requestAnimationFrame(() => preview.remove());
}

function ActivityBlockMenu({
  label,
  items,
  dragging,
  mobileSection,
  instructionsId,
  onDragStart,
  onDragEnd,
  onMove,
}: {
  label: string;
  items: ActionMenuItem[];
  dragging: boolean;
  mobileSection: boolean;
  instructionsId?: string;
  onDragStart: (event: DragEvent<HTMLButtonElement>) => void;
  onDragEnd: () => void;
  onMove: (event: KeyboardEvent<HTMLButtonElement>, offset: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const didDrag = useRef(false);

  return (
    <ActionMenu
      className={styles.activityBlockMenu}
      items={items}
      density='compact'
      side={mobileSection ? 'bottom' : 'left'}
      align={mobileSection ? 'end' : 'center'}
      open={open}
      onOpenChange={setOpen}
      trigger={({ ref, onClick, onKeyDown, ...menuProps }) => (
        <Tooltip
          label='드래그해서 옮기기'
          interactive={false}
          disabled={open || dragging || mobileSection}
          aria-describedby={instructionsId}
          trigger={({ ref: tooltipRef, ...tooltipProps }) => (
            <button
              {...menuProps}
              {...tooltipProps}
              ref={(element) => {
                ref(element);
                tooltipRef(element);
              }}
              type='button'
              draggable={!mobileSection}
              className={styles.activityBlockDragHandle}
              aria-label={label}
              onPointerDown={() => {
                didDrag.current = false;
              }}
              onClick={(event) => {
                if (!didDrag.current || event.detail === 0) onClick(event);
              }}
              onDragStart={(event) => {
                didDrag.current = true;
                setOpen(false);
                onDragStart(event);
              }}
              onDragEnd={onDragEnd}
              onKeyDown={(event) => {
                if (
                  event.altKey &&
                  (event.key === 'ArrowUp' || event.key === 'ArrowDown')
                ) {
                  event.preventDefault();
                  setOpen(false);
                  onMove(event, event.key === 'ArrowUp' ? -1 : 1);
                  return;
                }
                onKeyDown(event);
              }}
            >
              <KebabMenuIcon
                width={2}
                height={10}
                aria-hidden='true'
                focusable={false}
              />
            </button>
          )}
        />
      )}
    />
  );
}

const touchLayoutQuery = '(hover: none) and (pointer: coarse)';

function subscribeToTouchLayout(onChange: () => void) {
  const query = window.matchMedia(touchLayoutQuery);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function isTouchLayout() {
  return window.matchMedia(touchLayoutQuery).matches;
}

type ExperienceView = 'list' | 'map';

type ActivityWorkspace = {
  view: ExperienceView;
  mobile: boolean;
  renderToggle: (onChange: (view: ExperienceView) => void) => ReactNode;
  onViewChange: (view: ExperienceView) => void;
  tabId: (view: ExperienceView) => string;
  panelId: (view: ExperienceView) => string;
};

function ActivityBlocks({
  heading,
  initialBlocks,
  appearance = 'block',
  className,
  workspace,
}: {
  heading?: string;
  initialBlocks: readonly BlockContent[];
  appearance?: 'block' | 'dropdown' | 'sections';
  className?: string;
  workspace?: ActivityWorkspace;
}) {
  const isDropdown = appearance === 'dropdown';
  const touchLayout = useSyncExternalStore(
    subscribeToTouchLayout,
    isTouchLayout,
    () => false,
  );
  const mobileSections = appearance === 'sections' && touchLayout;
  const [initialState] = useState(() => {
    let id = 0;
    const blocks = createListBlocks(initialBlocks, () => id++);
    return { blocks, nextId: id };
  });
  const [{ present, past, future }, setHistory] = useState<BlockHistory>(
    () => ({
      present: {
        activities: [
          {
            id: 1,
            group: 'group',
            name: initialActivityName,
            blocks: initialState.blocks,
          },
        ],
        selectedActivityId: 1,
        groups: [
          { id: 'group', name: '새로운 그룹 1' },
          { id: 'group-2', name: '새로운 그룹 2' },
          { id: 'group-3', name: '새로운 그룹 3' },
          unclassifiedGroup,
        ],
      },
      past: [],
      future: [],
    }),
  );
  const { activities, groups, selectedActivityId } = present;
  const selectedActivity = activities.find(
    ({ id }) => id === selectedActivityId,
  );
  const currentGroup =
    groups.find(({ id }) => id === selectedActivity?.group) ?? groups[0];
  const blocks = selectedActivity?.blocks ?? emptyActivityBlocks;
  const [selectedMapIds, setSelectedMapIds] = useState<Set<string> | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'activity'; id: number }
    | { kind: 'group'; id: string }
    | { kind: 'selection' }
    | null
  >(null);
  const [lastView, setLastView] = useState(workspace?.view);
  if (workspace?.view !== lastView) {
    setLastView(workspace?.view);
    if (selectedMapIds !== null) setSelectedMapIds(null);
  }
  const [drag, setDrag] = useState<BlockDrag | null>(null);
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>(() =>
    Object.fromEntries(
      initialState.blocks.slice(1).map(({ id }) => [id, true]),
    ),
  );

  const editor = useRef<HTMLDivElement>(null);
  const workspaceRoot = useRef<HTMLDivElement>(null);
  const activityCounter = useRef(1);
  const [editRequest, requestEdit] = useState<EditorFocus | null>(null);
  const dropHint = useRef<ActivityDropHint | null>(null);
  const touchSource = useRef<BlockSource | null>(null);
  const baseDepth = appearance === 'sections' ? 0 : 1;

  function commit(update: (current: ExperienceSnapshot) => ExperienceSnapshot) {
    setHistory((current) => {
      const next = update(current.present);
      if (next === current.present) return current;
      return {
        present: next,
        past: [...current.past, current.present],
        future: [],
      };
    });
  }

  function updateActivityBlocks(
    id: number,
    update: Parameters<UpdateBlocks>[0],
  ) {
    commit((current) => {
      const activity = current.activities.find((item) => item.id === id);
      if (!activity) return current;
      const next = update(activity.blocks);
      if (next === activity.blocks) return current;
      return {
        ...current,
        activities: current.activities.map((item) =>
          item === activity ? { ...item, blocks: next } : item,
        ),
      };
    });
  }

  const setBlocks: UpdateBlocks = (update) => {
    if (selectedActivityId !== null)
      updateActivityBlocks(selectedActivityId, update);
  };

  function selectActivity(id: number | null) {
    requestEdit(null);
    setHistory((current) => ({
      ...current,
      present: { ...current.present, selectedActivityId: id },
    }));
  }

  function addActivity(group: string) {
    const id = ++activityCounter.current;
    commit((current) => ({
      ...current,
      selectedActivityId: id,
      activities: [
        ...current.activities,
        { id, group, name: '새로운 활동 ' + id, blocks: [] },
      ],
    }));
  }

  function renameMapTitle(node: MapPreviewNode, name: string) {
    commit((current) => {
      if (node.activityId !== undefined) {
        return {
          ...current,
          activities: current.activities.map((activity) =>
            activity.id === node.activityId ? { ...activity, name } : activity,
          ),
        };
      }
      return {
        ...current,
        groups: current.groups.map((group) =>
          group.id === node.id ? { ...group, name } : group,
        ),
      };
    });
  }

  function moveMapGroup(
    sourceId: string,
    targetId: string,
    place: 'before' | 'after',
  ) {
    commit((current) => {
      const sourceIndex = current.groups.findIndex(({ id }) => id === sourceId);
      const targetIndex = current.groups.findIndex(({ id }) => id === targetId);
      if (
        sourceIndex < 0 ||
        targetIndex < 0 ||
        sourceId === unclassifiedGroup.id ||
        targetId === unclassifiedGroup.id
      )
        return current;
      const afterIndex = targetIndex + (place === 'after' ? 1 : 0);
      const index = afterIndex - (sourceIndex < afterIndex ? 1 : 0);
      if (index === sourceIndex) return current;
      const groups = [...current.groups];
      const [group] = groups.splice(sourceIndex, 1);
      groups.splice(index, 0, group);
      return { ...current, groups };
    });
  }

  function moveMapActivity(
    id: number,
    target: MapPreviewNode,
    place: DropKind,
  ) {
    commit((current) => {
      const source = current.activities.find((activity) => activity.id === id);
      const destination = current.activities.find(
        (activity) => activity.id === target.activityId,
      );
      const group =
        destination?.group ??
        current.groups.find(({ id }) => id === target.id)?.id;
      if (!source || !group || (!destination && group === source.group))
        return current;

      const remaining = current.activities.filter(
        (activity) => activity !== source,
      );
      const index = destination
        ? remaining.indexOf(destination) + (place === 'after' ? 1 : 0)
        : remaining.length;
      const activities = [...remaining];
      activities.splice(index, 0, { ...source, group });
      return { ...current, activities };
    });
  }

  function removeActivitiesAndBlocks(ids: Set<string>) {
    commit((current) => {
      const isRemovedGroup = (id: string) =>
        id !== unclassifiedGroup.id && ids.has(id);
      const remaining = current.activities
        .filter(({ id }) => !ids.has(activityMapId(id)))
        .map((activity) => ({
          ...activity,
          group: isRemovedGroup(activity.group)
            ? unclassifiedGroup.id
            : activity.group,
          blocks: removeSelectedMapBlocks(activity.blocks, ids),
        }));
      return {
        activities: remaining,
        groups: current.groups.filter(({ id }) => !isRemovedGroup(id)),
        selectedActivityId: remaining.some(
          ({ id }) => id === current.selectedActivityId,
        )
          ? current.selectedActivityId
          : null,
      };
    });
  }

  function restoreBlocks(redo: boolean) {
    requestEdit(null);
    if (workspace) {
      setSelectedMapIds(null);
      workspaceRoot.current?.focus({ preventScroll: true });
    } else {
      const element = editor.current;
      if (element && !element.contains(element.ownerDocument.activeElement))
        element.focus({ preventScroll: true });
    }
    setHistory((current) => {
      const { present, past, future } = current;
      const restored = (redo ? future : past).at(-1);
      if (!restored) return current;
      return {
        present: restored,
        past: redo ? [...past, present] : past.slice(0, -1),
        future: redo ? future.slice(0, -1) : [...future, present],
      };
    });
  }

  function focusBeforeDeletedBlock(id: number) {
    let previous: EditorFocus | null = null;
    function visit(items: ListBlock[], depth: number): boolean {
      for (const item of items) {
        if (item.id === id) return true;
        previous = depth > 0 ? { id: item.id, caret: item.value.length } : null;
        if (visit(item.children, depth + 1)) return true;
      }
      return false;
    }
    if (visit(blocks, baseDepth)) requestEdit(previous);
  }

  function rememberDropHint(next: ActivityDropHint | null) {
    if (
      dropHint.current?.targetId === next?.targetId &&
      dropHint.current?.kind === next?.kind
    )
      return;
    dropHint.current = next;
    setDrag((current) => current && { ...current, hint: next });
  }

  function clearDrag() {
    touchSource.current = null;
    dropHint.current = null;
    setDrag(null);
  }

  function showDropHint(event: DragEvent<HTMLDivElement>) {
    if (!drag || !(event.target instanceof Element)) return;
    const hint = resolveActivityDropHint(
      blocks,
      drag.block.id,
      baseDepth,
      event.target,
      event.currentTarget,
      event.clientY,
      dropHint.current,
    );
    event.preventDefault();
    if (hint !== undefined) rememberDropHint(hint);
    event.dataTransfer.dropEffect = dropHint.current ? 'move' : 'none';
  }

  function leaveEditor(event: DragEvent<HTMLDivElement>) {
    if (
      !drag ||
      (event.relatedTarget instanceof Node &&
        event.currentTarget.contains(event.relatedTarget))
    )
      return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (
      event.clientX >= bounds.left &&
      event.clientX < bounds.right &&
      event.clientY >= bounds.top &&
      event.clientY < bounds.bottom
    )
      return;
    rememberDropHint(null);
  }

  function dropActivityBlock(event: DragEvent<HTMLDivElement>) {
    if (!drag) return;
    event.preventDefault();
    const target = !(event.target instanceof Element)
      ? null
      : getActivityDropTarget(
          blocks,
          drag.block.id,
          baseDepth,
          event.target,
          event.currentTarget,
          dropHint.current,
        );
    if (target) moveActivityBlock(drag, target);
    else clearDrag();
  }

  const moveActivityBlock: MoveActivityBlock = (source, target, edit) => {
    const sameList = source.parentId === target.parentId;
    const index =
      sameList && source.index < target.index ? target.index - 1 : target.index;
    if (edit) {
      const { block, parentId } = source;
      if (edit.value !== block.value) {
        setBlocks((current) =>
          updateSiblingList(current, parentId, (items) =>
            items.map((item) =>
              item.id === block.id ? { ...item, value: edit.value } : item,
            ),
          ),
        );
      }
      requestEdit({ id: block.id, caret: edit.caret });
    }
    setBlocks((current) => {
      let moved: ListBlock | undefined;
      const remaining = updateSiblingList(current, source.parentId, (items) => {
        const position = items.findIndex(({ id }) => id === source.block.id);
        if (position === -1) return items;
        moved = items[position];
        if (edit?.outdent) {
          moved = { ...moved, children: items.slice(position + 1) };
          return items.slice(0, position);
        }
        return items.filter(({ id }) => id !== source.block.id);
      });
      if (!moved) return current;
      const movedBlock = {
        ...moved,
        sectionKind:
          target.depth === 0 ? (moved.sectionKind ?? 'free') : undefined,
        bulleted: target.depth > 0,
      };
      return updateSiblingList(remaining, target.parentId, (items) => [
        ...items.slice(0, index),
        movedBlock,
        ...items.slice(index),
      ]);
    });
    clearDrag();
  };
  function startDrag(source: BlockSource) {
    dropHint.current = null;
    setDrag({ ...source, hint: null });
  }

  function touchHint(source: BlockSource, x: number, y: number) {
    const target =
      document
        .elementFromPoint(x, y)
        ?.closest<HTMLElement>('[data-activity-section]') ?? null;
    return resolveSectionTouchDropHint(
      blocks,
      source.block.id,
      editor.current?.contains(target) ? target : null,
      y,
      dropHint.current,
    );
  }

  const sectionDisclosure = mobileSections
    ? {
        collapsed,
        toggle(id: number) {
          setCollapsed((current) => ({ ...current, [id]: !current[id] }));
        },
      }
    : undefined;
  const touchEvents = useActivitySectionTouchDrag(editor, {
    onTap: sectionDisclosure?.toggle,
    onStart(sectionId) {
      if (baseDepth !== 0) return;
      const index = blocks.findIndex((block) => block.id === sectionId);
      if (index < 0) return;
      const source = { block: blocks[index], parentId: null, index };
      touchSource.current = source;
      startDrag(source);
    },
    onMove(x, y) {
      if (touchSource.current)
        rememberDropHint(touchHint(touchSource.current, x, y));
    },
    onDrop(x, y) {
      const source = touchSource.current;
      const hint = source && touchHint(source, x, y);
      const target =
        source &&
        hint &&
        getActivityDropInsertion(blocks, source.block.id, 0, hint);
      if (source && target) moveActivityBlock(source, target);
      else clearDrag();
    },
    onCancel: clearDrag,
  });

  const nextId = useRef(initialState.nextId);
  const instructionsId = useId();

  const list = (
    <div
      ref={editor}
      {...(workspace && {
        id: workspace.panelId('list'),
        role: 'tabpanel',
        'aria-labelledby': workspace.tabId('list'),
      })}
      tabIndex={-1}
      {...touchEvents}
      onDragOver={showDropHint}
      onDragLeave={leaveEditor}
      onDrop={dropActivityBlock}
      onKeyDown={(event) => {
        if (!isUndoKey(event)) return;
        event.preventDefault();
        restoreBlocks(event.shiftKey);
      }}
      className={`flex min-w-0 flex-col gap-2 focus:outline-none ${isDropdown ? styles.activityDropdownContent : ''} ${className ?? ''}`}
    >
      {heading && selectedActivity && (
        <h6
          className={`${workspace ? `mb-5 hidden md:block ${text.header.h5}` : text.body.body2.semibold} ${color.text.default}`}
        >
          {workspace ? selectedActivity.name || activityPlaceholder : heading}
        </h6>
      )}
      <p id={instructionsId} className='sr-only'>
        Enter로 블록을 나누고 Shift+Enter로 줄을 바꿉니다. Tab으로 들여쓰고
        Escape로 편집을 취소합니다. 빈 하위 블록에서는 Backspace로 내어씁니다.
      </p>
      <div
        className={
          isDropdown || appearance === 'sections' || !blocks.length
            ? 'min-w-0'
            : `min-w-0 border ${color.bg.default} ${radius.lg} ${color.border.placeholder} ${styles.activityBlockPadding}`
        }
      >
        {selectedActivity ? (
          <ActivityBlockList
            key={selectedActivityId}
            blocks={blocks}
            updateBlocks={setBlocks}
            drag={drag}
            startDrag={startDrag}
            clearDrag={clearDrag}
            moveActivityBlock={moveActivityBlock}
            editRequest={editRequest}
            requestEdit={requestEdit}
            restoreBlocks={restoreBlocks}
            focusBeforeDeletedBlock={focusBeforeDeletedBlock}
            depth={baseDepth}
            createId={() => nextId.current++}
            sectionList={appearance === 'sections'}
            sectionDisclosure={sectionDisclosure}
            boxedEmpty={appearance === 'block'}
            instructionsId={instructionsId}
          />
        ) : workspace?.mobile && activities.length > 0 ? (
          <div className='flex flex-col items-start gap-2'>
            <h6 className={text.body.body1.semibold}>나의 경험</h6>
            {activities.map((activity) => (
              <ActionButton
                key={activity.id}
                size='m'
                variant='ghost'
                onClick={() => {
                  selectActivity(activity.id);
                  workspace.onViewChange('list');
                }}
              >
                {activity.name}
              </ActionButton>
            ))}
          </div>
        ) : (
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
                onClick={() => {
                  addActivity(currentGroup.id);
                  workspace?.onViewChange('list');
                }}
              >
                새로운 활동 추가
              </ActionButton>
            }
          />
        )}
      </div>
    </div>
  );

  if (!workspace) return list;

  const selectedCount = selectedMapIds?.size ?? null;
  const activityName = selectedActivity
    ? selectedActivity.name || activityPlaceholder
    : null;
  const deleteConfirm =
    deleteTarget?.kind === 'selection'
      ? getExperienceSelectionDeleteConfirm(
          groups.some(
            ({ id }) => id !== unclassifiedGroup.id && selectedMapIds?.has(id),
          ),
          workspace.mobile,
        )
      : deleteTarget?.kind === 'group'
        ? getExperienceDeleteConfirm(
            'group',
            groups.find(({ id }) => id === deleteTarget.id)?.name ?? '',
            workspace.mobile,
          )
        : getExperienceDeleteConfirm(
            'activity',
            activities.find(
              ({ id }) =>
                deleteTarget?.kind === 'activity' && id === deleteTarget.id,
            )?.name ?? '',
            workspace.mobile,
          );
  const confirmSelection = () => setDeleteTarget({ kind: 'selection' });

  function requestMapDelete(node: MapPreviewNode) {
    if (node.id === unclassifiedGroup.id) return;
    if (node.activityId === undefined) {
      setDeleteTarget({ kind: 'group', id: node.id });
    } else if (node.activityId !== undefined) {
      if (node.blockId === undefined)
        setDeleteTarget({ kind: 'activity', id: node.activityId });
      else {
        const ids = new Set([node.id]);
        updateActivityBlocks(node.activityId, (current) =>
          removeSelectedMapBlocks(current, ids),
        );
      }
    }
  }

  return (
    <div
      ref={workspaceRoot}
      tabIndex={-1}
      className='flex min-w-0 flex-col gap-4 focus:outline-none'
      onKeyDown={(event) => {
        if (workspace.mobile || event.defaultPrevented || !isUndoKey(event))
          return;
        if (
          event.target instanceof HTMLElement &&
          event.target.closest('textarea, input, [contenteditable]')
        )
          return;
        event.preventDefault();
        restoreBlocks(event.shiftKey);
      }}
    >
      <ExperienceViewActions
        view={workspace.view}
        activityName={activityName}
        groupName={currentGroup.name || groupPlaceholder}
        selectedCount={selectedCount}
        canUndo={past.length > 0 || Boolean(editRequest?.past?.length)}
        canRedo={future.length > 0 || Boolean(editRequest?.future?.length)}
        onUndo={() => restoreBlocks(false)}
        onRedo={() => restoreBlocks(true)}
        onDeleteActivity={() => {
          if (selectedActivityId !== null)
            setDeleteTarget({ kind: 'activity', id: selectedActivityId });
        }}
        onStartSelection={() => setSelectedMapIds(new Set())}
        onCancelSelection={() => setSelectedMapIds(null)}
        onDeleteSelection={confirmSelection}
      >
        {workspace.renderToggle((view) => {
          if (view === 'list') setSelectedMapIds(null);
          workspace.onViewChange(view);
        })}
      </ExperienceViewActions>
      <div
        hidden={
          workspace.view !== 'list' &&
          (!workspace.mobile || Boolean(selectedActivity))
        }
      >
        {list}
      </div>
      <div
        hidden={
          workspace.view !== 'map' || (workspace.mobile && !selectedActivity)
        }
        id={workspace.panelId('map')}
        role='tabpanel'
        aria-labelledby={workspace.tabId('map')}
        tabIndex={0}
      >
        {workspace.view === 'map' &&
          (!workspace.mobile || selectedActivity) && (
            <ExperienceMapPreview
              activities={activities}
              selectedActivityId={selectedActivityId}
              groups={groups}
              selectedMapIds={selectedMapIds}
              onSelectMapNode={(node) => {
                const ids =
                  node.activityId === undefined
                    ? [node.id]
                    : collectMapIds(node);
                setSelectedMapIds((current) => {
                  if (!current) return current;
                  const next = new Set(current);
                  for (const id of ids) {
                    if (current.has(node.id)) next.delete(id);
                    else next.add(id);
                  }
                  return next;
                });
              }}
              onSelectActivity={selectActivity}
              onAddActivity={addActivity}
              onMoveActivity={moveMapActivity}
              onMoveGroup={moveMapGroup}
              onRenameMapTitle={renameMapTitle}
              onDeleteMapNode={requestMapDelete}
              updateBlocks={updateActivityBlocks}
              createId={() => nextId.current++}
            />
          )}
        {workspace.view === 'map' && selectedCount !== null && (
          <div className={styles.experienceMobileSelection}>
            <ExperienceSelectionDeleteButton
              count={selectedCount}
              onClick={confirmSelection}
            />
          </div>
        )}
      </div>
      <ConfirmModal
        {...deleteConfirm}
        open={deleteTarget !== null}
        showDescription={Boolean(deleteConfirm.description)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        onConfirm={() => {
          if (deleteTarget?.kind === 'activity') {
            removeActivitiesAndBlocks(
              new Set([activityMapId(deleteTarget.id)]),
            );
          } else if (deleteTarget?.kind === 'group') {
            removeActivitiesAndBlocks(new Set([deleteTarget.id]));
          } else if (
            deleteTarget?.kind === 'selection' &&
            selectedMapIds?.size
          ) {
            removeActivitiesAndBlocks(selectedMapIds);
            setSelectedMapIds(null);
          }
        }}
      />
    </div>
  );
}

function isUndoKey(event: KeyboardEvent<HTMLElement>) {
  return (
    !event.nativeEvent.isComposing &&
    event.keyCode !== 229 &&
    (event.metaKey || event.ctrlKey) &&
    event.key.toLowerCase() === 'z'
  );
}

function ActivityBlockBody({
  panelId,
  collapsed,
  className,
  children,
  ...attributes
}: HTMLAttributes<HTMLDivElement> & { panelId?: string; collapsed?: boolean }) {
  if (!panelId)
    return (
      <div {...attributes} className={className}>
        {children}
      </div>
    );

  return (
    <div
      {...attributes}
      id={panelId}
      data-collapsed={collapsed ? '' : undefined}
      inert={collapsed}
      className={styles.mobileActivitySectionPanel}
    >
      <div className={styles.mobileActivitySectionClip}>
        <div className={className}>{children}</div>
      </div>
    </div>
  );
}

function ActivityBlockList({
  blocks,
  updateBlocks,
  createId,
  instructionsId,
  drag,
  startDrag,
  clearDrag,
  moveActivityBlock,
  editRequest,
  requestEdit,
  restoreBlocks,
  focusBeforeDeletedBlock,
  depth,
  parentId = null,
  parentLocation,
  sectionList = false,
  sectionDisclosure,
  boxedEmpty = false,
  sectionKind,
  nested = false,
}: {
  blocks: ListBlock[];
  updateBlocks: UpdateBlocks;
  createId: () => number;
  instructionsId: string;
  drag: BlockDrag | null;
  startDrag: (source: BlockSource) => void;
  clearDrag: () => void;
  moveActivityBlock: MoveActivityBlock;
  editRequest: EditorFocus | null;
  requestEdit: Dispatch<SetStateAction<EditorFocus | null>>;
  restoreBlocks: (redo: boolean) => void;
  focusBeforeDeletedBlock: (id: number) => void;
  depth: number;
  parentId?: number | null;
  parentLocation?: BlockLocation;
  sectionList?: boolean;
  sectionDisclosure?: {
    collapsed: Record<number, boolean>;
    toggle: (id: number) => void;
  };
  boxedEmpty?: boolean;
  sectionKind?: ActivitySectionKind;
  nested?: boolean;
}) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const activeId =
    editRequest && blocks.some(({ id }) => id === editRequest.id)
      ? editRequest.id
      : undefined;
  const caret = editRequest?.caret;
  const restoreCaret = useRef<number | null>(null);
  const skipBlur = useRef<number | null>(null);
  const [dragAnnouncement, setDragAnnouncement] = useState('');
  const pendingHandleFocus = useRef<HTMLButtonElement>(null);
  const dragInstructionsId = useId();
  useLayoutEffect(() => {
    pendingHandleFocus.current?.focus({ preventScroll: true });
    pendingHandleFocus.current = null;
  }, [blocks]);

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input || activeId === undefined || caret === undefined) return;
    skipBlur.current = null;
    input.focus();
    if (editRequest?.selectAll) input.select();
    else input.setSelectionRange(caret, caret);
  }, [activeId, caret, editRequest?.selectAll]);

  useLayoutEffect(() => {
    if (restoreCaret.current === null) return;
    inputRef.current?.setSelectionRange(
      restoreCaret.current,
      restoreCaret.current,
    );
    restoreCaret.current = null;
  }, [editRequest?.value]);

  function splitBlock(
    index: number,
    value: string,
    start: number,
    end: number,
  ) {
    const block = blocks[index];
    let left = value.slice(0, start);
    let right = value.slice(end);
    if (left.endsWith('\n')) left = left.slice(0, -1);
    else if (right.startsWith('\n')) right = right.slice(1);

    const next: ListBlock = {
      id: createId(),
      value: right,
      placeholder: block.placeholder,
      bulleted: block.bulleted,
      children: [],
    };

    requestEdit({ id: next.id, caret: 0 });
    updateBlocks((current) => [
      ...current.slice(0, index),
      { ...block, value: left },
      next,
      ...current.slice(index + 1),
    ]);
  }

  function removeBlock(index: number, fromInput = false) {
    if (fromInput) focusBeforeDeletedBlock(blocks[index].id);
    updateBlocks((current) =>
      current.filter((_, position) => position !== index),
    );
  }

  function moveBlock(from: number, targetIndex: number | null) {
    clearDrag();
    if (from < 0 || targetIndex === null || from === targetIndex) return;

    const next = [...blocks];
    const [block] = next.splice(from, 1);
    next.splice(targetIndex, 0, block);
    updateBlocks(() => next);
    setDragAnnouncement(`블록을 ${targetIndex + 1}번째로 이동했어요.`);
  }

  function handleEditKey(
    event: KeyboardEvent<HTMLTextAreaElement>,
    block: ListBlock,
    index: number,
  ) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    const input = event.currentTarget;
    const { value, selectionStart, selectionEnd } = input;

    if (isUndoKey(event) && editRequest) {
      event.preventDefault();
      event.stopPropagation();
      const { past = [], future = [] } = editRequest;
      const restored = (event.shiftKey ? future : past).at(-1);
      if (restored === undefined) {
        skipBlur.current = block.id;
        input.blur();
        restoreBlocks(event.shiftKey);
        return;
      }
      restoreCaret.current = restored.length;
      requestEdit({
        ...editRequest,
        value: restored,
        past: event.shiftKey ? [...past, value] : past.slice(0, -1),
        future: event.shiftKey ? future.slice(0, -1) : [...future, value],
      });
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      skipBlur.current = block.id;
      input.blur();
      return;
    }

    if (event.key === 'Tab' && !event.shiftKey && !sectionDisclosure) {
      const previous = blocks[index - 1];
      if (previous && depth + 1 + blockHeight(block) <= 2) {
        event.preventDefault();
        if (!event.repeat) {
          skipBlur.current = block.id;
          requestEdit(null);
          moveActivityBlock(
            { block, parentId, index },
            {
              parentId: previous.id,
              index: previous.children.length,
              depth: depth + 1,
            },
            { value, caret: selectionStart },
          );
        }
        return;
      }
    }

    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (event.repeat) return;
      if (sectionList) input.blur();
      else {
        skipBlur.current = block.id;
        requestEdit(null);
        splitBlock(index, value, selectionStart, selectionEnd);
      }
      return;
    }

    if (value !== '' || (event.key !== 'Backspace' && event.key !== 'Delete'))
      return;
    if (event.key === 'Backspace' && depth === 2 && parentLocation) {
      event.preventDefault();
      skipBlur.current = block.id;
      moveActivityBlock(
        { block, parentId, index },
        {
          parentId: parentLocation.parentId,
          index: parentLocation.index + 1,
          depth: depth - 1,
        },
        { value, caret: 0, outdent: true },
      );
    } else if (!sectionDisclosure && block.children.length === 0) {
      event.preventDefault();
      skipBlur.current = block.id;
      removeBlock(index, !sectionList);
    }
  }

  const additions = sectionList
    ? getSectionAdditions(blocks)
    : getBodyAdditions(sectionKind, nested);

  function insertBlocks(index: number, contents: readonly BlockContent[]) {
    const added = createListBlocks(contents, createId);
    updateBlocks((current) => [
      ...current.slice(0, index),
      ...added,
      ...current.slice(index),
    ]);
  }

  function templateMenu(index: number): ActionMenuItem[] {
    return additions.map(({ label, blocks }) => ({
      value: label,
      label,
      onSelect: () => insertBlocks(index, blocks),
    }));
  }

  function blockMenu(index: number): ActionMenuItem[] {
    const insertAt = index + 1;
    return [
      {
        value: 'add',
        label: '아래에 추가',
        ...(additions.length === 1
          ? { onSelect: () => insertBlocks(insertAt, additions[0].blocks) }
          : { submenuTitle: '템플릿 선택', submenu: templateMenu(insertAt) }),
      },
      ...(sectionDisclosure && blocks[index].sectionKind === 'free'
        ? [
            {
              value: 'rename',
              label: '이름 변경',
              onSelect: () =>
                requestEdit({
                  id: blocks[index].id,
                  caret: 0,
                  selectAll: true,
                }),
            },
          ]
        : []),
      {
        value: 'delete',
        label: '삭제',
        onSelect: () => removeBlock(index),
      },
    ];
  }

  const emptyButtonClassName = boxedEmpty
    ? `${styles.activityEmptyAddBox} ${text.textfield}`
    : sectionList
      ? `${styles.activityEmptySectionButton} ${text.body.body2.regular}`
      : `cursor-pointer underline ${text.caption.caption1.regular} ${color.text.link}`;
  const emptyButtonLabel = (
    <>
      {boxedEmpty && <span aria-hidden='true'>+ </span>}
      새로운 블록 추가
    </>
  );

  return (
    <>
      <p id={dragInstructionsId} className='sr-only'>
        Alt와 위아래 방향키로 같은 목록 안에서 블록의 순서를 바꿉니다.
      </p>
      <div role='status' className='sr-only'>
        {dragAnnouncement}
      </div>
      {blocks.length ? (
        <ul
          className={`flex min-w-0 flex-col ${sectionList ? styles.activitySectionList : styles.activityBlockList} ${sectionDisclosure ? styles.mobileActivitySectionList : ''} ${text.textfield} ${nested ? styles.activityBlockChildren : ''}`}
        >
          {blocks.map((block, index) => (
            <li
              key={block.id}
              className={styles.activityBlockItem}
              data-activity-block={block.id}
              data-activity-section={sectionList ? '' : undefined}
              data-mobile-section-dragging={
                sectionDisclosure && drag?.block.id === block.id
                  ? ''
                  : undefined
              }
              data-dragged-body={
                !sectionList && drag?.block.id === block.id ? '' : undefined
              }
              data-drop-position={
                drag?.hint?.targetId === block.id && drag.hint.kind !== 'inside'
                  ? drag.hint.kind
                  : undefined
              }
            >
              <div
                className={`flex min-w-0 items-start ${styles.activityBlockRow} ${sectionList ? styles.activitySectionHeading : ''} ${sectionDisclosure ? styles.mobileActivitySectionHeading : ''}`}
                data-activity-row=''
                data-section-heading={sectionList ? '' : undefined}
                data-section-collapsed={
                  sectionDisclosure?.collapsed[block.id] ? '' : undefined
                }
                data-dragging={
                  drag?.block.id === block.id
                    ? 'source'
                    : drag && isInBlock(drag.block, block.id)
                      ? 'descendant'
                      : undefined
                }
                data-drop-inside={
                  !sectionList &&
                  drag?.hint?.kind === 'inside' &&
                  drag.hint.targetId === block.id
                    ? ''
                    : undefined
                }
              >
                {sectionDisclosure && (
                  <button
                    type='button'
                    className={styles.mobileActivitySectionToggle}
                    aria-label={
                      sectionDisclosure.collapsed[block.id]
                        ? '섹션 열기'
                        : '섹션 닫기'
                    }
                    aria-expanded={!sectionDisclosure.collapsed[block.id]}
                    aria-controls={`${dragInstructionsId}-section-${block.id}`}
                    onClick={() => sectionDisclosure.toggle(block.id)}
                  >
                    <ChevronDownSmallIcon
                      width={16}
                      height={16}
                      aria-hidden='true'
                    />
                  </button>
                )}
                <ActivityBlockMenu
                  label={`${block.label ?? `본문 블록 ${index + 1}`} 메뉴`}
                  items={blockMenu(index)}
                  dragging={drag !== null}
                  mobileSection={Boolean(sectionDisclosure)}
                  instructionsId={
                    blocks.length > 1 ? dragInstructionsId : undefined
                  }
                  onDragStart={(event) => {
                    if (document.activeElement instanceof HTMLTextAreaElement)
                      document.activeElement.blur();
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData(
                      'application/x-folioo-activity-block',
                      String(block.id),
                    );
                    setActivityBlockDragImage(event);
                    startDrag({ block, parentId, index });
                  }}
                  onDragEnd={clearDrag}
                  onMove={(event, offset) => {
                    const target = index + offset;
                    if (target < 0 || target >= blocks.length) return;
                    pendingHandleFocus.current = event.currentTarget;
                    moveBlock(index, target);
                  }}
                />
                {block.bulleted && (
                  <span
                    aria-hidden='true'
                    className={styles.activityBlockBullet}
                  />
                )}
                {sectionList && block.sectionKind !== 'free' ? (
                  <h6
                    className={`${text.body.body2.semibold} ${color.text.default}`}
                  >
                    {block.label}
                  </h6>
                ) : editRequest?.id === block.id ? (
                  <TextField.Input
                    ref={inputRef}
                    tabIndex={-1}
                    aria-label={block.label ?? `본문 블록 ${index + 1}`}
                    aria-describedby={instructionsId}
                    className={`min-w-0 flex-1 [font:inherit] ${sectionList ? text.body.body2.semibold : ''}`}
                    placeholder={
                      sectionList
                        ? freeActivityBlock.placeholder
                        : block.placeholder
                    }
                    value={editRequest.value ?? block.value}
                    maxLength={Math.max(bodyLimit, block.value.length)}
                    onChange={(event) => {
                      const value = event.currentTarget.value;
                      requestEdit((current) =>
                        current?.id === block.id
                          ? {
                              ...current,
                              value,
                              past: [
                                ...(current.past ?? []),
                                current.value ?? block.value,
                              ],
                              future: [],
                            }
                          : current,
                      );
                    }}
                    onBlur={(event) => {
                      const value = event.currentTarget.value;
                      requestEdit((current) =>
                        current?.id === block.id ? null : current,
                      );
                      if (skipBlur.current === block.id) {
                        skipBlur.current = null;
                        return;
                      }
                      if (value === block.value) return;
                      updateBlocks((current) =>
                        current.map((item) =>
                          item.id === block.id ? { ...item, value } : item,
                        ),
                      );
                    }}
                    onKeyDown={(event) => handleEditKey(event, block, index)}
                  />
                ) : (
                  <span
                    className={styles.activityBlockDisplay}
                    data-no-section-drag={sectionDisclosure ? '' : undefined}
                    data-empty={block.value ? undefined : ''}
                    onClick={(event) => {
                      event.preventDefault();
                      requestEdit({
                        id: block.id,
                        caret: block.value
                          ? (caretAtPoint(
                              event.currentTarget,
                              event.clientX,
                              event.clientY,
                            ) ?? block.value.length)
                          : 0,
                      });
                    }}
                  >
                    {block.value ||
                      (sectionList
                        ? freeActivityBlock.placeholder
                        : block.placeholder)}
                  </span>
                )}
              </div>
              {(sectionList || block.children.length > 0) && (
                <ActivityBlockBody
                  panelId={
                    sectionDisclosure
                      ? `${dragInstructionsId}-section-${block.id}`
                      : undefined
                  }
                  collapsed={sectionDisclosure?.collapsed[block.id]}
                  data-activity-section-body={sectionList ? '' : undefined}
                  data-activity-children=''
                  data-section-drop-inside={
                    sectionList &&
                    drag?.hint?.kind === 'inside' &&
                    drag.hint.targetId === block.id
                      ? ''
                      : undefined
                  }
                  data-empty-section={
                    sectionList && block.children.length === 0 ? '' : undefined
                  }
                  className={
                    sectionList && block.children.length > 0
                      ? `min-w-0 border ${color.bg.default} ${radius.lg} ${color.border.placeholder} ${styles.activityBlockPadding}`
                      : undefined
                  }
                >
                  <ActivityBlockList
                    blocks={block.children}
                    createId={createId}
                    instructionsId={instructionsId}
                    sectionKind={block.sectionKind ?? sectionKind}
                    drag={drag}
                    startDrag={startDrag}
                    clearDrag={clearDrag}
                    moveActivityBlock={moveActivityBlock}
                    editRequest={editRequest}
                    requestEdit={requestEdit}
                    restoreBlocks={restoreBlocks}
                    focusBeforeDeletedBlock={focusBeforeDeletedBlock}
                    depth={depth + 1}
                    parentId={block.id}
                    parentLocation={{ parentId, index }}
                    nested={!sectionList}
                    boxedEmpty={sectionList}
                    updateBlocks={(update) =>
                      updateBlocks((current) =>
                        current.map((item) =>
                          item.id === block.id
                            ? { ...item, children: update(item.children) }
                            : item,
                        ),
                      )
                    }
                  />
                </ActivityBlockBody>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className={sectionList ? styles.activityEmptySections : undefined}>
          {sectionList && (
            <p className={`${text.body.body2.regular} ${color.text.secondary}`}>
              아직 이 활동 안에 정리된 블록이 없어요.
            </p>
          )}
          {additions.length === 1 ? (
            <button
              type='button'
              className={emptyButtonClassName}
              onClick={() => insertBlocks(0, additions[0].blocks)}
            >
              {emptyButtonLabel}
            </button>
          ) : (
            <ActionMenu
              items={templateMenu(0)}
              title='템플릿 선택'
              className={boxedEmpty ? styles.activityEmptyMenu : undefined}
              trigger={({ ref, ...props }) => (
                <button
                  {...props}
                  ref={ref}
                  type='button'
                  className={emptyButtonClassName}
                >
                  {emptyButtonLabel}
                </button>
              )}
            />
          )}
        </div>
      )}
    </>
  );
}

function renameMapBlock(
  blocks: ListBlock[],
  id: number,
  value: string,
): ListBlock[] {
  return blocks.map((block) => {
    if (block.id === id) return { ...block, value };
    if (!block.children.length) return block;
    return { ...block, children: renameMapBlock(block.children, id, value) };
  });
}

function activityMapId(id: number) {
  return 'activity-' + id;
}

function mapBlockId(id: number) {
  return 'block-' + id;
}

function removeSelectedMapBlocks(
  blocks: ListBlock[],
  ids: Set<string>,
): ListBlock[] {
  return blocks
    .filter(({ id }) => !ids.has(mapBlockId(id)))
    .map((block) => ({
      ...block,
      children: removeSelectedMapBlocks(block.children, ids),
    }));
}

function collectMapIds(node: MapPreviewNode): string[] {
  return [node.id, ...(node.children ?? []).flatMap(collectMapIds)];
}

function toMapPreviewNode(
  block: ListBlock,
  activityId: number,
  parentKind?: ActivitySectionKind,
): MapPreviewNode {
  const section = block.sectionKind !== undefined;
  const problemEpisode = parentKind === 'problem';
  return {
    id: mapBlockId(block.id),
    blockId: block.id,
    activityId,
    label: block.label ?? block.placeholder,
    value:
      block.value ||
      (section && block.sectionKind !== 'free' ? block.label : ''),
    placeholder:
      section && block.sectionKind !== 'free' ? undefined : block.placeholder,
    section,
    sectionKind: block.sectionKind,
    parentKind,
    rightAngleConnections: problemEpisode,
    alignWithFirstChild: problemEpisode || block.sectionKind === 'problem',
    children: block.children.map((child) =>
      toMapPreviewNode(child, activityId, block.sectionKind),
    ),
  };
}

function moveMapBlock(
  blocks: ListBlock[],
  sourceId: number,
  hint: ActivityDropHint,
): ListBlock[] {
  const source = findActivityBlockLocation(blocks, sourceId);
  const target = getActivityDropInsertion(blocks, sourceId, 0, hint);
  if (!source || !target) return blocks;

  let moved: ListBlock | undefined;
  const remaining = updateSiblingList(blocks, source.parentId, (siblings) => {
    moved = siblings[source.index];
    return siblings.filter(({ id }) => id !== sourceId);
  });
  if (!moved) return blocks;

  const index =
    source.parentId === target.parentId && source.index < target.index
      ? target.index - 1
      : target.index;
  const block: ListBlock = {
    ...moved,
    sectionKind: target.depth === 0 ? (moved.sectionKind ?? 'free') : undefined,
    bulleted: target.depth > 0,
  };
  return updateSiblingList(remaining, target.parentId, (siblings) => [
    ...siblings.slice(0, index),
    block,
    ...siblings.slice(index),
  ]);
}

function previewItem(block: ListBlock): ActivityPreviewItem {
  return {
    id: String(block.id),
    text: block.value,
    children: block.children.map(previewItem),
  };
}

function getPreviewMapId() {
  return new URLSearchParams(window.location.search).get('preview');
}

function changeMapPreview(id: string | null) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set('preview', id);
  else url.searchParams.delete('preview');
  window.history.replaceState(null, '', url);
  window.dispatchEvent(new Event(experienceViewChange));
}

type MapPoint = { x: number; y: number };
type MapViewport = { zoom: number; pan: MapPoint };

function zoomMapViewport(
  viewport: MapViewport,
  zoom: number,
  point: MapPoint,
): MapViewport {
  const ratio = zoomForPercent(zoom) / zoomForPercent(viewport.zoom);
  return {
    zoom,
    pan: {
      x: point.x + (viewport.pan.x - point.x) * ratio,
      y: point.y + (viewport.pan.y - point.y) * ratio,
    },
  };
}

function ExperienceMapPreview({
  activities,
  selectedActivityId,
  groups,
  selectedMapIds,
  onSelectMapNode,
  onSelectActivity,
  onAddActivity,
  onMoveActivity,
  onMoveGroup,
  onRenameMapTitle,
  onDeleteMapNode,
  updateBlocks,
  createId,
}: {
  activities: PreviewActivity[];
  selectedActivityId: number | null;
  groups: PreviewGroup[];
  selectedMapIds: Set<string> | null;
  onSelectMapNode: (node: MapPreviewNode) => void;
  onSelectActivity: (id: number | null) => void;
  onAddActivity: (group: string) => void;
  onMoveActivity: (id: number, target: MapPreviewNode, place: DropKind) => void;
  onMoveGroup: (
    sourceId: string,
    targetId: string,
    place: 'before' | 'after',
  ) => void;
  onRenameMapTitle: (node: MapPreviewNode, name: string) => void;
  onDeleteMapNode: (node: MapPreviewNode) => void;
  updateBlocks: (id: number, update: Parameters<UpdateBlocks>[0]) => void;
  createId: () => number;
}) {
  const [viewport, setViewport] = useState<MapViewport>({
    zoom: 100,
    pan: { x: 0, y: 0 },
  });
  const { zoom, pan } = viewport;
  const [duration, setDuration] = useState(0);
  const [activeNode, setActiveNode] = useState<string | null>(null);
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const [templateMenuId, setTemplateMenuId] = useState<string | null>(null);
  const [anchorId, setAnchorId] = useState(
    selectedActivityId === null ? null : activityMapId(selectedActivityId),
  );
  const [centerAnchor, setCenterAnchor] = useState(false);
  const previewId = useSyncExternalStore(
    subscribeToExperienceView,
    getPreviewMapId,
    () => null,
  );
  const orderedActivities = groups.flatMap(({ id }) =>
    activities.filter(({ group }) => group === id),
  );
  const previewIndex = orderedActivities.findIndex(
    ({ id }) => activityMapId(id) === previewId,
  );
  const previewActivity = orderedActivities[previewIndex];
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const zoomAnimation = useRef<ReturnType<typeof animate> | null>(null);
  useEffect(() => () => zoomAnimation.current?.stop(), []);

  // Reuse the graph layout until the zoom crosses a visibility threshold.
  const layoutZoom = zoom >= 100 ? 100 : zoom >= 50 ? 50 : 25;
  const { nodes, edges, areas } = useMemo(() => {
    const measure =
      typeof document === 'undefined'
        ? null
        : document.createElement('canvas').getContext('2d');
    if (measure)
      measure.font = '400 14px ' + getComputedStyle(document.body).fontFamily;
    return layoutExperiencePreview(
      groups.map(({ id, name }) => ({
        id,
        label: '그룹명',
        value: name,
        placeholder: id === unclassifiedGroup.id ? undefined : groupPlaceholder,
        children: activities
          .filter((activity) => activity.group === id)
          .map((activity) => ({
            id: activityMapId(activity.id),
            label: '활동명',
            value: activity.name,
            placeholder: activityPlaceholder,
            activityId: activity.id,
            children: activity.blocks.map((block) =>
              toMapPreviewNode(block, activity.id),
            ),
          })),
      })),
      layoutZoom,
      (value) => measure?.measureText(value).width ?? value.length * 13.3,
    );
  }, [activities, groups, layoutZoom]);
  const anchor = nodes.find(({ id }) => id === anchorId) ?? nodes[0];
  const scale = zoomForPercent(zoom);

  function stopZoomAnimation() {
    zoomAnimation.current?.stop();
    zoomAnimation.current = null;
  }

  function prepareZoom() {
    stopZoomAnimation();
    setHoveredNode(null);
    setTemplateMenuId(null);
    setDuration(0);
  }

  function changeZoom(nextZoom: number, durationMs: number) {
    prepareZoom();
    // Pan is relative to the initial activity anchor, 20% left of center.
    const center = {
      x: centerAnchor ? 0 : (canvasRef.current?.clientWidth ?? 0) * 0.2,
      y: 0,
    };
    function applyZoom(percent: number) {
      setViewport(zoomMapViewport(viewport, percent, center));
    }

    if (durationMs === 0) {
      applyZoom(nextZoom);
      return;
    }

    zoomAnimation.current = animate(0, 1, {
      duration: durationMs / 1000,
      ease: easeMapZoom,
      onUpdate: (progress) =>
        applyZoom(interpolateZoomPercent(zoom, nextZoom, progress)),
      onComplete: () => {
        applyZoom(nextZoom);
        zoomAnimation.current = null;
      },
    });
  }

  const zoomFromWheel = useEffectEvent((event: WheelEvent, isMac: boolean) => {
    const canvas = canvasRef.current;
    if (
      !canvas ||
      !(event.metaKey || event.ctrlKey) ||
      event.defaultPrevented ||
      !(event.target instanceof Element) ||
      event.target.closest('textarea, [role="menu"], [data-map-template]')
    )
      return;

    event.preventDefault();
    event.stopPropagation();
    const { deltaMode, deltaY } = event;
    if (deltaY === 0) return;
    prepareZoom();

    const bounds = canvas.getBoundingClientRect();
    const point = {
      x:
        event.clientX - bounds.left - bounds.width * (centerAnchor ? 0.5 : 0.3),
      y: event.clientY - bounds.top - bounds.height * 0.5,
    };
    const deltaUnit = deltaMode === 1 ? 0.05 : deltaMode === 2 ? 1 : 0.002;
    const delta = -deltaY * deltaUnit * (isMac ? 10 : 1);
    const exponent = Math.max(-0.04, Math.min(0.04, delta * 0.06));
    setViewport((current) => {
      const scale = zoomForPercent(current.zoom);
      const nextScale = Math.max(0.25, Math.min(2, scale * 2 ** exponent));
      if (nextScale === scale) return current;
      return zoomMapViewport(current, percentForZoom(nextScale), point);
    });
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const isMac = /Mac/.test(navigator.userAgent);
    const onWheel = (event: WheelEvent) => zoomFromWheel(event, isMac);
    canvas.addEventListener('wheel', onWheel, {
      capture: true,
      passive: false,
    });
    return () => canvas.removeEventListener('wheel', onWheel, true);
  }, []);

  function centerMap(id: string) {
    stopZoomAnimation();
    setDuration(300);
    setAnchorId(id);
    setCenterAnchor(true);
    setViewport({ zoom: 100, pan: { x: 0, y: 0 } });
  }

  function activateMapNode(node: MapPreviewNode) {
    if (selectedMapIds !== null) return false;
    if (node.activityId !== undefined) onSelectActivity(node.activityId);
    if (zoom < 100) {
      centerMap(node.id);
      return false;
    }
    setActiveNode(node.id);
    return true;
  }

  function resolveMapDrop(
    sourceId: string,
    x: number,
    y: number,
  ): MapDropHint | null {
    const element = document
      .elementFromPoint(x, y)
      ?.closest<HTMLElement>('[data-map-node]');
    if (!element) return null;
    const source = nodes.find(({ id }) => id === sourceId);
    const target = nodes.find(({ id }) => id === element.dataset.mapNode);
    if (!source || !target || source === target) return null;

    const rect = element.getBoundingClientRect();
    const relativeY = y - rect.top;
    if (source.depth === 0) {
      if (target.depth !== 0 || target.id === unclassifiedGroup.id) return null;
      return {
        id: target.id,
        kind: relativeY < rect.height / 2 ? 'before' : 'after',
        rect,
      };
    }
    if (source.depth === 1) {
      if (target.depth > 1) return null;
      const sourceGroup = activities.find(
        ({ id }) => id === source.activityId,
      )?.group;
      if (target.depth === 0 && sourceGroup === target.id) return null;
      return {
        id: target.id,
        kind:
          target.depth === 0
            ? 'inside'
            : relativeY < rect.height / 2
              ? 'before'
              : 'after',
        rect,
      };
    }

    if (
      source.blockId === undefined ||
      target.blockId === undefined ||
      source.activityId !== target.activityId
    )
      return null;
    const activity = activities.find(({ id }) => id === source.activityId);
    if (!activity) return null;
    const height = Math.max(rect.height, 1);
    const edge = Math.min(Math.max(6, height * 0.25), height * 0.35);
    const kind =
      target.depth >= 4
        ? relativeY < height / 2
          ? 'before'
          : 'after'
        : relativeY < edge
          ? 'before'
          : relativeY > height - edge
            ? 'after'
            : 'inside';

    if (
      !getActivityDropInsertion(activity.blocks, source.blockId, 0, {
        targetId: target.blockId,
        kind,
      })
    )
      return null;
    return { id: target.id, kind, rect };
  }

  const nodeDrag = useExperienceMapDrag(
    resolveMapDrop,
    (sourceId, destination) => {
      const source = nodes.find(({ id }) => id === sourceId);
      const target = nodes.find(({ id }) => id === destination.id);
      if (!source || !target) return;
      if (source.depth === 0 && destination.kind !== 'inside') {
        onMoveGroup(source.id, target.id, destination.kind);
        return;
      }
      if (source.activityId === undefined) return;
      if (source.depth === 1) {
        onMoveActivity(source.activityId, target, destination.kind);
      } else if (source.blockId !== undefined && target.blockId !== undefined) {
        const sourceBlockId = source.blockId;
        const hint = { targetId: target.blockId, kind: destination.kind };
        updateBlocks(source.activityId, (current) =>
          moveMapBlock(current, sourceBlockId, hint),
        );
      }
    },
  );

  function mapAddItems(node: (typeof nodes)[number]): ActionMenuItem[] {
    const { depth, activityId, blockId, sectionKind, parentKind } = node;
    if (depth >= 4 || activityId === undefined) return [];
    const activity = activities.find(({ id }) => id === activityId);
    if (!activity) return [];
    const additions =
      depth === 1
        ? getSectionAdditions(activity.blocks)
        : getBodyAdditions(depth === 2 ? sectionKind : parentKind, depth === 3);
    return additions.map(({ label, blocks: contents }) => ({
      value: label,
      label,
      onSelect: () => {
        const added = createListBlocks(contents, createId);
        updateBlocks(activityId, (current) =>
          updateSiblingList(current, blockId ?? null, (siblings) => [
            ...siblings,
            ...added,
          ]),
        );
      },
    }));
  }

  const nodeActions =
    selectedMapIds === null && nodeDrag.draggingId === null
      ? nodes.map((node) => ({ node, items: mapAddItems(node) }))
      : nodes.map((node) => ({ node, items: [] }));
  const anchorX = pan.x - (anchor.x + anchor.width / 2) * scale;
  const anchorY = pan.y - (anchor.y + anchor.height / 2) * scale;
  const anchorLeft = centerAnchor ? '50%' : '30%';

  function leaveNode(id: string, relatedTarget: EventTarget | null) {
    if (relatedTarget instanceof Element) {
      const related = relatedTarget.closest<HTMLElement>(
        '[data-map-node], [data-map-template]',
      );
      if (
        related?.dataset.mapNode === id ||
        related?.dataset.mapTemplate === id
      )
        return;
    }
    setHoveredNode((current) => (current === id ? null : current));
  }

  function startPan(event: PointerEvent<HTMLDivElement>) {
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      !(event.target instanceof Element) ||
      !event.currentTarget.contains(event.target) ||
      event.target.closest(
        'label, button, [data-map-node], [data-map-template]',
      )
    )
      return;
    stopZoomAnimation();
    setActiveNode(null);
    setHoveredNode(null);
    setTemplateMenuId(null);
    setDuration(0);
    drag.current = {
      id: event.pointerId,
      x: event.clientX - pan.x,
      y: event.clientY - pan.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  return (
    <div className='relative min-w-0'>
      <div
        ref={canvasRef}
        className={styles.experienceMapCanvas}
        onPointerDownCapture={nodeDrag.clearSuppressedClick}
        onPointerDown={startPan}
        onClickCapture={(event) => {
          if (nodeDrag.consumeClick()) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        onPointerMove={(event) => {
          const pointer = drag.current;
          if (!pointer || pointer.id !== event.pointerId) return;
          const pan = {
            x: event.clientX - pointer.x,
            y: event.clientY - pointer.y,
          };
          setViewport((current) => ({ ...current, pan }));
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      >
        <div
          className={styles.experienceMapStage}
          style={{
            transform: `translate(${anchorX}px, ${anchorY}px) scale(${scale})`,
            insetInlineStart: anchorLeft,
            transitionDuration: `${duration}ms`,
          }}
        >
          {areas.map(({ id, x, y, width, height }) => (
            <div
              key={id}
              className={styles.experienceMapActivityArea}
              style={{ left: x, top: y, width, height }}
            >
              <ActionButton
                size='m'
                variant='neutralOutline'
                className={styles.experienceMapPreviewButton}
                onClick={() => changeMapPreview(id)}
              >
                리스트로 확인하기
              </ActionButton>
            </div>
          ))}
          <svg
            aria-hidden
            className={styles.experienceMapConnections}
            width='1'
            height='1'
            fill='none'
          >
            {edges.map(({ id, path }) => (
              <path key={id} d={path} />
            ))}
          </svg>
          {nodeActions.map(({ node, items }) => {
            const { blockId, activityId, id } = node;
            const selecting = selectedMapIds !== null;
            const canSelect = selecting && id !== 'unclassified';
            const group = node.depth === 0 ? id : null;
            const handleAdd = items[0]?.onSelect;
            const fieldStyle = node.section
              ? styles.experienceMapSectionField
              : styles.experienceMapBodyField;
            const label = node.value || node.placeholder || node.label;
            const addIcon = <PlusIcon width={8} height={8} />;
            return (
              <div
                key={id}
                className={styles.experienceMapNode}
                data-active={activeNode === id || undefined}
                data-map-node={id}
                onPointerEnter={() => {
                  if (items.length > 1) setHoveredNode(id);
                }}
                onPointerLeave={(event) => leaveNode(id, event.relatedTarget)}
                data-map-dragging={nodeDrag.draggingId === id || undefined}
                onPointerDown={
                  selecting || id === 'unclassified'
                    ? undefined
                    : (event) => nodeDrag.start(id, event)
                }
                onKeyDown={(event) => {
                  if (selecting || !['Backspace', 'Delete'].includes(event.key))
                    return;
                  if (
                    event.target instanceof Element &&
                    (!event.currentTarget.contains(event.target) ||
                      event.target.closest('textarea, [data-map-control]'))
                  )
                    return;
                  event.preventDefault();
                  onDeleteMapNode(node);
                }}
                onContextMenu={(event) => {
                  if (
                    event.target instanceof Element &&
                    !event.target.closest('textarea')
                  )
                    event.preventDefault();
                }}
                style={{ left: node.x, top: node.y, width: node.width }}
              >
                {canSelect ? (
                  <button
                    type='button'
                    aria-pressed={selectedMapIds.has(id)}
                    onClick={() => onSelectMapNode(node)}
                    className={styles.experienceMapSelectionNode}
                    data-section={node.section || undefined}
                  >
                    <span
                      className={styles.experienceMapSelectionCheck}
                      aria-hidden
                    >
                      <CheckIcon width={10} height={10} />
                    </span>
                    <span
                      className={
                        node.placeholder && !node.value
                          ? color.text.placeholder
                          : undefined
                      }
                    >
                      {label}
                    </span>
                  </button>
                ) : (
                  <MapField
                    label={node.label}
                    placeholder={node.placeholder}
                    value={node.value}
                    width='100%'
                    className={fieldStyle}
                    editable={
                      id !== unclassifiedGroup.id &&
                      (!node.section || node.sectionKind === 'free')
                    }
                    limit={node.depth <= 1 ? nameLimit : bodyLimit}
                    onActivate={() => activateMapNode(node)}
                    onSave={(value) => {
                      if (blockId === undefined || activityId === undefined) {
                        onRenameMapTitle(node, value);
                      } else {
                        updateBlocks(activityId, (current) =>
                          renameMapBlock(current, blockId, value),
                        );
                      }
                    }}
                  />
                )}
                {!selecting &&
                  activeNode === id &&
                  id !== 'unclassified' &&
                  !nodeDrag.draggingId && (
                    <div
                      className={styles.experienceMapRemoveControl}
                      data-map-control
                    >
                      <Tooltip
                        label='클릭하여 해당 블록 삭제'
                        trigger={(props) => (
                          <IconButton
                            {...props}
                            size='hug'
                            className={styles.experienceMapRemoveButton}
                            aria-label='블록 삭제'
                            icon={
                              <span
                                className={styles.experienceMapRemoveMark}
                              />
                            }
                            onClick={() => onDeleteMapNode(node)}
                          />
                        )}
                      />
                    </div>
                  )}
                {!selecting &&
                  nodeDrag.draggingId === null &&
                  (group !== null || items.length === 1) && (
                    <div
                      className={styles.experienceMapAddControl}
                      data-map-control
                    >
                      <Tooltip
                        label='클릭하여 하위 블록 추가'
                        trigger={(props) => (
                          <IconButton
                            {...props}
                            size='hug'
                            className={styles.experienceMapAddButton}
                            aria-label='하위 블록 추가'
                            icon={addIcon}
                            onClick={() => {
                              if (group) onAddActivity(group);
                              else handleAdd?.();
                            }}
                          />
                        )}
                      />
                    </div>
                  )}
              </div>
            );
          })}
        </div>
        <div className={styles.experienceMapTemplateLayer}>
          {nodeActions.map(({ node, items }) => {
            if (items.length < 2) return null;
            const open = templateMenuId === node.id;
            return (
              <div
                key={node.id}
                className={styles.experienceMapTemplateControl}
                data-map-template={node.id}
                data-visible={
                  open ||
                  hoveredNode === node.id ||
                  activeNode === node.id ||
                  undefined
                }
                onPointerEnter={() => setHoveredNode(node.id)}
                onPointerLeave={(event) =>
                  leaveNode(node.id, event.relatedTarget)
                }
                style={{
                  left: `calc(${anchorLeft} + ${anchorX + (node.x + node.width) * scale}px)`,
                  top: `calc(50% + ${anchorY + (node.y + node.height / 2 - 10) * scale}px)`,
                  paddingInlineStart: 8 * scale,
                  transitionDuration: `${duration}ms`,
                }}
              >
                <ActionMenu
                  items={items}
                  title='템플릿 선택'
                  side='right'
                  align='end'
                  density='compact'
                  open={open}
                  onOpenChange={(next) => {
                    setTemplateMenuId((current) =>
                      next ? node.id : current === node.id ? null : current,
                    );
                  }}
                  trigger={(menuProps) => (
                    <Tooltip
                      label='클릭하여 하위 블록 추가'
                      disabled={open}
                      trigger={(tooltipProps) => (
                        <IconButton
                          {...menuProps}
                          {...tooltipProps}
                          ref={(element) => {
                            menuProps.ref(element);
                            tooltipProps.ref(element);
                          }}
                          size='hug'
                          className={styles.experienceMapAddButton}
                          style={{
                            inlineSize: 20 * scale,
                            blockSize: 20 * scale,
                          }}
                          aria-label='하위 블록 추가'
                          icon={
                            <PlusIcon width={8 * scale} height={8 * scale} />
                          }
                        />
                      )}
                    />
                  )}
                />
              </div>
            );
          })}
        </div>
      </div>
      {nodeDrag.hint &&
        createPortal(
          <div
            aria-hidden
            className={styles.experienceMapDropIndicator}
            style={{
              left: nodeDrag.hint.rect.left + 4,
              top:
                nodeDrag.hint.kind === 'before'
                  ? nodeDrag.hint.rect.top - 8
                  : nodeDrag.hint.rect.bottom + 8,
              width: Math.max(nodeDrag.hint.rect.width - 8, 0),
            }}
          />,
          document.body,
        )}
      <div className='absolute right-3 bottom-3 hidden md:block'>
        <MapZoomController
          label='맵 확대 비율'
          value={zoom}
          onValueChange={changeZoom}
        />
      </div>
      {previewActivity && (
        <ActivityPreview
          open
          title={previewActivity.name || activityPlaceholder}
          onOpenChange={(open) => {
            if (!open) {
              changeMapPreview(null);
              centerMap(activityMapId(previewActivity.id));
            }
          }}
          onPrevious={
            previewIndex > 0
              ? () =>
                  changeMapPreview(
                    activityMapId(orderedActivities[previewIndex - 1].id),
                  )
              : undefined
          }
          onNext={
            previewIndex + 1 < orderedActivities.length
              ? () =>
                  changeMapPreview(
                    activityMapId(orderedActivities[previewIndex + 1].id),
                  )
              : undefined
          }
        >
          {previewActivity.blocks.map((block) => (
            <ActivityPreviewSection
              key={block.id}
              title={
                block.value ||
                (block.sectionKind !== 'free' ? (block.label ?? '') : '')
              }
              items={block.children.map(previewItem)}
            />
          ))}
        </ActivityPreview>
      )}
    </div>
  );
}

function MapField({
  label,
  placeholder,
  initialValue = '',
  value: controlledValue,
  onSave,
  onActivate,
  editable = true,
  className,
  width,
  preview,
  limit = bodyLimit,
}: {
  label: string;
  placeholder?: string;
  initialValue?: string;
  value?: string;
  onSave?: (next: string) => void;
  onActivate?: () => boolean;
  editable?: boolean;
  className?: string;
  width: string;
  preview?: 'hover' | 'edit';
  limit?: number;
}) {
  const [localValue, setValue] = useState(initialValue);
  const value = controlledValue ?? localValue;
  const [draft, setDraft] = useState(value);
  const [editing, setEditing] = useState(false);
  const cancelBlur = useRef(false);
  const inputLimit = Math.max(limit, value.length);
  const editInput = useRef<HTMLTextAreaElement>(null);
  const mapNode = onActivate != null;
  const fieldClass = `box-border max-w-full self-start border ${className ?? 'px-[0.6875rem] py-[0.4375rem]'} ${radius.md} ${color.border.divider} ${color.bg.default} ${styles.mapBlock}`;

  useLayoutEffect(() => {
    if (!mapNode || !editing) return;
    const input = editInput.current;
    input?.focus({ preventScroll: true });
    if (input) input.setSelectionRange(input.value.length, input.value.length);
  }, [editing, mapNode]);

  if (onActivate && !editing) {
    return (
      <button
        type='button'
        data-map-fixed={!editable || undefined}
        className={`${fieldClass} ${styles.experienceMapTextButton}`}
        onClick={() => {
          if (!onActivate() || !editable) return;
          setDraft(value);
          setEditing(true);
        }}
      >
        <span className={!value ? color.text.placeholder : undefined}>
          {value || placeholder}
        </span>
      </button>
    );
  }

  return (
    <label
      className={fieldClass}
      style={{ inlineSize: width }}
      data-preview={preview}
      data-editing={editing || undefined}
    >
      <TextField.Input
        ref={editInput}
        aria-label={label}
        placeholder={placeholder}
        value={editing ? draft : value}
        maxLength={inputLimit}
        className='w-full'
        onClick={() => {
          if (!editing) setDraft(value);
          setEditing(true);
        }}
        onChange={(event) => {
          const next = event.currentTarget.value;
          if (next.length <= inputLimit) {
            setDraft(next);
            setEditing(true);
          }
        }}
        onBlur={() => {
          setEditing(false);
          if (cancelBlur.current) cancelBlur.current = false;
          else if (editing && draft !== value) {
            if (onSave) onSave(draft);
            else setValue(draft);
          }
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.keyCode === 229) return;
          if (event.key === 'Escape') {
            event.preventDefault();
            cancelBlur.current = true;
            setDraft(value);
            event.currentTarget.blur();
          } else if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}

const experienceViewChange = 'bud-experience-view-change';
const mobileExperienceQuery = '(width < 48rem)';

function getDesktopExperienceView(): ExperienceView {
  return new URLSearchParams(window.location.search).get('view') === 'map'
    ? 'map'
    : 'list';
}

function subscribeToExperienceView(onChange: () => void) {
  window.addEventListener('popstate', onChange);
  window.addEventListener(experienceViewChange, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(experienceViewChange, onChange);
  };
}

function isMobileExperienceViewport() {
  return window.matchMedia(mobileExperienceQuery).matches;
}

function subscribeToExperienceViewport(onChange: () => void) {
  const media = window.matchMedia(mobileExperienceQuery);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

function ExperienceListViewExample() {
  const id = useId();
  const desktopView = useSyncExternalStore(
    subscribeToExperienceView,
    getDesktopExperienceView,
    () => 'list' as const,
  );
  const mobile = useSyncExternalStore(
    subscribeToExperienceViewport,
    isMobileExperienceViewport,
    () => false,
  );
  const [mobileView, setMobileView] = useState<ExperienceView>('list');
  const view = mobile ? mobileView : desktopView;
  const tabId = (value: ExperienceView) => `${id}-${value}-tab`;
  const panelId = (value: ExperienceView) => `${id}-${value}-panel`;

  function changeView(next: ExperienceView) {
    if (next === 'list' && getPreviewMapId()) changeMapPreview(null);
    if (mobile) {
      setMobileView(next);
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.set('view', next);
    window.history.replaceState(null, '', url);
    window.dispatchEvent(new Event(experienceViewChange));
  }

  return (
    <Card title='경험 리스트 뷰' wide>
      <ActivityBlocks
        heading='새로운 활동 1'
        appearance='sections'
        className={styles.activityListExample}
        initialBlocks={activitySections}
        workspace={{
          view,
          mobile,
          onViewChange: changeView,
          tabId,
          panelId,
          renderToggle: (onChange) => (
            <Toggle
              appearance='segmented'
              semantics='tabs'
              aria-label='뷰 전환'
              className={styles.experienceViewToggle}
              options={[
                {
                  value: 'list',
                  label: '리스트 뷰',
                  id: tabId('list'),
                  panelId: panelId('list'),
                },
                {
                  value: 'map',
                  label: '맵 뷰',
                  id: tabId('map'),
                  panelId: panelId('map'),
                },
              ]}
              value={view}
              onValueChange={onChange}
            />
          ),
        }}
      />
    </Card>
  );
}

export function ExperienceTextExamples() {
  return (
    <>
      <ExperienceListSidebarExample />

      <Grid title='경험 리스트 활동 본문 · Bare'>
        <ExperienceListViewExample />
        <Card title='빈 블록 안내'>
          <ActivityBlocks
            heading='상세정보'
            className={styles.activityListExample}
            initialBlocks={[
              {
                label: '상세정보 템플릿',
                placeholder: detailPrompt,
                bulleted: true,
              },
            ]}
          />
        </Card>
        <Card title='드롭다운 · 빈 본문'>
          <Accordion
            appearance='plain'
            plainLayout='activity'
            defaultValue='content'
            headingLevel={6}
            items={[
              {
                value: 'content',
                title: '본문',
                content: (
                  <ActivityBlocks
                    appearance='dropdown'
                    className={`px-[0.5rem] ${styles.activityListExample}`}
                    initialBlocks={[
                      {
                        label: '활동 본문',
                        placeholder: '내용을 입력해 주세요.',
                      },
                    ]}
                  />
                ),
              },
            ]}
          />
        </Card>
      </Grid>

      <Grid title='경험 맵 활동 본문 · 맵 뷰 블럭'>
        <Card title='기본'>
          <MapField label='진행 기간' initialValue={period} width='15.5rem' />
        </Card>
        <Card title='호버'>
          <MapField
            label='진행 기간'
            initialValue={period}
            width='15.5rem'
            preview='hover'
          />
        </Card>
        <Card title='편집'>
          <MapField
            label='진행 기간'
            initialValue={period}
            width='15.8125rem'
            preview='edit'
          />
        </Card>
        <Card title='빈 본문'>
          <MapField
            label='활동 본문'
            placeholder='내용을 입력해 주세요.'
            width='9rem'
          />
        </Card>
        <Card title='빈 활동명'>
          <MapField
            label='활동명'
            placeholder='활동명을 입력해 주세요.'
            limit={nameLimit}
            width='9.75rem'
          />
        </Card>
        <Card title='입력 한도를 넘긴 기존 본문'>
          <MapField
            label='기존 맵 활동 본문'
            initialValue={importedMapBody}
            width='29.125rem'
          />
        </Card>
      </Grid>

      <Grid title='경험 활동 본문 · 모바일'>
        <Card title='리스트 빈 블록 안내'>
          <ActivityBlocks
            className={`max-w-[20.5rem] ${styles.activityListExample}`}
            initialBlocks={[
              {
                label: '모바일 리스트 활동 계기',
                placeholder: detailPrompt,
                bulleted: true,
              },
            ]}
          />
        </Card>
        <Card title='맵 블럭 · 활동 계기'>
          <MapField
            label='모바일 맵 활동 계기'
            placeholder={mobileDetailPrompt}
            width='29.125rem'
          />
        </Card>
        <Card title='맵 블럭 · 문제해결'>
          <MapField
            label='모바일 맵 문제해결'
            placeholder={summaryPrompt}
            width='16.4375rem'
          />
        </Card>
      </Grid>
    </>
  );
}
