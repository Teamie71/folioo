import type { ConfirmModalProps } from '@/components/bud/Modal/ConfirmModal';
import type { ModalProps } from '@/components/bud/Modal/Modal';
import { experienceDeleteModalPanel } from './experienceDeleteModal.css';

type ModalCopy = Pick<ModalProps, 'title' | 'description' | 'dismiss'>;
type ConfirmCopy = Pick<
  ConfirmModalProps,
  | 'title'
  | 'description'
  | 'confirmLabel'
  | 'confirmButtonColor'
  | 'cancelLabel'
  | 'showCloseButton'
  | 'panelClassName'
>;
type ExampleGroup<T> = { title: string; examples: [label: string, props: T][] };

const groupLimit = '그룹은 최대 50개까지만 저장할 수 있어요.';
const activityLimit = '활동은 최대 50개까지만 저장할 수 있어요.';
const groupLimitDesktop = {
  title: groupLimit + '\n기존 그룹을 삭제한 후, 새로운 그룹을 추가해주세요.',
};
const activityLimitDesktop = {
  title: activityLimit + '\n기존 활동을 삭제한 후, 새로운 활동을 정리해주세요.',
};
const groupLimitMobile = {
  title: '그룹은 최대 50개까지만\n저장할 수 있어요.',
  description: '기존 그룹을 삭제한 후,\n새로운 그룹을 추가해주세요.',
};
const activityLimitMobile = {
  title: '활동은 최대 50개까지만\n저장할 수 있어요.',
  description: '기존 활동을 삭제한 후,\n새로운 활동을 추가해주세요.',
};
const loginMobile = {
  title: '로그인이 필요한 서비스 입니다.',
  dismiss: 'auto',
} as const;

export const modalGroups: ExampleGroup<ModalCopy>[] = [
  {
    title: '기본 상태',
    examples: [
      ['Default · X로 닫기', { title: activityLimit }],
      ['Auto · 2초 후 닫기', { title: activityLimit, dismiss: 'auto' }],
    ],
  },
  {
    title: 'PC',
    examples: [
      ['리스트 · 그룹 50개', groupLimitDesktop],
      ['리스트 · 활동 50개', activityLimitDesktop],
      ['맵 · 활동 50개', activityLimitDesktop],
      [
        '포트폴리오 첨삭 · 30개',
        {
          title:
            '첨삭은 최대 30개까지만 저장할 수 있어요.\n기존 첨삭을 삭제한 후, 새로운 첨삭을 정리해주세요.',
        },
      ],
      [
        '공통 · 로그인 필요',
        { title: '로그인이 필요한 서비스입니다.', dismiss: 'auto' },
      ],
    ],
  },
  {
    title: '모바일',
    examples: [
      ['리스트 · 그룹 50개', groupLimitMobile],
      ['리스트 · 활동 50개', activityLimitMobile],
      ['맵 · 그룹 50개', groupLimitMobile],
      ['맵 · 활동 50개', activityLimitMobile],
      ['공통 · 로그인 필요', loginMobile],
    ],
  },
  {
    title: '공통 컴포넌트 원본',
    examples: [
      [
        'PC · 준비 중 기능',
        {
          title: '준비 중인 기능입니다.\n출시 후 이용해주세요!',
          dismiss: 'auto',
        },
      ],
      [
        'PC · 경험 15개 (이전 규격)',
        {
          title:
            '경험은 최대 15 개까지만 저장할 수 있어요.\n기존 경험을 삭제한 후, 새로운 경험을 정리해주세요.',
          description: '텍스트형 포트폴리오는 PDF로 저장할 수 있어요.',
        },
      ],
      ['모바일 · 텍스트 모달', loginMobile],
    ],
  },
];

const extractPdf = {
  title: '이 파일의 텍스트를 추출하시겠습니까?',
  description: '추출 시작 후 파일을 변경할 수 없어요.',
  confirmLabel: '추출',
  confirmButtonColor: 'primary',
} as const;

const stopCorrection = {
  title: '이 첨삭을 정말 그만두시겠습니까?',
  description: '지금 돌아가면, 작성하신 내용이 저장되지 않아요.',
  confirmLabel: '그만두기',
};

