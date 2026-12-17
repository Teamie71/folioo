'use client';

import { type ReactNode, useState } from 'react';
import { color, radius, text } from '@bud-design/tokens';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import {
  RichText,
  type RichTextAnnotation,
  type RichTextAnnotationType,
} from '@/components/bud/Content/RichText';
import { Toggle } from '@/components/bud/Select/Toggle';

interface ActivityAnnotationLine {
  readonly type: RichTextAnnotationType;
  readonly text: string;
  readonly comment: string;
}

const CORRECTION_TOGGLE_OPTIONS = [
  { value: 'reduce', label: '축소 또는 제외' },
  { value: 'emphasize', label: '구체화하여 강조' },
] as const;

const SUMMARY_MARKDOWN = `### 핵심 요약
지원 직무(프로덕트 매니저)의 핵심 역량인 **문제 정의 → 가설 검증 → 지표 개선** 흐름이 포트폴리오 전반에 잘 드러나 있습니다.
다만 프로젝트 배경 설명이 길어져 정량 성과가 뒤로 밀리는 구간이 있어, 첫 문단에서 핵심 수치를 먼저 제시하는 구성이 유리합니다.

- 강점: [교내 전공 서적 거래 플랫폼](https://folioo.ai)의 전환율 개선 근거가 명확함
- 보완점: 팀 전체 성과와 본인 기여도를 수치로 분리해 제시할 것`;

const JD_MARKDOWN = `## 주요 업무
- 사용자 행동 데이터(GA4, SQL)를 기반으로 핵심 퍼널 이탈 원인을 정의하고 개선 과제를 도출합니다.
- 디자인·개발 직군과 협업하여 실험 단위 기능을 설계하고 배포 후 지표를 검증합니다.

## 자격 요건
- 모바일/웹 프로덕트 기획 또는 운영 경험 1년 이상
- 정성 인터뷰(IDI)와 정량 지표를 결합해 우선순위를 정한 경험`;

const COMPANY_INSIGHT_MARKDOWN = `### 최근 사업 방향
커머스 핵심 카테고리에서 **재구매율과 탐색 효율**을 동시에 끌어올리는 개인화 추천 고도화에 집중하고 있습니다.
포트폴리오에서 단순 화면 개편보다 **탐색 단계 단축과 거래 완료율 변화**를 강조하면 직무 적합도를 빠르게 전달할 수 있습니다.`;

const HIGHLIGHT_POINT_TEXT = `1. 교내 서적 거래 플랫폼 리뉴얼에서 결제 전환율을 18% 개선한 문제 해결 과정
2. 4인 팀에서 PM과 UX 기획을 겸하며 디자이너·개발자 간 스펙 충돌을 조율한 경험`;

const DETAIL_ACTIVITY_MARKDOWN = `- 교내 커뮤니티 게시판은 거래 글이 섞여 있어 학생들이 원하는 전공 서적을 찾기 어렵다는 오랜 배경이 있었고, 기존에도 여러 차례 비슷한 불만이 제기되었습니다.
- 팀원들과 매주 정기 회의를 진행하며 일정표를 업데이트하고 회의록을 공유했습니다.
- 6주간 리뉴얼을 주도해 핵심 검색·결제 퍼널을 재설계하고 출시 후 4주 기준 거래 완료율을 18% 개선했습니다.`;

