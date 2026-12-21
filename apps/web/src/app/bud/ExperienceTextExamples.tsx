'use client';

import { useId, useLayoutEffect, useRef, useState } from 'react';
import { color, radius, text } from '@bud-design/tokens';
import { ChevronDownSmallIcon } from '@bud-design/icons';
import { Accordion, TextField } from '@bud-design/ui';
import {
  TextFieldExampleCard as Card,
  TextFieldExampleGrid as Grid,
} from './TextFieldExampleGrid';
import * as styles from './TextFieldExamples.css';

const nameLimit = 20;
const bodyLimit = 500;
const period = '진행 기간: 2023.09 ~ 2023.12 (4개월)';
const detailPrompt =
  '어떤 계기로 이 활동을 시작했으며, 최종적으로 달성하고자 한 목표는 무엇인가요?';
const mobileDetailPrompt =
  '어떤 계기로 이 경험을 시작했으며, 최종적으로 달성하고자 한 목표는 무엇인가요?';
const summaryPrompt = '문제해결 에피소드를 한 줄로 요약해 주세요.';
const problemPrompts = [
  '어떤 문제가 발생했으며, 이를 해결해야 했던 이유는 무엇인가요?',
  '문제의 원인은 무엇이었고, 어떤 방식으로 원인을 파악했나요?',
  '해결책을 도출한 과정과 구체적인 실행 방법은 무엇인가요?',
  '해결책 적용 후 나타난 결과와 그 검증 방법, 그리고 이 과정을 통해 배운 점은 무엇인가요?',
];

const importedMapBody = [
  '프로젝트 초기에 사용자 인터뷰를 진행하고 업무 흐름을 정리했어요. 반복해서 나오는 불편을 유형별로 나눈 뒤 발생 빈도와 영향 범위를 비교했어요.',
  '인터뷰에서 확인한 사례를 팀에 공유하고, 바뀐 흐름을 검증할 수 있도록 기존 화면과 새로운 화면을 비교하는 테스트를 준비했어요.',
  '테스트에서는 참여자가 과제를 완료하기까지 걸린 시간과 중간에 도움을 요청한 횟수를 기록했어요. 중간 결과를 바탕으로 안내 문구와 입력 순서를 다듬었어요.',
  '개발 과정에서는 회의록에 결정 이유와 보류 항목을 남겼어요. 우선 적용할 변경사항을 정하고, 운영팀과 함께 배포 후 확인할 항목을 문서로 정리했어요.',
  '배포 후에는 반복 문의와 처리 시간을 이전 주의 수치와 비교했어요. 수치가 달라진 항목은 다시 사용자 의견을 모아 원인을 확인하고 다음 개선 목록에 추가했어요.',
  '마지막으로 프로젝트의 시작부터 검증까지 진행한 일을 단계별로 기록했어요. 새로 합류한 팀원도 같은 기준으로 결과를 해석할 수 있도록 사례와 결정 배경을 함께 남겼어요.',
  '이 본문은 이전 경험 기록을 옮긴 예시예요. 내용을 줄이거나 범위를 선택해 교체할 수 있고, 입력 한도를 넘긴 기존 문장은 그대로 보존돼요.',
].join('\n');

function nameCaretAtPoint(element: HTMLElement, x: number, y: number) {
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
          ? (nameCaretAtPoint(
              event.currentTarget,
              event.clientX,
              event.clientY,
            ) ?? value.length)
          : 0;
        startEdit(caret);
      }}
    >
      {value || placeholder}
    </button>
  );
}

type BlockContent = { label?: string; placeholder: string; bulleted?: boolean };
type ListBlock = BlockContent & { id: number; value: string };