const logout = {
  title: '정말 로그아웃 하시겠습니까?',
  confirmLabel: '로그아웃',
};

export function getExperienceDeleteConfirm(
  kind: 'group' | 'activity',
  name: string,
  mobile: boolean,
) {
  const subject = kind === 'group' ? '그룹을' : '활동을';
  const description =
    kind === 'group'
      ? ['이 그룹 아래의 활동은', '미분류 그룹으로 이동해요.']
      : ['이 활동의 모든 하위 블록이', '함께 삭제돼요.'];
  const separator = mobile ? '\n' : ' ';

  return {
    title: [
      [name, subject].filter(Boolean).join(' '),
      '정말 삭제하시겠습니까?',
    ].join(separator),
    description: description.join(separator),
    confirmLabel: '삭제',
    confirmButtonColor: 'default' as const,
    showCloseButton: !mobile,
    panelClassName: experienceDeleteModalPanel,
  };
}

const deleteGroup = getExperienceDeleteConfirm(
  'group',
  '{블록 내 텍스트}',
  false,
);
const deleteActivity = getExperienceDeleteConfirm(
  'activity',
  '{블록 내 텍스트}',
  false,
);
const deleteGroupMobile = getExperienceDeleteConfirm(
  'group',
  '{블록 내 텍스트}',
  true,
);
const deleteActivityMobile = getExperienceDeleteConfirm(
  'activity',
  '{블록 내 텍스트}',
  true,
);

const deleteSelection = {
  title: '선택한 모든 블록을 정말 삭제하시겠습니까?',
  confirmLabel: '삭제',
  panelClassName: experienceDeleteModalPanel,
};

export function getExperienceSelectionDeleteConfirm(
  withGroup: boolean,
  mobile: boolean,
) {
  const separator = mobile ? '\n' : ' ';
  return {
    ...deleteSelection,
    title: mobile
      ? '선택한 모든 블록을\n정말 삭제하시겠습니까?'
      : deleteSelection.title,
    description: withGroup
      ? ['선택한 그룹 아래의 활동은', '미분류 그룹으로 이동해요.'].join(
          separator,
        )
      : undefined,
    confirmButtonColor: 'default' as const,
    showCloseButton: !mobile,
  };
}

const leaveGuest = {
  title:
    '페이지 이동 시 편집 내용이 초기화됩니다.\n로그인 후 저장하시겠습니까?',
  cancelLabel: '나가기',
  confirmLabel: '로그인',
  confirmButtonColor: 'primary',
} as const;

export const confirmGroups: ExampleGroup<ConfirmCopy>[] = [
  {
    title: '기본 상태',
    examples: [
      ['Primary · 강조 확인 버튼', extractPdf],
      [
        'Default · 기본 확인 버튼',
        { ...extractPdf, confirmButtonColor: 'default' },
      ],
    ],
  },
  {
    title: '포트폴리오 첨삭',
    examples: [
      ['첨삭 그만두기', stopCorrection],
      ['PDF 텍스트 추출', extractPdf],
      [
        '첨삭 삭제',
        { title: '이 첨삭을 정말 삭제하시겠습니까?', confirmLabel: '삭제' },
      ],
      [
        '첨삭 파일 삭제',
        { title: '이 파일을 정말 삭제하시겠습니까?', confirmLabel: '삭제' },
      ],
      [
        '첨삭 활동 삭제',
        { title: '이 활동을 정말 삭제하시겠습니까?', confirmLabel: '삭제' },
      ],
    ],
  },
  {
    title: '공통 및 경험 정리 · PC',
    examples: [
      ['공통 · 로그아웃', logout],
      ['리스트 · 그룹 삭제', deleteGroup],
      [
        '리스트 · 긴 그룹명',
        {
          ...deleteGroup,
          title: '블록 내 텍스트 길 경우\n그룹을 정말 삭제하시겠습니까?',
        },
      ],
      ['리스트 · 활동 삭제', deleteActivity],
      [
        '리스트 · 긴 활동명',
        {
          ...deleteActivity,
          title: '블록 내 텍스트 길 경우\n활동을 정말 삭제하시겠습니까?',
        },
      ],
      ['맵 · 그룹 삭제', deleteGroup],
      ['맵 · 활동 삭제', deleteActivity],
      ['맵 · 일괄 삭제', deleteSelection],
      [
        '맵 · 일괄 삭제 (그룹 포함)',
        {
          ...deleteSelection,
          description: '선택한 그룹 아래의 활동은 미분류 그룹으로 이동해요.',
        },
      ],
      ['맵 · 게스트 이탈', leaveGuest],
    ],
  },
  {
    title: '모바일',
    examples: [
      ['사이드바 · 로그아웃', { ...logout, showCloseButton: false }],
      ['리스트 · 그룹 삭제', deleteGroupMobile],
      ['리스트 · 활동 삭제', deleteActivityMobile],
      ['맵 · 그룹 삭제', deleteGroupMobile],
      ['맵 · 활동 삭제', deleteActivityMobile],
      [
        '맵 · 게스트 이탈',
        {
          ...leaveGuest,
          title:
            '페이지 이동 시\n편집 내용이 초기화됩니다.\n로그인 후 저장하시겠습니까?',
          showCloseButton: false,
        },
      ],
    ],
  },
  {
    title: '공통 컴포넌트 원본',
    examples: [
      ['PC · 캡션 있는 모달', stopCorrection],
      ['모바일 · 설명형', { ...deleteGroupMobile, panelClassName: undefined }],
      [
        '모바일 · 기본형',
        {
          title: '이 그룹을 정말 삭제하시겠습니까?',
          confirmLabel: '삭제',
          showCloseButton: false,
        },
      ],
    ],
  },
];