const DETAIL_ACTIVITY_LINES: readonly ActivityAnnotationLine[] = [
  {
    type: 'reduce',
    text: '교내 커뮤니티 게시판은 거래 글이 섞여 있어 학생들이 원하는 전공 서적을 찾기 어렵다는 오랜 배경이 있었고, 기존에도 여러 차례 비슷한 불만이 제기되었습니다.',
    comment:
      '배경 설명이 두 절로 중복됩니다. 핵심 문제(검색 불가·신뢰도 저하)만 한 문장으로 압축해 주세요.',
  },
  {
    type: 'reduce',
    text: '팀원들과 매주 정기 회의를 진행하며 일정표를 업데이트하고 회의록을 공유했습니다.',
    comment:
      '일반적인 협업 루틴보다 본인이 직접 내린 의사결정이나 우선순위 조정 사례로 대체하는 편이 설득력이 높습니다.',
  },
  {
    type: 'emphasize',
    text: '6주간 리뉴얼을 주도해 핵심 검색·결제 퍼널을 재설계하고 출시 후 4주 기준 거래 완료율을 18% 개선했습니다.',
    comment:
      '핵심 성과 문장입니다. 리뉴얼 전후 거래 건수 모수와 검색 단계 이탈률 변화를 함께 제시하면 임팩트가 커집니다.',
  },
];

const ROLE_ACTIVITY_MARKDOWN = `- 심층 인터뷰 12건과 퍼널 로그를 분석해 학과·과목 기준 필터와 판매자 인증 배지를 설계했습니다.
- 디자인·개발 파트 간 QA 이슈를 정리해 스프린트 내 배포 일정을 맞췄습니다.`;

const ROLE_ACTIVITY_LINES: readonly ActivityAnnotationLine[] = [
  {
    type: 'reduce',
    text: '디자인·개발 파트 간 QA 이슈를 정리해 스프린트 내 배포 일정을 맞췄습니다.',
    comment:
      '단순 일정 준수 요약은 비중을 줄이고, 어떤 기술 제약을 어떻게 조율했는지 중심으로 정리해 주세요.',
  },
  {
    type: 'emphasize',
    text: '심층 인터뷰 12건과 퍼널 로그를 분석해 학과·과목 기준 필터와 판매자 인증 배지를 설계했습니다.',
    comment:
      '정성 조사와 정량 데이터를 결합한 좋은 사례입니다. 12건 중 필터 설계로 직결된 대표 인사이트 1가지를 덧붙여 주세요.',
  },
];

const ANNOTATION_SCOPE_MARKDOWN = `- 배경 설명이 중복되어 핵심 메시지가 흐려지는 구간은 길이를 줄여 첫 문단 가독성을 확보해야 합니다.
- **[Folioo 리서치 문서](https://folioo.ai)** 기준으로 심층 인터뷰 12건을 정리해 핵심 이탈 지점을 도출했고, 거래 완료율을 18% 개선했습니다.
  - 중첩 목록 내부에서도 반복 구절이 안전하게 강조됩니다: 거래 완료율을 18% 개선했습니다.`;

const ANNOTATION_SCOPE_LINES: readonly ActivityAnnotationLine[] = [
  {
    type: 'reduce',
    text: '배경 설명이 중복되어 핵심 메시지가 흐려지는 구간은 길이를 줄여 첫 문단 가독성을 확보해야 합니다.',
    comment:
      '긴 구절 우선 매칭 확인 (아래 짧은 중복 구절과 겹쳐도 중복 마크업 없이 1회만 강조)',
  },
  {
    type: 'reduce',
    text: '핵심 메시지가 흐려지는 구간',
    comment:
      '겹침 검증용 짧은 구절 (긴 구절과 겹치므로 본문에서는 중복 마크업 없이 안전하게 스킵)',
  },
  {
    type: 'emphasize',
    text: 'Folioo 리서치 문서 기준으로 심층 인터뷰 12건을 정리해 핵심 이탈 지점을 도출했고,',
    comment:
      '굵게(**)와 링크([text](url))가 섞인 문장에서도 서식과 링크 색상을 유지한 채 강조',
  },
  {
    type: 'emphasize',
    text: '거래 완료율을 18% 개선했습니다.',
    comment: '상위 목록과 중첩 목록에 반복 등장하는 구절을 모두 강조',
  },
  {
    type: 'emphasize',
    text: '원문에 존재하지 않는 불일치 구절',
    comment: '불일치 항목은 본문 마크업을 깨뜨리지 않고 안전하게 무시',
  },
];

