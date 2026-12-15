/**
 * Tooltip (BUD: @bud-design/ui)
 *
 * `trigger`에서 받은 속성을 실제 버튼이나 링크에 모두 전달한다.
 * 아이콘 버튼의 접근 가능한 이름은 별도로 지정한다.
 * `label`은 기능이나 단축키를 설명하는 짧은 문구를 사용한다.
 * `placement`는 top / bottom, `align`은 start / center / end다.
 *
 * @example 기본 조합 · Top / Center
 * <Tooltip
 *   label="클릭하여 하위 블록 추가"
 *   trigger={(props) => <button {...props}>블록 추가</button>}
 * />
 *
 * @example 상단 툴바 · Bottom / End
 * <Tooltip
 *   label="실행 취소 (Ctrl + Z)"
 *   placement="bottom"
 *   align="end"
 *   trigger={(props) => <button {...props} onClick={undo}>실행 취소</button>}
 * />
 *
 * @example 경험 캔버스 · 줌 조작 또는 메뉴 표시 중 숨김
 * <Tooltip
 *   label="드래그해서 옮기기"
 *   align="start"
 *   disabled={isDragging || isZooming || menuOpen}
 *   trigger={(props) => <button {...props} draggable>드래그</button>}
 * />
 */
export { Tooltip } from '@bud-design/ui';
export type {
  TooltipAlign,
  TooltipPlacement,
  TooltipProps,
  TooltipTriggerProps,
} from '@bud-design/ui';
