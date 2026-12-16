'use client';

import { useState, type ReactNode } from 'react';
import { color, radius, text } from '@bud-design/tokens';
import { IconButton } from '@/components/bud/Button/IconButton';
import { KebabMenuIcon, ProfileIcon } from '@/components/bud/Icons';
import {
  ActionMenu,
  type ActionMenuItem,
  type ActionMenuTriggerProps,
} from '@/components/bud/Select/ActionMenu';

function ExampleCard({
  title,
  meta,
  children,
}: {
  title: string;
  meta: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={`flex flex-col items-stretch gap-4 border p-4 ${radius.md} ${color.bg.default} ${color.border.divider}`}
    >
      <div className='flex flex-col gap-[0.25rem]'>
        <h4 className={text.body.body2.semibold}>{title}</h4>
        <span
          className={`${text.caption.caption1.regular} ${color.text.secondary}`}
        >
          {meta}
        </span>
      </div>
      {children}
    </section>
  );
}

/** 실행한 명령을 보여 주는 줄. */
function useLastAction() {
  const [last, setLast] = useState<string | null>(null);
  const log = (
    <p
      aria-live='polite'
      className={`${text.caption.caption1.regular} ${color.text.secondary}`}
    >
      {last ? `실행: ${last}` : '메뉴에서 항목을 골라 보세요.'}
    </p>
  );
  return [setLast, log] as const;
}

function Kebab({ label, ...rest }: ActionMenuTriggerProps & { label: string }) {
  return (
    <IconButton
      {...rest}
      size='s'
      aria-label={label}
      icon={<KebabMenuIcon color='default' />}
    />
  );
}

const groups = ['기본 그룹', '대외활동', '프로젝트'];

/** 사이드바 활동 행의 케밥 메뉴(레거시 ExperienceListSidebarExperience 문구). */
function ExperienceMenuExample() {
  const [act, log] = useLastAction();
  const items: ActionMenuItem[] = [
    {
      value: 'move',
      label: '그룹 이동',
      submenu: groups
        .filter((group) => group !== '기본 그룹')
        .map((group) => ({
          value: group,
          label: group,
          onSelect: () => act(`그룹 이동 → ${group}`),
        })),
    },
    { value: 'rename', label: '이름 변경', onSelect: () => act('이름 변경') },
    { value: 'delete', label: '삭제', onSelect: () => act('삭제') },
  ];
  return (
    <ExampleCard
      title='경험 정리 – 활동 메뉴'
      meta='실제 사용. Compact · cascade. 그룹 이동에 올리거나 →로 하위 메뉴를 연다.'
    >
      <div className='flex items-center justify-between gap-2 py-1'>
        <span className={text.body.body2.regular}>교내 해커톤 참가</span>
        <ActionMenu
          items={items}
          trigger={(props) => <Kebab {...props} label='활동 메뉴' />}
        />
      </div>
      {log}
    </ExampleCard>
  );
}

const sectionTemplates = [
  '상세정보',
  '주요성과',
  '담당업무',
  '문제해결',
  '배운 점',
  '자유 블록',
];

/** 리스트 · 맵 블록 케밥 메뉴(레거시 ExperienceListBlockNode 문구). */
function BlockMenuExample({ inline = false }: { inline?: boolean }) {
  const [act, log] = useLastAction();
  const items: ActionMenuItem[] = [
    {
      value: 'add',
      label: '아래에 추가',
      submenuTitle: '템플릿 선택',
      submenu: sectionTemplates.map((label) => ({
        value: label,
        label,
        onSelect: () => act(`아래에 추가 → ${label}`),
      })),
    },
    { value: 'delete', label: '삭제', onSelect: () => act('삭제') },
  ];
  return (
    <ExampleCard
      title={inline ? '모바일 – 블록 메뉴' : '경험 정리 – 블록 메뉴'}
      meta={
        inline
          ? '실제 사용. Compact · inline. 아래에 추가를 고르면 같은 패널이 템플릿 목록으로 바뀐다. 돌아가기 버튼 · ← · Escape로 상위 목록에 복귀한다.'
          : '실제 사용. Compact · cascade. 하위 메뉴에 제목(템플릿 선택)이 붙는다.'
      }
    >
      <div className='flex items-center justify-between gap-2 py-1'>
        <span className={text.body.body2.semibold}>상세정보</span>
        <ActionMenu
          items={items}
          submenuMode={inline ? 'inline' : 'cascade'}
          align={inline ? 'end' : 'start'}
          trigger={(props) => <Kebab {...props} label='블록 메뉴' />}
        />
      </div>
      {log}
    </ExampleCard>
  );
}

/** 빈 활동의 새로운 블록 추가 버튼(레거시 ExperienceListEmptyStates 문구). */
function AddBlockExample() {
  const [act, log] = useLastAction();
  return (
    <ExampleCard
      title='경험 정리 – 새로운 블록 추가'
      meta='실제 사용. Compact · 메뉴 제목(템플릿 선택). 버튼 아래로 연다.'
    >
      <ActionMenu
        title='템플릿 선택'
        aria-label='템플릿 선택'
        items={sectionTemplates.map((label) => ({
          value: label,
          label,
          onSelect: () => act(`새로운 블록 추가 → ${label}`),
        }))}
        trigger={(props) => (
          <button
            {...props}
            type='button'
            className={`border px-4 py-2 ${radius.md} ${color.border.divider} ${text.body.body2.regular} ${color.text.default}`}
          >
            새로운 블록 추가
          </button>
        )}
      />
      {log}
    </ExampleCard>
  );
}

/** 상단 MY 메뉴(레거시 ProfileButton · ProfileDropdown 문구). */
function ProfileMenuExample() {
  const [act, log] = useLastAction();
  const [open, setOpen] = useState(false);
  return (
    <ExampleCard
      title='상단 내비게이션 – MY 메뉴'
      meta='실제 사용. Regular · 테두리 · shadow/dropdown. 열리면 MY가 굵게 color/text/primary로 바뀐다.'
    >
      <div className='flex justify-end'>
        <ActionMenu
          density='regular'
          align='end'
          open={open}
          onOpenChange={setOpen}
          aria-label='MY 메뉴'
          items={[
            {
              value: 'profile',
              label: '프로필',
              onSelect: () => act('프로필'),
            },
            {
              value: 'logout',
              label: '로그아웃',
              onSelect: () => act('로그아웃'),
            },
          ]}
          trigger={(props) => (
            <button
              {...props}
              type='button'
              className={`inline-flex cursor-pointer items-center gap-[0.25rem] py-2 ${
                open
                  ? `${text.body.body2.bold} ${color.text.primary}`
                  : `${text.body.body2.regular} ${color.text.default}`
              }`}
            >
              <ProfileIcon
                color={open ? 'selected' : 'strong'}
                aria-hidden='true'
                focusable={false}
              />
              MY
            </button>
          )}
        />
      </div>
      {log}
    </ExampleCard>
  );
}

export function ActionMenuExamples() {
  return (
    <div className='grid gap-4 md:grid-cols-2'>
      <ExperienceMenuExample />
      <BlockMenuExample />
      <AddBlockExample />
      <ProfileMenuExample />
      <BlockMenuExample inline />
    </div>
  );
}