const LEARNING_ORIGIN_MARKDOWN = `- 정성 인터뷰에서 도출한 가설을 배포 전 프로토타입 테스트로 먼저 검증하며 개발 리소스를 절감했습니다.
- 지표 정의 시점부터 데이터 로그 설계를 함께 챙겨 출시 직후 퍼널별 전환율을 추적할 수 있었습니다.`;

const FORMAT_VERIFICATION_MARKDOWN = `# 제목 1 (header/h1)
## 제목 2 (header/h3)
### 제목 3 (header/h4)
#### 하위 제목 (body/body2/bold)

단일 줄바꿈이 적용되는 첫째 줄
바로 다음 줄로 내려옵니다. **굵게**, *기울임*, ~~취소선~~, [외부 링크](https://folioo.ai), 인라인 코드 \`text.textfield\` 를 함께 확인합니다.

> 인용문은 \`textfield\` 타이포와 앞쪽 여백 \`spacing.sm\`, 왼쪽 \`border.divider\`를 사용합니다.

---

- 상위 목록 항목
  - 중첩 목록 항목 A
  - 중첩 목록 항목 B

- [x] 읽기 전용 완료 체크 항목 (**인라인 서식 포함**)
- [ ] 읽기 전용 미완료 체크 항목

| 항목 | 적용 토큰 | 비고 (좁은 화면 가로 스크롤 확인용 긴 설명 열) |
| --- | --- | --- |
| 헤더 | body/body2/bold · color/bg/subtle | 표 영역 안에서만 가로로 스크롤되며 본문 너비를 늘리지 않습니다. |
| 셀 | body/body2/regular · color/text/default | 셀 좌우 spacing.sm · 상하 spacing.xs · 테두리 color/border/divider |

\`\`\`ts
// 긴 코드 블록은 별도 고정폭 폰트 없이 text.textfield와 color.bg.subtle을 유지하며 영역 내부에서 가로 스크롤합니다.
const summary = overallReview?.trim() || '--';
\`\`\`

임의 HTML 차단 검증: <script>alert('xss')</script> <div style="color:red">raw html</div>`;

