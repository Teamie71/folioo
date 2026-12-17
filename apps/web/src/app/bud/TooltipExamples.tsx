'use client';

import { useState, type ReactElement } from 'react';
import {
  ExperienceListIcon,
  KakaoIcon,
  PlusIcon,
  RedoIcon,
  RemoveCircleIcon,
  SidebarPanelIcon,
  UndoIcon,
} from '@/components/bud/Icons';
import { color, radius, text } from '@bud-design/tokens';
import { Tooltip, type TooltipProps } from '@/components/bud/Alert/Tooltip';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { IconButton } from '@/components/bud/Button/IconButton';

type IconHintProps = Omit<TooltipProps, 'trigger'> & {
  icon: ReactElement;
  name: string;
};

function IconHint({ icon, name, ...props }: IconHintProps) {
  return (
    <Tooltip
      {...props}
      trigger={(triggerProps) => (
        <IconButton {...triggerProps} aria-label={name} icon={icon} size='m' />
      )}
    />
  );
}

export function TooltipExamples() {
  const [zooming, setZooming] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const suppressed = zooming || menuOpen;

  return (
    <div
      className={`flex flex-col gap-[1.25rem] border p-[1rem] ${radius.lg} ${color.border.divider}`}
    >
      <div className='flex flex-col gap-[0.5rem]'>
        <h4 className={text.body.body2.semibold}>경험 정리 상단 툴바</h4>
        <div className='flex flex-wrap items-center gap-[0.5rem]'>
          <Tooltip
            label='실행 취소 (Ctrl + Z)'
            placement='bottom'
            align='end'
            trigger={(props) => (
              <IconButton
                {...props}
                preset='compactOutline'
                aria-label='실행 취소'
                icon={<UndoIcon />}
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
                aria-label='다시 실행'
                icon={<RedoIcon />}
              />
            )}
          />
          <Tooltip
            label='클릭하여 이 활동 삭제'
            placement='bottom'
            align='end'
            trigger={(props) => (
              <ActionButton {...props} size='m' variant='neutralOutline'>
                활동 삭제
              </ActionButton>
            )}
          />
        </div>
      </div>

      <div className='flex flex-col gap-[0.5rem]'>
        <h4 className={text.body.body2.semibold}>
          사이드바 · 에이전트 · 카카오톡 연동
        </h4>
        <div className='flex flex-wrap items-center gap-[0.5rem]'>
          <IconHint
            name='나의 경험 탭 열기'
            label='클릭하여 나의 경험 탭 열기'
            placement='bottom'
            align='start'
            icon={<ExperienceListIcon />}
          />
          <IconHint
            name='에이전트 탭 열기'
            label='클릭하여 에이전트 탭 열기'
            placement='bottom'
            align='end'
            icon={<SidebarPanelIcon />}
          />
          <IconHint
            name='카카오톡 연동'
            label='카카오톡으로 이용하기'
            placement='bottom'
            align='end'
            icon={<KakaoIcon />}
          />
        </div>
      </div>

      <div className='flex flex-col gap-[0.5rem]'>
        <h4 className={text.body.body2.semibold}>경험 맵 · 리스트</h4>
        <div className='flex flex-wrap items-center gap-[0.5rem]'>
          <IconHint
            name='하위 블록 추가'
            label='클릭하여 하위 블록 추가'
            disabled={suppressed}
            icon={<PlusIcon />}
          />
          <IconHint
            name='블록 삭제'
            label='클릭하여 해당 블록 삭제'
            disabled={suppressed}
            icon={<RemoveCircleIcon />}
          />
          <Tooltip
            label='드래그해서 옮기기'
            align='start'
            disabled={suppressed}
            trigger={(props) => (
              <ActionButton
                {...props}
                size='m'
                variant='neutralOutline'
                draggable
              >
                드래그 핸들
              </ActionButton>
            )}
          />
          <IconHint
            name='그룹 추가'
            label='클릭하여 그룹 추가'
            disabled={suppressed}
            icon={<PlusIcon />}
          />
          <IconHint
            name='활동 추가'
            label='클릭하여 활동 추가'
            disabled={suppressed}
            icon={<PlusIcon />}
          />
        </div>
        <div
          className={`flex flex-wrap gap-[0.75rem] ${text.caption.caption1.regular}`}
        >
          <label className='flex items-center gap-[0.25rem]'>
            <input
              type='checkbox'
              checked={zooming}
              onChange={(event) => setZooming(event.target.checked)}
            />
            줌 조작 중
          </label>
          <label className='flex items-center gap-[0.25rem]'>
            <input
              type='checkbox'
              checked={menuOpen}
              onChange={(event) => setMenuOpen(event.target.checked)}
            />
            캔버스 메뉴 열림
          </label>
        </div>
      </div>
    </div>
  );
}
