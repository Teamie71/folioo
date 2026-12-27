import { useState } from 'react';
import { color } from '@bud-design/tokens';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import {
  ActivityPreview,
  ActivityPreviewSection,
} from '@/components/bud/Modal/ActivityPreview';

import * as styles from './CardCompositions.css';
import { activitySections } from './modalExampleData';

const projects = [
  {
    title: '교내 중고 거래 서비스 기획',
    sections: activitySections,
  },
  {
    title: '고객 지원 가이드 개선',
    sections: [
      {
        title: '상세정보',
        lines: [
          '진행 기간: 2024.03 ~ 2024.04 (2개월)',
          '프로젝트 목적: 고객이 상담을 요청하기 전에 도움말에서 해결 방법을 찾을 수 있도록 안내 개선',
          '프로젝트 범위 및 역할: 고객 문의 분석, FAQ 구조 설계, 지원팀과 배포 후 변화 확인',
          '주요 도구: 고객 상담 기록, Notion, Figma',
        ],
      },
      {
        title: '주요성과',
        lines: [
          '안내 문구와 도움말 위치를 조정한 뒤 반복 문의 30% 감소',
          '결제·계정·서비스 이용 관련 FAQ 정리',
          '상담이 필요한 경우 고객이 준비할 정보를 미리 확인할 수 있도록 안내 추가',
        ],
      },
      {
        title: '담당업무',
        lines: [
          '고객 문의 200건을 유형과 발생 원인별로 분류',
          '고객이 도움말을 찾는 경로를 확인하고 문의가 반복되는 화면 기록',
          '고객이 자주 쓰는 표현으로 FAQ 제목과 본문 수정',
          '모바일에서 안내를 읽고 해결 절차를 따라갈 수 있는지 테스트',
          '지원팀과 상담으로 넘겨야 하는 문의 기준 정리',
        ],
      },
      {
        title: '문제해결',
        lines: [
          '고객이 입력하는 검색어와 기존 도움말 제목이 달라 필요한 안내를 찾기 어려웠어요.',
          '실제 문의에 등장한 표현을 제목에 반영하고, 문제가 생기는 화면에서 관련 FAQ로 바로 이동할 수 있게 연결했어요.',
        ],
      },
      {
        title: '배운 점',
        lines: [
          '고객이 사용하는 표현으로 안내하면 검색 결과에서 필요한 정보를 더 쉽게 알아볼 수 있다는 점을 배웠어요.',
          '변경 전후의 반복 문의를 비교해 효과를 확인하고, 새로 늘어나는 문의도 계속 살펴보기로 했어요.',
        ],
      },
    ],
  },
];

export function ExperienceMapCard() {
  const [index, setIndex] = useState<number | null>(null);
  const project = projects[index ?? 0];
  return (
    <div
      className={`relative isolate flex flex-wrap justify-center gap-4 rounded-xl p-6 ${color.bg.subtle}`}
    >
      {projects.map(({ title }, i) => (
        <ActionButton
          key={title}
          size='s'
          variant='neutralOutline'
          onClick={() => setIndex(i)}
        >
          {title}
        </ActionButton>
      ))}
      {index !== null && (
        <div className={styles.preview}>
          <ActivityPreview
            open
            title={project.title}
            onOpenChange={(open) => {
              if (!open) setIndex(null);
            }}
            onPrevious={index > 0 ? () => setIndex(index - 1) : undefined}
            onNext={
              index < projects.length - 1
                ? () => setIndex(index + 1)
                : undefined
            }
          >
            {project.sections.map(({ title, lines }) => (
              <ActivityPreviewSection
                key={title}
                title={title}
                items={lines.map((line) => ({ id: line, text: line }))}
              />
            ))}
          </ActivityPreview>
        </div>
      )}
    </div>
  );
}
