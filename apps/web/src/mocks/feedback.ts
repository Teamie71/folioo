import type { FeedbackQuestion } from '@/api/feedback';

export const mockFeedbackQuestions: FeedbackQuestion[] = [
  {
    id: 'q1',
    type: 'choice',
    title: '1. Folioo를 어떻게 처음 알게 되셨나요?',
    options: [
      { id: 'friend', label: '지인 추천/ 입소문' },
      { id: 'instagram', label: '인스타그램' },
      { id: 'search', label: '검색 (네이버, 구글 등)' },
      { id: 'community', label: '커뮤니티 (에브리타임, 링커리어 등)' },
      { id: 'ai', label: 'AI (ChatGPT, Gemini, Claude 등) 추천' },
    ],
    otherPlaceholder: '기타 경로를 입력해 주세요.',
  },
  {
    id: 'q2',
    type: 'choice',
    title:
      '2. 만약 오늘부터 Folioo를 더 이상 사용할 수 없게 된다면, 기분이 어떠시겠습니까?',
    options: [
      { id: 'very-sad', label: '매우 아쉬울 것이다' },
      { id: 'sad', label: '조금 아쉬울 것이다' },
      { id: 'not-sad', label: '별로 아쉽지 않을 것이다' },
      { id: 'never-sad', label: '전혀 아쉽지 않을 것이다' },
    ],
  },
  {
    id: 'q2-1',
    type: 'text',
    title: '2-1. 그렇게 답변하신 주된 이유는 무엇인가요?',
    placeholder: '이유를 자유롭게 입력해 주세요.',
  },
  {
    id: 'q3',
    type: 'choice',
    title:
      '3. 우리 서비스가 귀하에게 더 완벽해지기 위해, 가장 시급하게 해결해야 할 1순위는 무엇인가요?',
    options: [
      { id: 'error', label: '작동하지 않거나 멈추는 등 치명적인 오류 수정' },
      { id: 'speed', label: '서비스 이용 속도의 향상' },
      { id: 'feature', label: '꼭 필요하지만 현재 없는 기능 추가' },
      { id: 'usability', label: 'UI/UX가 불편하거나 이용법이 어려움' },
      // 시안은 이전 문구('요금제나 이용 조건의 조정')라서 기획서 v3.0.0을 따른다.
      { id: 'quality', label: '서비스가 제공하는 결과물 품질의 향상' },
    ],
    otherPlaceholder: '기타 의견을 입력해 주세요.',
  },
  {
    id: 'q3-1',
    type: 'text',
    title: '3-1. 위에서 선택한 내용에 대해 조금만 더 자세히 설명해주세요.',
    placeholder: '의견을 자유롭게 입력해 주세요.',
  },
];