export const activitySections = [
  {
    title: '상세정보',
    lines: [
      '진행 기간: 2023.09 ~ 2023.12 (4개월)',
      '프로젝트 배경 및 목적: 교내 커뮤니티의 비효율적인 게시판형 거래 방식을 개선하고, 전공 서적 거래의 편의성과 신뢰도를 높이기 위한 전용 플랫폼 기획 및 앱 리뉴얼',
      '프로젝트 범위 및 구성: 기획/디자인 2명, 개발 2명 (총 4인 팀) / 본인 역할: PM 및 UX 기획',
      '대상 및 타깃: 비싼 전공 서적 가격에 부담을 느끼며, 교내 직거래를 통해 택배비 절약과 빠른 거래를 원하는 대학생',
      '주요 기술, 방법론 및 툴: Figma, Notion, Slack, Google Analytics, IDI(심층 인터뷰), Usability Test',
    ],
  },
  {
    title: '주요성과',
    lines: [
      '리뉴얼 전 대비 DAU(일간 활성 사용자) 150% 증가',
      '거래 성사율 20% → 65%로 상승',
      '교내 창업 경진대회 대상 수상',
      '"검색부터 구매 약속까지 과정이 직관적이다"라는 사용자 피드백 다수 확보',
    ],
  },
  {
    title: '담당업무',
    lines: [
      '사용자 리서치 및 문제 정의',
      '기존 커뮤니티 이용자 20명 대상 심층 인터뷰를 통해 핵심 이탈 요인 도출',
      '판매자와 구매자의 행동 패턴을 분석한 데이터 기반 페르소나 수립 및 여정 지도 설계',
      '서비스 기획 및 UX 설계',
      '거래 절차를 기존 5단계에서 3단계(검색-채팅-거래)로 단축하는 와이어프레임 및 스토리보드 작성',
      "불필요한 채팅 소요를 줄이기 위해 시스템이 가격을 자동 수락하는 '스마트 오퍼' 기능 기획",
    ],
  },
  {
    title: '문제해결',
    lines: ['게시판형 거래 흐름에서 사용자가 반복하는 단계를 줄였어요.'],
  },
  {
    title: '배운 점',
    lines: [
      "화려한 기능보다는 '핵심 가치'에 집중하여 개발 리소스를 조율하는 PM의 일정 관리 역량과 커뮤니케이션 스킬이 성장",
      '이번 프로젝트에서는 구글 애널리틱스를 기초적으로만 활용했지만, 향후에는 SQL을 학습하여 직접 DB에서 데이터를 추출하고 더 정교하게 사용자 행동 데이터를 분석해보기',
    ],
  },
];