function ActivityBlocks({
  heading,
  initialBlocks,
  showInstructions = false,
  appearance = 'block',
  className,
}: {
  heading?: string;
  initialBlocks: readonly BlockContent[];
  showInstructions?: boolean;
  appearance?: 'block' | 'dropdown';
  className?: string;
}) {
  const isDropdown = appearance === 'dropdown';
  const [blocks, setBlocks] = useState<ListBlock[]>(() =>
    initialBlocks.map((content, id) => ({ ...content, id, value: '' })),
  );
  const nextId = useRef(initialBlocks.length);
  const inputs = useRef(new Map<number, HTMLTextAreaElement>());
  const pendingFocus = useRef<{ id: number; caret: number } | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const instructionsId = useId();

  useLayoutEffect(() => {
    const focus = pendingFocus.current;
    if (focus) {
      pendingFocus.current = null;
      const input = inputs.current.get(focus.id);
      input?.focus();
      input?.setSelectionRange(focus.caret, focus.caret);
    } else if (!blocks.length) {
      addButton.current?.focus();
    }
  }, [blocks]);

  function splitBlock(
    index: number,
    value: string,
    start: number,
    end: number,
  ) {
    const block = blocks[index];
    const left = value.slice(0, start);
    const right = value.slice(end);

    const next = {
      id: nextId.current++,
      value: right,
      placeholder: block.placeholder,
      bulleted: block.bulleted,
    };

    pendingFocus.current = { id: next.id, caret: 0 };
    setBlocks([
      ...blocks.slice(0, index),
      { ...block, value: left },
      next,
      ...blocks.slice(index + 1),
    ]);
  }

  function removeBlock(index: number) {
    const previous = blocks[index - 1];
    const neighbor = previous ?? blocks[index + 1];
    pendingFocus.current = neighbor
      ? { id: neighbor.id, caret: previous?.value.length ?? 0 }
      : null;
    setBlocks(blocks.filter((_, position) => position !== index));
  }

  return (
    <div
      className={`flex min-w-0 flex-col gap-2 ${isDropdown ? styles.activityDropdownContent : ''} ${className ?? ''}`}
    >
      {heading && <p className={text.body.body2.semibold}>{heading}</p>}
      {showInstructions && (
        <p
          id={instructionsId}
          className={`${text.caption.caption1.regular} ${color.text.secondary}`}
        >
          Enter로 블록을 나누고 Shift+Enter로 줄을 바꿉니다. 빈 블록은 Backspace
          또는 Delete로 지웁니다.
        </p>
      )}
      <div
        className={
          isDropdown
            ? 'min-w-0'
            : `min-w-0 border ${radius.lg} ${color.border.placeholder} ${styles.activityBlockPadding}`
        }
      >
        {blocks.length ? (
          <ul className={`flex min-w-0 flex-col gap-2 ${text.textfield}`}>
            {blocks.map((block, index) => (
              <li
                key={block.id}
                className={`flex min-w-0 items-start gap-2 ${styles.activityBlockRow}`}
              >
                {block.bulleted && (
                  <span aria-hidden='true' className={color.text.placeholder}>
                    •
                  </span>
                )}
                <TextField.Input
                  ref={(input) => {
                    if (input) inputs.current.set(block.id, input);
                    else inputs.current.delete(block.id);
                  }}
                  aria-label={block.label ?? `본문 블록 ${index + 1}`}
                  aria-describedby={
                    showInstructions ? instructionsId : undefined
                  }
                  className='min-w-0 flex-1 [font:inherit]'
                  placeholder={block.placeholder}
                  value={block.value}
                  maxLength={bodyLimit}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    setBlocks((current) =>
                      current.map((item) =>
                        item.id === block.id ? { ...item, value } : item,
                      ),
                    );
                  }}
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing || event.keyCode === 229)
                      return;
                    const { value, selectionStart, selectionEnd } =
                      event.currentTarget;
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      if (!event.repeat)
                        splitBlock(index, value, selectionStart, selectionEnd);
                    } else if (
                      (event.key === 'Backspace' || event.key === 'Delete') &&
                      value === ''
                    ) {
                      event.preventDefault();
                      if (!event.repeat) removeBlock(index);
                    }
                  }}
                />
              </li>
            ))}
          </ul>
        ) : (
          <button
            ref={addButton}
            type='button'
            className={`cursor-pointer underline ${text.caption.caption1.regular} ${color.text.link}`}
            onClick={() => {
              const block = {
                ...initialBlocks[0],
                id: nextId.current++,
                value: '',
              };
              pendingFocus.current = { id: block.id, caret: 0 };
              setBlocks([block]);
            }}
          >
            블록 추가
          </button>
        )}
      </div>
    </div>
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
        <Card title='문제해결 템플릿 블록' wide>
          <ActivityBlocks
            heading='문제해결'
            initialBlocks={[
              { label: '문제해결 요약', placeholder: `1. ${summaryPrompt}` },
              ...problemPrompts.map((prompt) => ({
                label: prompt,
                placeholder: prompt,
                bulleted: true,
              })),
            ]}
            showInstructions
          />
        </Card>
        <Card title='빈 블록 안내'>
          <ActivityBlocks
            heading='상세정보'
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
                    className='px-[0.5rem]'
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
            className='max-w-[20.5rem]'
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
