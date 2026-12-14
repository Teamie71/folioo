/**
 * RadioGroup (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * Props:
 * - appearance    : 'row' | 'chip' | 'scale' | 'card'   (기본 'row')
 *     row  : 사각 표시 + 라벨(피드백 객관식). Hover는 행 배경 color/bg/hover
 *     chip : 칩(직무 찾기 전공). 선택하면 semibold, 칩 너비는 그대로
 *     scale: 동의 정도 원(직무 찾기 흥미). 앞 절반 동의 · 뒤 절반 비동의, 양끝으로 갈수록 크고 진함
 *     card : 제목 + 설명 카드(직무 찾기 가치관). Hover는 배경만 color/bg/hover
 * - options       : { value, label, description?, disabled? }[]
 *     label은 Row · Chip 라벨, Card 제목, Scale 단계 이름(화면에는 안 보이고 스크린 리더가 읽음)
 *     description은 Card 설명(\n 줄바꿈 유지)
 * - value · defaultValue · onValueChange(value)   (제어 · 비제어. 같은 보기를 다시 눌러도 선택 유지)
 * - label         : 질문(Group label). 없으면 aria-label 또는 aria-labelledby 필수
 * - description · errorMessage : 질문 아래 보조 문구 · 오류 문구
 * - required · disabled        : 필수 표시(*) · 묶음 전체 비활성(요청 중 잠금)
 * - scaleLabels   : { start, end }   (Scale 필수) 양끝 의미
 * - entrance      : boolean          (Chip만) 질문 → 설명 → 보기 무작위 순서로 나타나는 진입 모션
 * - optionsClassName : 보기 목록 배치(Card 가로 두 칸 등)
 *
 * 키보드: Row · Chip · Scale은 방향키로 옮기면 바로 선택된다(네이티브 radio).
 * Card는 방향키로 포커스만 옮기고 클릭 · Enter · Space로 확정한다.
 * 누르면 Chip · Card는 보기 전체, Row · Scale은 표시만 0.95로 줄어든다.
 *
 * @example 조합
 * ```tsx
 * // 직무 찾기 전공(진입 모션)
 * <RadioGroup
 *   appearance="chip"
 *   entrance
 *   label={<h2 className={text.header.h4}>전공을 반영할까요?</h2>}
 *   description="전공을 고려한 추천을 받고 싶다면 계열을 골라주세요."
 *   options={majors.map((major) => ({ value: major.id, label: major.label }))}
 *   value={major}
 *   onValueChange={setMajor}
 * />
 *
 * // 직무 찾기 흥미
 * <RadioGroup
 *   appearance="scale"
 *   label="1. 누군가에게 도움이 되는 일을 할 때 보람을 느낀다."
 *   scaleLabels={{ start: '그렇다', end: '그렇지 않다' }}
 *   options={[
 *     { value: '1', label: '매우 그렇다' },
 *     { value: '2', label: '그렇다' },
 *     { value: '3', label: '조금 그렇다' },
 *     { value: '4', label: '조금 그렇지 않다' },
 *     { value: '5', label: '그렇지 않다' },
 *     { value: '6', label: '전혀 그렇지 않다' },
 *   ]}
 *   value={answer}
 *   onValueChange={setAnswer}
 * />
 *
 * // 직무 찾기 가치관(요청 중 잠금)
 * <RadioGroup
 *   appearance="card"
 *   aria-label="더 중요한 조건"
 *   optionsClassName="grid gap-4 md:grid-cols-2"
 *   options={pair.map((option) => ({ value: option.valueKind, label: option.label, description: option.card }))}
 *   value={null}
 *   onValueChange={submit}
 *   disabled={submitting}
 * />
 * ```
 */
export { RadioGroup } from '@bud-design/ui';
export type {
  RadioGroupAppearance,
  RadioGroupOption,
  RadioGroupProps,
} from '@bud-design/ui';
