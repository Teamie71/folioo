'use client';

import { useState, type ReactNode } from 'react';
import { color, radius, text, vars } from '@bud-design/tokens';
import { IconButton } from '@/components/bud/Button/IconButton';
import { KebabMenuIcon } from '@/components/bud/Icons';
import {
  ActionMenu,
  type ActionMenuItem,
  type ActionMenuTriggerProps,
} from '@/components/bud/Select/ActionMenu';
import { Icon } from '@/components/ui/icon';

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
      icon={<Icon svg={<KebabMenuIcon />} color={vars.color.icon.default} />}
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

function ProfileIcon() {
  return (
    <svg width='20' height='20' viewBox='0 0 20 20' fill='none' aria-hidden>
      <path
        d='M13.2013 10.0912C14.4323 10.6724 15.482 11.5776 16.2378 12.7099C16.9935 13.8422 17.4269 15.1589 17.4913 16.5187C17.4998 16.6433 17.4834 16.7683 17.4431 16.8864C17.4027 17.0046 17.3391 17.1135 17.256 17.2067C17.173 17.2999 17.0722 17.3756 16.9594 17.4294C16.8467 17.4831 16.7245 17.5138 16.5997 17.5196C16.475 17.5254 16.3504 17.5063 16.2332 17.4633C16.1159 17.4203 16.0085 17.3543 15.9171 17.2693C15.8257 17.1842 15.7523 17.0817 15.701 16.9678C15.6498 16.854 15.6218 16.731 15.6188 16.6062C15.5506 15.1619 14.9289 13.7992 13.8826 12.8012C12.8364 11.8031 11.446 11.2463 10 11.2463C8.55405 11.2463 7.16364 11.8031 6.11738 12.8012C5.07113 13.7992 4.4494 15.1619 4.38125 16.6062C4.36441 16.8507 4.25252 17.0789 4.06953 17.2419C3.88654 17.4049 3.647 17.4897 3.40221 17.4783C3.15742 17.4668 2.92684 17.36 2.75984 17.1807C2.59285 17.0013 2.50272 16.7637 2.50875 16.5187C2.57304 15.159 3.00616 13.8425 3.76169 12.7102C4.51721 11.5779 5.56665 10.6725 6.7975 10.0912C6.00877 9.43333 5.44183 8.54845 5.17382 7.55694C4.9058 6.56543 4.94972 5.51543 5.29958 4.54976C5.64945 3.58409 6.28829 2.74964 7.12921 2.1599C7.97012 1.57017 8.97228 1.25378 9.99938 1.25378C11.0265 1.25378 12.0286 1.57017 12.8695 2.1599C13.7105 2.74964 14.3493 3.58409 14.6992 4.54976C15.049 5.51543 15.093 6.56543 14.8249 7.55694C14.5569 8.54845 13.99 9.43333 13.2013 10.0912ZM13.125 6.24997C13.125 5.42117 12.7958 4.62631 12.2097 4.04026C11.6237 3.45421 10.8288 3.12497 10 3.12497C9.1712 3.12497 8.37635 3.45421 7.79029 4.04026C7.20424 4.62631 6.875 5.42117 6.875 6.24997C6.875 7.07877 7.20424 7.87363 7.79029 8.45968C8.37635 9.04573 9.1712 9.37497 10 9.37497C10.8288 9.37497 11.6237 9.04573 12.2097 8.45968C12.7958 7.87363 13.125 7.07877 13.125 6.24997Z'
        fill='currentColor'
      />
    </svg>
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
              <Icon
                svg={<ProfileIcon />}
                size={20}
                color={open ? vars.color.icon.primary : vars.color.icon.strong}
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
