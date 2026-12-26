export type ActivitySectionKind =
  'detail' | 'achievement' | 'duty' | 'problem' | 'learning' | 'free';

export type BlockContent = {
  label?: string;
  placeholder: string;
  bulleted?: boolean;
  sectionKind?: ActivitySectionKind;
  children?: readonly BlockContent[];
};

type Addition = { label: string; blocks: readonly BlockContent[] };

const summaryPrompt = '문제해결 에피소드를 한 줄로 요약해 주세요.';
const dutyPrompt = '담당한 주요 업무 또는 역할을 적어주세요.';
const learningPrompt =
  '이 활동을 통해 새롭게 배우거나 성장한 점은 무엇이며, 향후 어떻게 활용할 계획인가요?';

const sectionPrompts = {
  detail: [
    '어떤 계기로 이 활동을 시작했으며, 최종적으로 달성하고자 한 목표는 무엇인가요?',
    '전체 진행 기간은 언제부터 언제까지였나요?',
    '본인의 역할은 무엇이었으며, 전체 인원과 역할 분담은 어떻게 구성되었나요?',
    '주요 타깃, 사용자, 혹은 고객은 누구였나요?',
    '진행 과정에서 본인이 직접 활용한 기술, 방법론, 혹은 툴은 무엇인가요?',
  ],
  achievement: [
    '수치로 증명할 수 있는 정량적인 성과는 무엇인가요?',
    '간접적인 지표로 확인할 수 있는 정성적인 성과는 무엇인가요?',
  ],
  duty: [dutyPrompt],
  problem: [summaryPrompt],
  learning: [learningPrompt],
};

const problemTemplates = {
  basic: [
    '어떤 문제가 발생했으며, 이를 해결해야 했던 이유는 무엇인가요?',
    '문제의 원인은 무엇이었고, 어떤 방식으로 원인을 파악했나요?',
    '해결책을 도출한 과정과 구체적인 실행 방법은 무엇인가요?',
    '해결책 적용 후 나타난 결과와 그 검증 방법, 그리고 이 과정을 통해 배운 점은 무엇인가요?',
  ],
  interpersonal: [
    '누구와 어떤 상황에서 의견 차이나 문제가 발생했나요?',
    '문제를 해결하기 위해 상대방과 어떻게 소통하고 어떤 행동을 취했나요?',
    '본인의 대응으로 인해 상대방의 반응이나 상황은 어떻게 변화하고 마무리되었나요?',
    '이 과정을 통해 배운 점은 무엇이며, 향후 유사한 상황에 어떻게 적용할 계획인가요?',
  ],
  improvement: [
    '문제가 된 성과 지표는 무엇이며, 목표치와 실제 상태의 차이는 어느 정도였나요?',
    '목표에 도달하지 못한 근본적인 원인을 무엇으로 분석했나요?',
    '개선을 위해 기존 방식을 어떻게 변경하고 어떤 새로운 시도를 했나요?',
    '실행 후 지표는 어떻게 달라졌으며, 개선 효과를 어떻게 검증했나요?',
  ],
  troubleshooting: [
    '어떤 문제가 발생했으며, 그 문제가 미친 구체적인 영향 범위는 어디까지였나요?',
    '문제의 원인은 무엇이었으며, 이를 파악하기 위해 어떤 검증 과정을 거쳤나요?',
    '어떤 해결책을 선택하여 적용했으며, 여러 방법 중 그 방법을 채택한 이유는 무엇인가요?',
    '해결 여부를 어떻게 검증했으며, 재발 방지를 위해 어떤 대책을 수립했나요?',
  ],
  feedback: [
    '어떤 요청이나 불편 사항, 피드백이 반복적으로 접수되었나요?',
    '표면적인 의견 뒤에 있는 실제 니즈나 근본적인 문제점은 무엇으로 파악했나요?',
    '이를 해결하기 위해 구체적으로 어떤 대응책이나 개선안을 실행했나요?',
    '조치 이후 피드백을 준 대상의 반응이나 상황은 어떻게 달라졌나요?',
  ],
  recovery: [
    '아쉬웠던 결과, 구체적인 실수, 혹은 직면했던 한계는 무엇이었나요?',
    '이러한 결과나 실수가 발생하게 된 핵심적인 원인은 무엇이라고 판단했나요?',
    '이를 극복하고 보완하기 위해 구체적으로 어떤 노력을 했나요?',
    '이전과 비교하여 결과가 어떻게 변화했나요?',
  ],
};

