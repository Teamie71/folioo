'use client';

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type DragEvent,
  type HTMLAttributes,
  type SetStateAction,
  type KeyboardEvent,
} from 'react';
import { color, radius, text } from '@bud-design/tokens';
import { ChevronDownSmallIcon, KebabMenuIcon } from '@bud-design/icons';
import {
  Accordion,
  ActionMenu,
  TextField,
  Tooltip,
  type ActionMenuItem,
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
  getActivityDropInsertion,
  getActivityDropTarget,
  isInBlock,
  resolveActivityDropHint,
  resolveSectionTouchDropHint,
  type ActivityDropHint,
} from './ExperienceListDrag';
import * as styles from './TextFieldExamples.css';
import { useActivitySectionTouchDrag } from './useActivitySectionTouchDrag';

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

function caretAtPoint(element: HTMLElement, x: number, y: number) {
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
}: {
  label: string;
  value: string;
  onSave: (value: string) => void;
  placeholder: string;
  truncate?: boolean;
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

type BlockHistory = {
  blocks: ListBlock[];
  past: ListBlock[][];
  future: ListBlock[][];
};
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

function ActivityBlocks({
  heading,
  initialBlocks,
  appearance = 'block',
  className,
}: {
  heading?: string;
  initialBlocks: readonly BlockContent[];
  appearance?: 'block' | 'dropdown' | 'sections';
  className?: string;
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
  const [{ blocks }, setHistory] = useState<BlockHistory>(() => ({
    blocks: initialState.blocks,
    past: [],
    future: [],
  }));
  const [drag, setDrag] = useState<BlockDrag | null>(null);
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>(() =>
    Object.fromEntries(
      initialState.blocks.slice(1).map(({ id }) => [id, true]),
    ),
  );

  const editor = useRef<HTMLDivElement>(null);
  const [editRequest, requestEdit] = useState<EditorFocus | null>(null);
  const dropHint = useRef<ActivityDropHint | null>(null);
  const touchSource = useRef<BlockSource | null>(null);
  const baseDepth = appearance === 'sections' ? 0 : 1;

  const setBlocks: UpdateBlocks = (update) => {
    setHistory((current) => {
      const next = update(current.blocks);
      if (next === current.blocks) return current;
      return {
        blocks: next,
        past: [...current.past, current.blocks],
        future: [],
      };
    });
  };

  function restoreBlocks(redo: boolean) {
    requestEdit(null);
    const element = editor.current;
    if (element && !element.contains(element.ownerDocument.activeElement))
      element.focus({ preventScroll: true });
    setHistory((current) => {
      const { blocks, past, future } = current;
      const restored = (redo ? future : past).at(-1);
      if (!restored) return current;
      return {
        blocks: restored,
        past: redo ? [...past, blocks] : past.slice(0, -1),
        future: redo ? future.slice(0, -1) : [...future, blocks],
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

  return (
    <div
      ref={editor}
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
      {heading && (
        <h6 className={`${text.body.body2.semibold} ${color.text.default}`}>
          {heading}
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
        <ActivityBlockList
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
      </div>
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

function MapField({
  label,
  placeholder,
  initialValue = '',
  width,
  preview,
  limit = bodyLimit,
}: {
  label: string;
  placeholder?: string;
  initialValue?: string;
  width: string;
  preview?: 'hover' | 'edit';
  limit?: number;
}) {
  const [value, setValue] = useState(initialValue);
  const [draft, setDraft] = useState(initialValue);
  const [editing, setEditing] = useState(false);
  const cancelBlur = useRef(false);
  const inputLimit = Math.max(limit, value.length);

  return (
    <label
      className={`box-border max-w-full self-start border px-[0.6875rem] py-[0.4375rem] ${radius.md} ${color.border.divider} ${color.bg.default} ${styles.mapBlock}`}
      style={{ inlineSize: width }}
      data-preview={preview}
      data-editing={editing || undefined}
    >
      <TextField.Input
        aria-label={label}
        placeholder={placeholder}
        value={draft}
        maxLength={inputLimit}
        className='w-full'
        onClick={() => setEditing(true)}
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
          else if (draft !== value) setValue(draft);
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

export function ExperienceTextExamples() {
  const [groupName, setGroupName] = useState('새로운 그룹 1');
  const [activityName, setActivityName] = useState('새로운 활동 1');
  const [groupExpanded, setGroupExpanded] = useState(true);
  const groupActivitiesId = useId();

  return (
    <>
      <Grid title='경험 그룹명·활동명'>
        <Card title='경험 리스트 사이드바' compact>
          <div className='flex min-w-0 flex-col gap-1'>
            <div
              className={`${styles.experienceGroupName} ${text.body.body2.regular} ${color.text.default}`}
            >
              <button
                type='button'
                aria-label={groupName || '그룹'}
                aria-expanded={groupExpanded}
                aria-controls={groupActivitiesId}
                className='flex size-4 shrink-0 cursor-pointer items-center justify-center'
                onClick={(event) => {
                  event.currentTarget.focus({ preventScroll: true });
                  setGroupExpanded((expanded) => !expanded);
                }}
              >
                <ChevronDownSmallIcon
                  aria-hidden='true'
                  color='default'
                  className={`transition-transform ${groupExpanded ? 'rotate-0' : '-rotate-90'}`}
                />
              </button>
              <div className='min-w-0 flex-1'>
                <ExperienceName
                  label='그룹명'
                  value={groupName}
                  onSave={setGroupName}
                  placeholder='그룹명을 입력해 주세요.'
                  truncate
                />
              </div>
            </div>
            <div
              id={groupActivitiesId}
              hidden={!groupExpanded}
              className={`${styles.experienceSidebarActivityName} ${text.body.body2.semibold} ${color.text.default}`}
            >
              <ExperienceName
                label='사이드바 활동명'
                value={activityName}
                onSave={setActivityName}
                placeholder='활동명을 입력해 주세요.'
                truncate
              />
            </div>
          </div>
        </Card>
        <Card title='경험 리스트 헤더 · 활동명' compact>
          <div className={`${text.header.h5} ${color.text.default}`}>
            <ExperienceName
              label='활동명'
              value={activityName}
              onSave={setActivityName}
              placeholder='활동명을 입력해 주세요.'
            />
          </div>
        </Card>
      </Grid>

      <Grid title='경험 리스트 활동 본문 · Bare'>
        <Card title='경험 리스트 뷰' wide>
          <ActivityBlocks
            appearance='sections'
            className={styles.activityListExample}
            initialBlocks={activitySections}
          />
        </Card>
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
