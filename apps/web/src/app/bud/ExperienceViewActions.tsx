'use client';

import type { ReactNode } from 'react';
import {
  KebabMenuIcon,
  RedoIcon,
  TrashIcon,
  UndoIcon,
} from '@bud-design/icons';
import { color, text } from '@bud-design/tokens';
import {
  ActionButton,
  ActionMenu,
  IconButton,
  Tooltip,
  type ActionMenuItem,
} from '@bud-design/ui';

import * as styles from './TextFieldExamples.css';

export function ExperienceViewActions({
  view,
  activityName,
  groupName,
  selectedCount,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onDeleteActivity,
  onStartSelection,
  onCancelSelection,
  onDeleteSelection,
  children,
}: {
  view: 'list' | 'map';
  activityName: string | null;
  groupName: string;
  selectedCount: number | null;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onDeleteActivity: () => void;
  onStartSelection: () => void;
  onCancelSelection: () => void;
  onDeleteSelection: () => void;
  children: ReactNode;
}) {
  const selecting = view === 'map' && selectedCount !== null;
  const mobileMenu: ActionMenuItem[] = [];
  if (view === 'map' && !selecting) {
    mobileMenu.push({
      value: 'select',
      label: '블록 선택 삭제',
      onSelect: onStartSelection,
    });
  }
  mobileMenu.push({
    value: 'delete',
    label: '활동 삭제',
    onSelect: onDeleteActivity,
  });

  return (
    <>
      {activityName && (
        <div className='mb-1 flex items-start justify-between gap-3 md:hidden'>
          <div className='min-w-0'>
            <p
              className={`${text.caption.caption1.regular} ${color.text.secondary}`}
            >
              {groupName} &gt;
            </p>
            <p className={text.body.body2.semibold}>{activityName}</p>
          </div>
          <ActionMenu
            density='compact'
            side='bottom'
            align='end'
            items={mobileMenu}
            trigger={(props) => (
              <IconButton
                {...props}
                size='s'
                aria-label='활동 메뉴'
                icon={<KebabMenuIcon width={2} height={10} color='strong' />}
              />
            )}
          />
        </div>
      )}
      <div
        className={`${activityName ? 'flex' : 'hidden'} min-w-0 flex-wrap items-center justify-between gap-3 md:flex`}
      >
        <div className='flex items-center gap-5'>
          {children}
          <div className='hidden items-center gap-1 md:flex'>
            <Tooltip
              label='실행 취소 (Ctrl + Z)'
              placement='bottom'
              align='end'
              trigger={(props) => (
                <IconButton
                  {...props}
                  preset='compactOutline'
                  className={styles.experienceHistoryButton}
                  aria-label='실행 취소'
                  disabled={!canUndo}
                  icon={<UndoIcon color='defaultHover' />}
                  onClick={onUndo}
                />
              )}
            />
            <Tooltip
              label='다시 실행 (Ctrl + Shift + Z)'
              placement='bottom'
              align='end'
              trigger={(props) => (
                <IconButton
                  {...props}
                  preset='compactOutline'
                  className={styles.experienceHistoryButton}
                  aria-label='다시 실행'
                  disabled={!canRedo}
                  icon={<RedoIcon color='defaultHover' />}
                  onClick={onRedo}
                />
              )}
            />
          </div>
        </div>
        {selecting ? (
          <div className='flex items-center gap-3'>
            <ActionButton
              size='m'
              variant='neutralOutline'
              className={styles.experienceToolbarAction}
              onClick={onCancelSelection}
            >
              삭제 취소
            </ActionButton>
            <div className='hidden md:block'>
              <ExperienceSelectionDeleteButton
                count={selectedCount}
                onClick={onDeleteSelection}
              />
            </div>
          </div>
        ) : view === 'map' || activityName ? (
          <div className='hidden md:block'>
            {view === 'map' ? (
              <ActionButton
                size='m'
                variant='neutralOutline'
                className={styles.experienceToolbarAction}
                icon={<TrashIcon width={20} height={20} color='default' />}
                onClick={onStartSelection}
              >
                블록 선택 삭제
              </ActionButton>
            ) : (
              <Tooltip
                label='클릭하여 이 활동 삭제'
                placement='bottom'
                align='end'
                trigger={(props) => (
                  <ActionButton
                    {...props}
                    size='m'
                    variant='neutralOutline'
                    className={styles.experienceToolbarAction}
                    icon={<TrashIcon width={20} height={20} color='default' />}
                    onClick={onDeleteActivity}
                  >
                    이 활동 삭제
                  </ActionButton>
                )}
              />
            )}
          </div>
        ) : null}
      </div>
    </>
  );
}

export function ExperienceSelectionDeleteButton({
  count,
  onClick,
}: {
  count: number;
  onClick: () => void;
}) {
  return (
    <ActionButton
      size='m'
      variant='criticalSubtle'
      className={styles.experienceToolbarDelete}
      disabled={count === 0}
      onClick={onClick}
    >
      선택한 {count}개의 블록 삭제
    </ActionButton>
  );
}
