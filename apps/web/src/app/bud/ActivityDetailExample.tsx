'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { color, radius, text, vars } from '@bud-design/tokens';
import { IconButton } from '@/components/bud/Button/IconButton';
import { KebabMenuIcon } from '@/components/bud/Icons';
import { Accordion } from '@/components/bud/Select/Accordion';
import { Icon } from '@/components/ui/icon';
import * as styles from './ActivityDetailExample.css';

type Section = {
  value: string;
  title: string;
  lines: readonly string[];
  editable?: boolean;
};

const initialSections: readonly Section[] = [
  {
    value: 'detail',
    title: '상세정보',
    // Figma 15082:3706의 확정 본문이다.
    lines: [
      '진행 기간: 2023.09 ~ 2023.12 (4개월)',
      '프로젝트 배경 및 목적: 교내 커뮤니티의 비효율적인 게시판형 거래 방식을 개선하고, 전공 서적 거래의 편의성과 신뢰도를 높이기 위한 전용 플랫폼 기획 및 앱 리뉴얼',
      '프로젝트 범위 및 구성: 기획/디자인 2명, 개발 2명 (총 4인 팀) / 본인 역할: PM 및 UX 기획',
      '대상 및 타깃: 비싼 전공 서적 가격에 부담을 느끼며, 교내 직거래를 통해 택배비 절약과 빠른 거래를 원하는 대학생',
      '주요 기술, 방법론 및 툴: Figma, Notion, Slack, Google Analytics, IDI(심층 인터뷰), Usability Test',
    ],
  },
  // 시안에서 닫혀 있는 섹션은 레거시 템플릿의 입력 안내를 쓴다.
  {
    value: 'achievement',
    title: '주요성과',
    lines: [
      '수치로 증명할 수 있는 정량적인 성과는 무엇인가요?',
      '간접적인 지표로 확인할 수 있는 정성적인 성과는 무엇인가요?',
    ],
  },
  {
    value: 'duty',
    title: '담당업무',
    lines: ['담당한 주요 업무 또는 역할을 적어주세요.'],
  },
  {
    value: 'problem',
    title: '문제해결',
    lines: ['문제해결 에피소드를 한 줄로 요약해 주세요.'],
  },
  {
    value: 'learning',
    title: '배운 점',
    lines: [
      '이 활동을 통해 새롭게 배우거나 성장한 점은 무엇이며, 향후 어떻게 활용할 계획인가요?',
    ],
  },
];

function SectionAction({
  section,
  onAdd,
  onRename,
  onDelete,
}: {
  section: Section;
  onAdd: () => void;
  onRename: (title: string) => void;
  onDelete: () => void;
}) {
  const id = useId();
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<'menu' | 'rename' | null>(null);

  function close() {
    trigger.current?.focus();
    setView(null);
  }

  useEffect(() => {
    if (!view) return;

    popover.current
      ?.querySelector<HTMLElement>(view === 'rename' ? 'input' : 'button')
      ?.focus();
    function closeOnOutsidePress(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !wrapper.current?.contains(event.target)
      )
        setView(null);
    }
    document.addEventListener('pointerdown', closeOnOutsidePress);
    return () =>
      document.removeEventListener('pointerdown', closeOnOutsidePress);
  }, [view]);

  return (
    <div
      ref={wrapper}
      className='relative'
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setView(null);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && view) close();
      }}
    >
      <IconButton
        ref={trigger}
        size='s'
        className={styles.actionButton}
        aria-label={`${section.title} 더보기`}
        aria-controls={id}
        aria-expanded={view !== null}
        icon={
          <Icon
            svg={<KebabMenuIcon />}
            className={styles.moreIcon}
            color={vars.color.icon.default}
          />
        }
        onClick={() => setView((current) => (current ? null : 'menu'))}
      />
      <div
        ref={popover}
        id={id}
        hidden={!view}
        className={`absolute end-0 top-full z-10 border p-[0.5rem] ${radius.md} ${color.bg.default} ${color.border.divider} ${text.caption.caption1.regular} ${styles.popover}`}
      >
        {view === 'menu' && (
          <div className='grid w-[7rem]'>
            <button
              type='button'
              className={styles.option}
              onClick={() => {
                onAdd();
                close();
              }}
            >
              아래에 추가
            </button>
            {section.editable && (
              <button
                type='button'
                className={styles.option}
                onClick={() => setView('rename')}
              >
                이름 변경
              </button>
            )}
            <button type='button' className={styles.option} onClick={onDelete}>
              삭제
            </button>
          </div>
        )}
        {view === 'rename' && (
          <form
            className='flex gap-[0.5rem]'
            onSubmit={(event) => {
              event.preventDefault();
              const title = new FormData(event.currentTarget)
                .get('title')
                ?.toString()
                .trim();
              if (title) onRename(title);
              close();
            }}
          >
            <input
              name='title'
              aria-label='섹션 이름'
              maxLength={500}
              defaultValue={section.title}
              className={`w-[7rem] border px-[0.5rem] ${radius.sm} ${color.border.divider}`}
            />
            <button type='submit' className={`shrink-0 ${color.text.link}`}>
              확인
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function ActivityDetailExample() {
  const [sections, setSections] = useState(initialSections);
  const [open, setOpen] = useState<readonly string[]>(['detail']);
  const nextId = useRef(0);
  const container = useRef<HTMLDivElement>(null);

  function insertSection(after?: string) {
    const value = `free-${++nextId.current}`;
    const section: Section = {
      value,
      title: '자유 블록',
      lines: ['내용을 입력해 주세요.'],
      editable: true,
    };
    setSections((current) => {
      const index = after
        ? current.findIndex((item) => item.value === after) + 1
        : 0;
      return [...current.slice(0, index), section, ...current.slice(index)];
    });
    setOpen((current) => [...current, value]);
  }

  function deleteSection(section: Section, index: number) {
    setSections((current) =>
      current.filter((item) => item.value !== section.value),
    );
    setOpen((current) => current.filter((value) => value !== section.value));
    requestAnimationFrame(() => {
      const triggers =
        container.current?.querySelectorAll<HTMLButtonElement>('h5 > button');
      (
        triggers?.[index] ??
        triggers?.[index - 1] ??
        container.current?.querySelector('button')
      )?.focus();
    });
  }

  return (
    <div ref={container}>
      {sections.length === 0 ? (
        <button
          type='button'
          className={styles.option}
          onClick={() => insertSection()}
        >
          새로운 블록 추가
        </button>
      ) : (
        <Accordion
          mode='multiple'
          plainLayout='activity'
          headingLevel={5}
          value={open}
          onValueChange={setOpen}
          items={sections.map((section, index) => ({
            value: section.value,
            title: section.title,
            content:
              section.lines.length > 1 ? (
                <ul role='list' className={styles.bullets}>
                  {section.lines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              ) : (
                <p>{section.lines[0]}</p>
              ),
            headerAction: (
              <SectionAction
                section={section}
                onAdd={() => insertSection(section.value)}
                onRename={(title) =>
                  setSections((current) =>
                    current.map((item) =>
                      item.value === section.value ? { ...item, title } : item,
                    ),
                  )
                }
                onDelete={() => deleteSection(section, index)}
              />
            ),
          }))}
        />
      )}
    </div>
  );
}
