/**
 * SelectDropdown (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * 목록을 열어 값 하나를 고른다. 명령 실행(프로필 · 로그아웃 등)은 ActionMenu를 쓴다.
 *
 * Props:
 * - options       : { value, label, textValue?, disabled? }[]
 *     textValue는 글자 입력 이동에 쓰는 문자열(label이 문자열이면 생략)
 * - value · defaultValue · onValueChange(value)   (제어 · 비제어. 선택 없음은 null)
 * - placeholder   : 선택 전 안내문 (기본 '선택해 주세요.')
 * - label         : 필드 라벨(body2 semibold). 없으면 aria-label 또는 aria-labelledby 필수
 * - required      : 라벨 옆 * 표시 + 폼 필수
 * - invalid       : 오류 상태. 트리거 테두리만 color/text/error (오류 문구는 화면에서 따로 둔다)
 * - disabled      : 비활성(bg/subtle · border/divider · text/unactive)
 * - open · defaultOpen · onOpenChange : 열림 제어(문서 · 예시용)
 * - name          : 폼 전송 이름(숨은 select로 함께 전송)
 *
 * 트리거는 입력란이라 Hover · 눌림 모션이 없다. 열려도 테두리는 그대로고 화살표만 위로 돈다.
 * 옵션: 강조 color/bg/hover, 선택 bg/secondary · text/selected · semibold, 선택 + 강조 bg/secondary-hover.
 * 패널은 트리거 너비, 간격 spacing-sm, 테두리 1px color/border/divider. 화면에 남은 공간만큼만 열리고 넘치면 안에서 스크롤한다.
 * 아래 공간이 모자라고 위가 더 넓으면 트리거 위로 연다.
 * 모션: 트리거 쪽에서 쏘듯 나오며 커진다. --bud-dropdown-enter-duration 등 CSS 변수로 조정한다.
 *
 * 키보드: ↓ ↑ Enter Space로 열기, ↓ ↑ Home End로 이동, Enter Space로 선택, Escape · Tab으로 닫기,
 * 글자를 입력하면 그 글자로 시작하는 옵션으로 이동한다. 포커스는 계속 트리거에 있다.
 *
 * @example 회원 탈퇴 사유 선택
 * ```tsx
 * <SelectDropdown
 *   aria-label="탈퇴 이유"
 *   placeholder="탈퇴 이유 선택"
 *   options={[
 *     { value: '1', label: '이미 취업에 성공했어요.' },
 *     { value: '2', label: '이용권 금액이 너무 비싸요.' },
 *     { value: '3', label: '생성된 결과물이 마음에 들지 않아요.' },
 *     { value: '4', label: '기타' },
 *   ]}
 *   value={reason}
 *   onValueChange={setReason}
 *   invalid={submitted && reason == null}
 *   className="w-[23.5rem]"
 * />
 * ```
 */
export { SelectDropdown } from '@bud-design/ui';
export type { SelectDropdownOption, SelectDropdownProps } from '@bud-design/ui';