function ExampleSection({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={`flex min-w-0 flex-col gap-[1rem] border p-[1.25rem] ${radius.md} ${color.border.divider} ${color.bg.default}`}
    >
      <div className='flex flex-wrap items-start justify-between gap-[0.75rem]'>
        <div className='flex min-w-0 flex-[1_1_20rem] flex-col gap-[0.25rem]'>
          <h4 className={text.body.body2.semibold}>{title}</h4>
          {description && (
            <p
              className={`${text.caption.caption1.regular} ${color.text.secondary}`}
            >
              {description}
            </p>
          )}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** 미구현 Card 자리를 표시하는 플레이스홀더 */
function UnbuiltCardSlot({
  title,
  note,
  children,
}: {
  title?: string;
  note: string;
  children: ReactNode;
}) {
  return (
    <div className='flex min-w-0 flex-col gap-[1rem]'>
      {title && (
        <h5 className={`${text.header.h5} ${color.text.default}`}>{title}</h5>
      )}
      <div
        className={`flex min-w-0 flex-col gap-[0.75rem] border border-dashed px-[1.5rem] py-[1.25rem] ${radius['2xl']} ${color.border.placeholder} ${color.bg.default}`}
      >
        <div className='flex flex-wrap items-center gap-[0.5rem]'>
          <span
            className={`${text.caption.caption1.bold} ${color.text.secondary}`}
          >
            [Card]
          </span>
          <span
            className={`${text.caption.caption1.regular} ${color.text.secondary}`}
          >
            {note}
          </span>
        </div>
        {children}
      </div>
    </div>
  );
}

function ActivityReviewCard({
  title,
  note,
  markdown,
  lines,
  defaultFilter,
}: {
  title: string;
  note: string;
  markdown: string;
  lines: readonly ActivityAnnotationLine[];
  defaultFilter: RichTextAnnotationType;
}) {
  const [filter, setFilter] = useState<RichTextAnnotationType>(defaultFilter);
  const activeLines = lines.filter((line) => line.type === filter);
  const activeAnnotations: readonly RichTextAnnotation[] = activeLines.map(
    ({ text: targetText, type }) => ({ text: targetText, type }),
  );

  return (
    /* TODO: 공통 Card(Outline · Title Above · 2열 분할 패널) 컴포넌트가 준비되면 바깥 패널을 교체한다. */
    <UnbuiltCardSlot title={title} note={note}>
      <div className='grid min-h-[11.375rem] min-w-0 grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)] gap-[2.5rem]'>
        <RichText
          markdown={markdown}
          headingLevel={4}
          annotations={activeAnnotations}
        />
        <div
          className={`border-s ${color.border.divider}`}
          aria-hidden='true'
        />
        <div className='flex min-w-0 flex-col gap-[2rem]'>
          <Toggle
            appearance='pill'
            aria-label={`${title} 첨삭 의견 종류 선택`}
            value={filter}
            onValueChange={setFilter}
            options={CORRECTION_TOGGLE_OPTIONS}
          />
          <ol
            className={`flex list-decimal flex-col gap-[0.5rem] ps-[1.5rem] ${text.textfield} ${color.text.default}`}
          >
            {activeLines.map((line) => (
              <li key={line.text}>{line.comment}</li>
            ))}
          </ol>
        </div>
      </div>
    </UnbuiltCardSlot>
  );
}

export function RichTextExamples() {
  const [summaryEmpty, setSummaryEmpty] = useState(false);
  const [supportEmpty, setSupportEmpty] = useState(false);
  const [emptyFilter, setEmptyFilter] =
    useState<RichTextAnnotationType>('reduce');
  const [showOriginWithoutGuide, setShowOriginWithoutGuide] = useState(false);
  const [narrowFormat, setNarrowFormat] = useState(false);

  return (
    <div className='flex min-w-0 flex-col gap-[1.5rem]'>
      {/* 1. 첨삭 총평 (14974:1085) */}
      <ExampleSection
        title='첨삭 총평 (기본 RichText · PC 전용)'
        description='상위 Card 위에 총평 제목을 둡니다. 값이 비었거나 공백만 있으면 "--"를 표시합니다.'
        action={
          <ActionButton
            size='s'
            variant={summaryEmpty ? 'brandOutline' : 'neutralOutline'}
            onClick={() => setSummaryEmpty((prev) => !prev)}
          >
            {summaryEmpty ? '총평 본문 보기' : '빈 값("--") 확인'}
          </ActionButton>
        }
      >
        {/* TODO: 공통 Card(Outline · Title Above) 컴포넌트가 준비되면 바깥 패널을 교체한다. */}
        <UnbuiltCardSlot
          title='총평'
          note='Outline · Title Above 패널 (미구현 — Card 카테고리 구축 후 교체)'
        >
          <RichText
            markdown={summaryEmpty ? '--' : SUMMARY_MARKDOWN}
            headingLevel={3}
          />
        </UnbuiltCardSlot>
      </ExampleSection>

      {/* 2. 첨삭 지원 정보의 JD · 기업 분석 (14974:1156) */}
      <ExampleSection
        title='첨삭 지원 정보의 JD · 기업 분석 (기본 RichText · PC 전용)'
        description='필드별 제목과 공백을 정리한 빈 값 "--"는 지원 정보 화면에서 처리합니다.'
        action={
          <ActionButton
            size='s'
            variant={supportEmpty ? 'brandOutline' : 'neutralOutline'}
            onClick={() => setSupportEmpty((prev) => !prev)}
          >
            {supportEmpty ? 'JD · 기업 분석 보기' : '빈 값("--") 확인'}
          </ActionButton>
        }
      >
        <div className='flex min-w-0 flex-col gap-[1.5rem]'>
          {/* TODO: 공통 Card(Outline · Title Above) 컴포넌트가 준비되면 JD 패널을 교체한다. */}
          <UnbuiltCardSlot
            title='Job Description'
            note='Outline · Title Above 패널 (미구현 — Card 카테고리 구축 후 교체)'
          >
            <RichText
              markdown={supportEmpty ? '--' : JD_MARKDOWN}
              headingLevel={3}
            />
          </UnbuiltCardSlot>

          {/* TODO: 공통 Card(Outline · Title Above) 컴포넌트가 준비되면 기업 분석 패널을 교체한다. */}
          <UnbuiltCardSlot
            title='기업 분석 정보'
            note='Outline · Title Above 패널 (미구현 — Card 카테고리 구축 후 교체)'
          >
            <RichText
              markdown={supportEmpty ? '--' : COMPANY_INSIGHT_MARKDOWN}
              headingLevel={3}
            />
          </UnbuiltCardSlot>
        </div>
      </ExampleSection>

      {/* 3. 첨삭 지원 정보의 강조 포인트 (14974:1306) */}
      <ExampleSection
        title='첨삭 지원 정보의 강조 포인트 (일반 텍스트 · PC 전용)'
        description='Markdown이 아닌 일반 텍스트로 줄바꿈을 보존하고 Card의 body/body2/regular 조합에 맞춥니다.'
      >
        {/* TODO: 공통 Card(Outline · Title Above) 컴포넌트가 준비되면 강조 포인트 패널을 교체한다. */}
        <UnbuiltCardSlot
          title='강조 포인트'
          note='Outline · Title Above 패널 · 일반 텍스트 (미구현 — Card 카테고리 구축 후 교체)'
        >
          <p
            className={`[overflow-wrap:anywhere] whitespace-pre-wrap ${text.body.body2.regular} ${color.text.default}`}
          >
            {HIGHLIGHT_POINT_TEXT}
          </p>
        </UnbuiltCardSlot>
      </ExampleSection>

      {/* 4. 첨삭 활동 상세 원문 (14974:1388) */}
      <ExampleSection
        title='첨삭 활동 상세 원문 (RichText · 인라인 강조 · PC 전용)'
        description='Figma 첨삭 결과(활동) 화면 조합 그대로 섹션별 Pill Toggle을 바꾸면 원문 강조(축소 color.bg.errorLight / 강조 color.bg.successLight)와 번호 의견 목록을 함께 갱신합니다.'
      >
        <div className='flex min-w-0 flex-col gap-[1.5rem]'>
          <ActivityReviewCard
            title='상세정보'
            note='활동 상세 2열 분할 Card 패널 · 축소 또는 제외 기본 선택 (미구현 — Card 카테고리 구축 후 교체)'
            markdown={DETAIL_ACTIVITY_MARKDOWN}
            lines={DETAIL_ACTIVITY_LINES}
            defaultFilter='reduce'
          />
          <ActivityReviewCard
            title='담당업무'
            note='활동 상세 2열 분할 Card 패널 · 구체화하여 강조 기본 선택 (미구현 — Card 카테고리 구축 후 교체)'
            markdown={ROLE_ACTIVITY_MARKDOWN}
            lines={ROLE_ACTIVITY_LINES}
            defaultFilter='emphasize'
          />
        </div>
      </ExampleSection>

      {/* 5. 활동 강조 범위 (14974:1502) */}
      <ExampleSection
        title='활동 강조 범위 (텍스트 표시 범위 · 토큰 적용 · PC 전용)'
        description='임의 HTML(rehype-raw) 없이 AST 텍스트 노드 기반으로 <mark>를 적용합니다. 인라인 서식(굵게·링크) 혼합, 중첩 목록, 반복·겹침·불일치 매칭과 스크린리더 라벨을 검증합니다.'
      >
        <ActivityReviewCard
          title='강조 범위 AST 검증'
          note='반복 · 겹침 · 불일치 · 인라인 서식 내부 매칭 검증용 패널 (미구현 — Card 카테고리 구축 후 교체)'
          markdown={ANNOTATION_SCOPE_MARKDOWN}
          lines={ANNOTATION_SCOPE_LINES}
          defaultFilter='emphasize'
        />
      </ExampleSection>

      {/* 6. 활동 원문 · 의견 없음 (14974:1517) */}
      <ExampleSection
        title='활동 원문 · 의견 없음 (화면별 빈 값 · PC 전용)'
        description='원문 없음("첨삭할 내용이 존재하지 않아요.")과 선택한 첨삭 의견 없음("해당하는 첨삭 가이드가 존재하지 않아요.")을 각각의 대체 문구로 표시합니다.'
        action={
          <ActionButton
            size='s'
            variant={showOriginWithoutGuide ? 'brandOutline' : 'neutralOutline'}
            onClick={() => setShowOriginWithoutGuide((prev) => !prev)}
          >
            {showOriginWithoutGuide
              ? '원문 · 의견 모두 없음 보기'
              : '원문 있음 · 의견만 없음 확인'}
          </ActionButton>
        }
      >
        {/* TODO: 공통 Card(Outline · Title Above · 2열 분할 패널) 컴포넌트가 준비되면 바깥 패널을 교체한다. */}
        <UnbuiltCardSlot
          title='배운 점'
          note='활동 상세 2열 분할 Card 패널 · 빈 상태 (미구현 — Card 카테고리 구축 후 교체)'
        >
          <div className='grid min-h-[11.375rem] min-w-0 grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)] gap-[2.5rem]'>
            {showOriginWithoutGuide ? (
              <RichText markdown={LEARNING_ORIGIN_MARKDOWN} headingLevel={4} />
            ) : (
              <p
                className={`flex flex-auto items-center justify-center text-center ${text.body.body2.regular} ${color.text.secondary}`}
              >
                첨삭할 내용이 존재하지 않아요.
              </p>
            )}
            <div
              className={`border-s ${color.border.divider}`}
              aria-hidden='true'
            />
            <div className='flex min-w-0 flex-col gap-[2rem]'>
              <Toggle
                appearance='pill'
                aria-label='배운 점 첨삭 의견 종류 선택'
                value={emptyFilter}
                onValueChange={setEmptyFilter}
                options={CORRECTION_TOGGLE_OPTIONS}
              />
              <p
                className={`flex flex-auto items-center justify-center text-center ${text.body.body2.regular} ${color.text.secondary}`}
              >
                해당하는 첨삭 가이드가 존재하지 않아요.
              </p>
            </div>
          </div>
        </UnbuiltCardSlot>
      </ExampleSection>

      {/* 7. Markdown 서식 검증 (14974:1532) */}
      <ExampleSection
        title='Markdown 서식 검증 (GFM · 줄바꿈 · 좁은 화면 · PC 전용)'
        description='제목(h1/h3/h4/하위 제목), 링크, 취소선, 중첩 목록, 읽기 전용 체크 목록, 인용문, 구분선, 표, 인라인 코드·코드 블록(textfield 타이포), 임의 HTML 이스케이프와 좁은 영역 가로 스크롤을 확인합니다.'
        action={
          <ActionButton
            size='s'
            variant={narrowFormat ? 'brandOutline' : 'neutralOutline'}
            onClick={() => setNarrowFormat((prev) => !prev)}
          >
            {narrowFormat ? '기본 너비로 보기' : '좁은 영역(448px) 스크롤 확인'}
          </ActionButton>
        }
      >
        <div
          className={
            narrowFormat
              ? `w-full max-w-[28rem] min-w-0 border p-[1rem] ${radius.md} ${color.border.divider} ${color.bg.default}`
              : undefined
          }
        >
          <RichText markdown={FORMAT_VERIFICATION_MARKDOWN} headingLevel={3} />
        </div>
      </ExampleSection>
    </div>
  );
}