const dutyTemplates = {
  basic: [
    '이 업무를 진행한 목적은 무엇이며, 구체적으로 어떤 목표를 달성하고자 했나요?',
    '원활한 업무 수행을 위해 조사한 정보나 추가로 학습한 내용은 무엇인가요?',
    '실제 작업은 어떤 방식으로, 어떤 과정을 거쳐서 진행했나요?',
    '업무 완료 후 나타난 결과는 무엇이며, 이 과정을 통해 배운 점은 무엇인가요?',
  ],
};

const sectionTitles = {
  detail: '상세정보',
  achievement: '주요성과',
  duty: '담당업무',
  problem: '문제해결',
  learning: '배운 점',
} satisfies Record<Exclude<ActivitySectionKind, 'free'>, string>;

const sectionKinds = [
  'detail',
  'achievement',
  'duty',
  'problem',
  'learning',
] as const;

const problemOptions = [
  ['basic', '기본'],
  ['interpersonal', '대인관계'],
  ['improvement', '성과 부진 개선'],
  ['troubleshooting', '기술 트러블슈팅'],
  ['feedback', '피드백 대응'],
  ['recovery', '실패 회복'],
] as const;

export const freeActivityBlock: BlockContent = {
  placeholder: '내용을 입력해 주세요.',
  bulleted: true,
};

const freeSection: BlockContent = {
  sectionKind: 'free',
  label: '자유 블록',
  placeholder: freeActivityBlock.placeholder,
};

function promptBlocks(prompts: readonly string[]): BlockContent[] {
  return prompts.map((prompt) => ({
    label: prompt,
    placeholder: prompt,
    bulleted: true,
  }));
}

function topic(
  kind: 'duty' | 'problem',
  prompts: readonly string[],
): BlockContent {
  const duty = kind === 'duty';
  return {
    label: duty ? '담당업무 요약' : '문제해결 요약',
    placeholder: duty ? dutyPrompt : summaryPrompt,
    bulleted: true,
    children: promptBlocks(prompts),
  };
}

function makeSection(kind: Exclude<ActivitySectionKind, 'free'>): BlockContent {
  return {
    sectionKind: kind,
    label: sectionTitles[kind],
    placeholder: sectionTitles[kind],
    children:
      kind === 'problem'
        ? [topic(kind, problemTemplates.basic)]
        : kind === 'duty'
          ? [topic(kind, dutyTemplates.basic)]
          : promptBlocks(sectionPrompts[kind]),
  };
}

export const activitySections = sectionKinds.map(makeSection);

export function getSectionAdditions(
  current: readonly BlockContent[],
): Addition[] {
  return [
    ...sectionKinds
      .filter(
        (kind) => !current.some(({ sectionKind }) => sectionKind === kind),
      )
      .map((kind) => ({
        label: sectionTitles[kind],
        blocks: [{ ...makeSection(kind), children: [] }],
      })),
    { label: '자유 블록', blocks: [freeSection] },
  ];
}

export function getBodyAdditions(
  kind: ActivitySectionKind | undefined,
  nested: boolean,
): Addition[] {
  if (kind !== 'duty' && kind !== 'problem')
    return [{ label: '자유 블록', blocks: [freeActivityBlock] }];

  const templateOptions =
    kind === 'duty'
      ? [{ label: '기본', prompts: dutyTemplates.basic }]
      : problemOptions.map(([key, label]) => ({
          label,
          prompts: problemTemplates[key],
        }));

  return [
    ...templateOptions.map(({ label, prompts }) => ({
      label,
      blocks: nested ? promptBlocks(prompts) : [topic(kind, prompts)],
    })),
    {
      label: '자유 블록',
      blocks: nested ? [freeActivityBlock] : [topic(kind, [])],
    },
  ];
}
